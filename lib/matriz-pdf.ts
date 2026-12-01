/**
 * Lee la Matriz de Mejoras (AVC-MT08) desde el PDF.
 *
 * La matriz vive en un Excel con fotos pegadas y por eso no se sube: el peso
 * se lo lleva la evidencia fotográfica. Pero el texto —el hallazgo, la zona,
 * el responsable, las fechas y el estado— es lo que el Radar necesita para
 * saber si un asunto se movió o lleva semanas quieto, y eso pesa nada.
 *
 * Se lee por coordenadas y no por el texto corrido: corrido, una celda larga
 * se mezcla con la de al lado y no hay forma de saber dónde termina cada cosa.
 */

export interface RegistroMatriz {
  numero: string            // R-113
  mes: string | null
  fecha: string | null      // del hallazgo
  zona: string | null
  tarea: string | null
  descripcion: string | null
  origen: string | null
  tipo_accion: string | null
  propuesta: string | null
  prioridad: string | null
  fecha_solicitud: string | null
  responsable: string | null
  fecha_ejecucion: string | null
  evidencia_cierre: string | null
  estado: string | null
  observaciones: string | null
  accion_eficaz: string | null
  fecha_compromiso: string | null
  dias_abierta: string | null
  dias_atraso: string | null
  estado_gestion: string | null
  antiguedad: string | null
}

/**
 * Dónde empieza y termina cada columna en el PDF.
 *
 * Las tres «(NORM.)» del final son las versiones normalizadas que ya trae la
 * matriz —responsable, zona y origen en mayúsculas y sin variantes—: se
 * prefieren a las de la izquierda, que la gente escribe a mano.
 */
const COLUMNAS: { desde: number; hasta: number; campo: keyof RegistroMatriz }[] = [
  { desde: 640,  hasta: 760,  campo: 'mes' },
  { desde: 760,  hasta: 880,  campo: 'fecha' },
  { desde: 880,  hasta: 1035, campo: 'zona' },
  /*
   * La tarea y la descripción se separan en 1228.
   *
   * Antes iban juntas y la descripción quedaba con un pedazo de la tarea
   * pegado al principio —«personal Los vestieres…», «Seguridad Locativa
   * Accesos bloqueados…»—, porque la tarea va centrada y su última línea,
   * cuando es una sola palabra, cae dentro del rango de la descripción.
   * Midiendo dónde caen de verdad las palabras en las ocho páginas, el corte
   * limpio está en 1228: antes de ahí casi no hay nada, después arranca la
   * descripción, que va alineada a la izquierda.
   */
  { desde: 1035, hasta: 1228, campo: 'tarea' },
  { desde: 1228, hasta: 1440, campo: 'descripcion' },
  { desde: 1440, hasta: 1660, campo: 'origen' },
  { desde: 1660, hasta: 1800, campo: 'tipo_accion' },
  { desde: 1800, hasta: 2120, campo: 'propuesta' },
  { desde: 2340, hasta: 2500, campo: 'prioridad' },
  { desde: 2500, hasta: 2620, campo: 'fecha_solicitud' },
  { desde: 2620, hasta: 2770, campo: 'responsable' },
  { desde: 2770, hasta: 2890, campo: 'fecha_ejecucion' },
  { desde: 2890, hasta: 3190, campo: 'evidencia_cierre' },
  { desde: 3190, hasta: 3290, campo: 'estado' },
  { desde: 3290, hasta: 3540, campo: 'observaciones' },
  { desde: 3790, hasta: 3950, campo: 'accion_eficaz' },
  { desde: 4020, hasta: 4140, campo: 'fecha_compromiso' },
  { desde: 4140, hasta: 4200, campo: 'dias_abierta' },
  { desde: 4200, hasta: 4270, campo: 'dias_atraso' },
  { desde: 4270, hasta: 4380, campo: 'estado_gestion' },
  { desde: 4380, hasta: 4500, campo: 'antiguedad' },
  { desde: 4980, hasta: 5100, campo: 'responsable' },
  { desde: 5100, hasta: 5250, campo: 'zona' },
  { desde: 5250, hasta: 5400, campo: 'origen' },
]

/** Las columnas normalizadas reemplazan a la versión escrita a mano. */
const REEMPLAZAN = new Set(['responsable', 'zona', 'origen'])

const VACIO = /^(no aplica|n\/a|-|—|\.)$/i

function limpiar(v: string): string | null {
  const t = v.replace(/\s+/g, ' ').trim()
  return !t || VACIO.test(t) ? null : t
}

/** Una fecha de la matriz, en el formato que entiende la base. */
export function aFecha(v: string | null | undefined): string | null {
  if (!v) return null
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v)
  if (!m) return null
  const [, d, mes, a] = m
  return `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`
}

/** El estado, que es una sola palabra aunque la celda traiga un párrafo. */
export function estadoDe(v: string | null | undefined): 'CERRADA' | 'ABIERTA' | 'EN PROCESO' | null {
  if (!v) return null
  const t = v.toUpperCase()
  if (t.startsWith('CERRADA')) return 'CERRADA'
  if (t.startsWith('EN PROCESO')) return 'EN PROCESO'
  if (t.startsWith('ABIERTA')) return 'ABIERTA'
  return null
}

/**
 * Saca los registros del PDF.
 *
 * Cada registro tiene su franja vertical. Las celdas van centradas, así que la
 * primera línea de un registro puede quedar MÁS ARRIBA que su propio número:
 * por eso no sirve decir «todo lo que viene después del R-xx», y cada texto se
 * asigna a la franja del número que tenga más cerca.
 */
export async function leerMatrizPDF(datos: Uint8Array): Promise<RegistroMatriz[]> {
  // La compilación legacy es la que corre fuera del navegador.
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.js')

  // Y se le dice dónde está su «worker». Él lo busca por una ruta relativa que
  // en el servidor no existe —allá solo se sube lo que se detecta que hace
  // falta—, y entonces falla con un «Cannot find module ./pdf.worker.js» que
  // en el computador nunca aparece.
  try {
    const resolver = eval('require') as NodeRequire
    pdfjs.GlobalWorkerOptions.workerSrc = resolver.resolve('pdfjs-dist/legacy/build/pdf.worker.js')
  } catch {
    /* Si no se puede resolver, pdfjs sigue con su propia búsqueda. */
  }
  const doc = await pdfjs.getDocument({ data: datos, useSystemFonts: true }).promise

  const registros: RegistroMatriz[] = []

  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent()
    const trozos = (items as any[])
      .filter(i => (i.str || '').trim())
      .map(i => ({ t: String(i.str).trim(), x: Math.round(i.transform[4]), y: Math.round(i.transform[5]) }))

    const anclas = trozos
      .filter(z => /^R-\d+$/i.test(z.t) && z.x >= 500 && z.x < 640)
      .sort((a, b) => b.y - a.y)
    if (!anclas.length) continue   // páginas de resumen, sin registros

    // Alto típico de un renglón, para no estirar el primero y el último más
    // de la cuenta: estirándolo, el primer registro se tragaba el encabezado
    // de la hoja.
    const saltos = anclas.slice(1).map((a, i) => anclas[i].y - a.y).sort((x, y) => x - y)
    const alto = saltos.length ? saltos[Math.floor(saltos.length / 2)] : 120

    const franjas = anclas.map((a, i) => ({
      numero: a.t.toUpperCase(),
      arriba: i === 0 ? a.y + alto / 2 : (anclas[i - 1].y + a.y) / 2,
      abajo: i === anclas.length - 1 ? a.y - alto : (a.y + anclas[i + 1].y) / 2,
      celdas: {} as Record<string, string>,
      normalizadas: {} as Record<string, string>,
    }))

    for (const z of trozos) {
      const col = COLUMNAS.find(c => z.x >= c.desde && z.x < c.hasta)
      if (!col) continue
      const valor = limpiar(z.t)
      if (!valor) continue
      const f = franjas.find(f => z.y <= f.arriba && z.y > f.abajo)
      if (!f) continue

      // Lo normalizado pisa a lo escrito a mano, no se le suma.
      const donde = REEMPLAZAN.has(col.campo) && col.desde > 4900 ? f.normalizadas : f.celdas
      donde[col.campo] = donde[col.campo] ? `${donde[col.campo]} ${valor}` : valor
    }

    for (const f of franjas) {
      const r: any = { numero: f.numero }
      for (const c of COLUMNAS) r[c.campo] = null
      Object.assign(r, f.celdas, f.normalizadas)
      r.numero = f.numero
      registros.push(r as RegistroMatriz)
    }
  }

  // Un registro sin nada escrito es basura de encabezado que se coló.
  return registros.filter(r => r.descripcion || r.propuesta || r.zona)
}
