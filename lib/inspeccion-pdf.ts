/**
 * El formato AVC-FR20 de inspección a extintores, tal cual.
 *
 * No es «un PDF con los datos»: es la misma hoja. Los colores salieron del
 * propio Excel celda por celda —el verde #1B3D29 de las bandas de rótulo y el
 * crema #EFE693 del encabezado de la tabla—, no de un verde parecido: el
 * impreso y el de la plataforma se ponen uno al lado del otro y la diferencia
 * se nota de una.
 *
 * La estructura también es la de la hoja: «INFORMACIÓN ETIQUETA» es una banda
 * sobre tres columnas, no tres columnas sueltas. Y al final va la lámina de
 * las partes del extintor, que es la referencia de quien inspecciona.
 *
 * Sirve para cualquier formato, no solo el FR20: las bandas, los criterios y
 * la lámina salen del formato guardado. El de camillas no toca este archivo.
 *
 * Carta horizontal, como la hoja de cálculo, y se pasa de página cuando se
 * acaban las filas, repitiendo todos los encabezados.
 */

import {
  criteriosDe, contar, contarTodo, lugarDe, PERIODICIDADES_FORMATO,
  type Formato, type Inspeccion, type ItemInspeccion, type ColumnaElemento,
} from '@/lib/inspecciones'

/** De «#1B3D29» a lo que jsPDF entiende. */
const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const C = {
  // Los dos de la hoja, leídos del Excel.
  verde: rgb('#1B3D29'),
  crema: rgb('#EFE693'),
  rojo: rgb('#FF0000'),
  // Los de servicio.
  blanco: [255, 255, 255] as [number, number, number],
  oscuro: [20, 26, 33] as [number, number, number],
  grisTexto: [110, 116, 122] as [number, number, number],
  borde: [60, 60, 60] as [number, number, number],
  verdeOk: [16, 120, 80] as [number, number, number],
  ambar: [200, 140, 0] as [number, number, number],
}

// Carta en horizontal, como la hoja.
const W = 279.4, H = 215.9
const ML = 8, MR = 8, CW = W - ML - MR

// Diez milímetros, no ocho: con ocho, una ubicación como «Oficina sala de
// juntas - Cristal junto a cafetín» se cortaba a media segunda línea.
const ALTO_FILA = 10
const ALTO_CRITERIOS = 32
const ALTO_BANDA = 5.5

/**
 * Lo que las fuentes de serie del PDF saben dibujar.
 *
 * jsPDF usa helvetica con la tabla de Windows, que no tiene subíndices: el
 * «₂» de CO₂ salía como una coma —«C O,»— en la hoja impresa. En pantalla se
 * sigue viendo CO₂, que es como se escribe; esto es solo para el papel.
 */
function soloLoQueDibuja(s: string): string {
  const cambios: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '⁰': '0', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '→': '->', '✓': 'OK', '≥': '>=', '≤': '<=', '×': 'x', '›': '-',
  }
  return String(s ?? '').replace(/[₀-₉⁰⁴-⁹→✓≥≤×›]/g, ch => cambios[ch] ?? ch)
}

/** La imagen como data URL, que es lo que jsPDF sabe meter. */
async function comoDato(src: string | null): Promise<string | null> {
  if (!src) return null
  try {
    if (src.startsWith('data:')) return src
    const r = await fetch(src)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise(ok => {
      const fr = new FileReader()
      fr.onload = () => ok(String(fr.result))
      fr.onerror = () => ok(null as any)
      fr.readAsDataURL(blob)
    })
  } catch { return null }
}

/** Cuánto mide una imagen, para no deformarla al meterla. */
async function medidas(dato: string): Promise<{ w: number; h: number } | null> {
  try {
    return await new Promise(ok => {
      const i = new Image()
      i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight })
      i.onerror = () => ok(null)
      i.src = dato
    })
  } catch { return null }
}

const ddmmaaaa = (iso: string | null | undefined) => {
  if (!iso) return ''
  const [a, m, d] = String(iso).slice(0, 10).split('-')
  return d && m && a ? `${d}/${m}/${a}` : String(iso)
}

export async function exportarInspeccion(
  inspeccion: Inspeccion,
  empresa = 'AgroVenture Capital',
  logo?: string | null,
) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })

  const formato = (inspeccion.formato ?? {}) as Formato
  const criterios = criteriosDe({ grupos: formato.grupos ?? [] })
  const items = inspeccion.items ?? []

  const [fotoLogo, fotoFirma, fotoPie] = await Promise.all([
    comoDato(logo ?? null),
    comoDato(inspeccion.firma ?? null),
    comoDato(formato.pie_imagen ?? null),
  ])

  const texto = (
    s: string, x: number, y: number, tam: number, color: [number, number, number],
    negrilla = false, alinear: 'left' | 'center' | 'right' = 'left',
  ) => {
    doc.setFontSize(tam)
    doc.setFont('helvetica', negrilla ? 'bold' : 'normal')
    doc.setTextColor(...color)
    doc.text(soloLoQueDibuja(s), x, y, { align: alinear })
  }

  /** Una celda del formato: borde siempre, el texto recortado si no cabe. */
  const celda = (
    x: number, y: number, w: number, h: number, s: string,
    o?: {
      bold?: boolean; size?: number
      fondo?: [number, number, number]
      color?: [number, number, number]
      alinear?: 'left' | 'center' | 'right'
    },
  ) => {
    if (o?.fondo) { doc.setFillColor(...o.fondo); doc.rect(x, y, w, h, 'F') }
    doc.setDrawColor(...C.borde)
    doc.setLineWidth(0.2)
    doc.rect(x, y, w, h, 'S')
    if (!s) return
    const tam = o?.size ?? 6.5
    doc.setFontSize(tam)
    doc.setFont('helvetica', o?.bold ? 'bold' : 'normal')
    doc.setTextColor(...(o?.color ?? C.oscuro))
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), w - 2)
    const alto = lineas.length * tam * 0.37
    const al = o?.alinear ?? 'center'
    const px = al === 'left' ? x + 1.2 : al === 'right' ? x + w - 1.2 : x + w / 2
    doc.text(lineas, px, y + h / 2 - alto / 2 + tam * 0.33, { align: al })
  }

  /** Un rótulo verde con su letra blanca, como los de la hoja. */
  const rotulo = (x: number, y: number, w: number, h: number, s: string, tam = 6) =>
    celda(x, y, w, h, s, {
      bold: true, size: tam, fondo: C.verde, color: C.blanco, alinear: 'left',
    })

  /** El nombre de un criterio, girado 90° porque la columna es angosta. */
  const celdaGirada = (
    x: number, y: number, w: number, h: number, s: string,
  ) => {
    doc.setFillColor(...C.crema); doc.rect(x, y, w, h, 'F')
    doc.setDrawColor(...C.borde); doc.setLineWidth(0.2); doc.rect(x, y, w, h, 'S')
    doc.setFontSize(5.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...C.oscuro)
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), h - 3).slice(0, 2)
    lineas.forEach((l: string, i: number) => {
      doc.text(l, x + w / 2 + (i - (lineas.length - 1) / 2) * 2.1, y + h - 1.5,
        { angle: 90 })
    })
  }

  // ── Las columnas de identificación, con sus bandas ──────────────────
  const bandas = (formato.columnas_elemento ?? []).filter(b => b.columnas?.length)
  const columnas: ColumnaElemento[] = bandas.flatMap(b => b.columnas)
  const anchoDe = (c: ColumnaElemento) => c.ancho ?? 19
  const anchoIdent = columnas.reduce((s, c) => s + anchoDe(c), 0)
  const anchoCrit = Math.max(4.6, (CW - anchoIdent) / Math.max(1, criterios.length))
  const xDeCriterio = (i: number) => ML + anchoIdent + i * anchoCrit

  /** El valor de una columna para un elemento: del recurso o de sus datos. */
  const valorDe = (it: ItemInspeccion, clave: string): string => {
    if (clave === 'codigo') return it.codigo ?? ''
    if (clave === 'ubicacion') {
      return [it.sitio_nombre, it.ubicacion].filter(Boolean).join(' - ')
    }
    if (clave === 'vence_at') return ddmmaaaa((it as any).vence_at)
    const v = (it.datos ?? {})[clave]
    if (v === undefined || v === null || v === '') return ''
    return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? ddmmaaaa(String(v)) : String(v)
  }

  // ── El encabezado, que se repite en cada hoja ───────────────────────
  const altoT = 7
  const yTabla = 10 + altoT * 3 + altoT * 2 + (formato.indicaciones ? 5 : 0)

  const encabezado = (hoja: number, hojas: number): number => {
    let y = 10
    const logoW = 40

    // ── El encabezado legal ────────────────────────────────────────
    doc.setDrawColor(...C.borde); doc.setLineWidth(0.2)
    doc.rect(ML, y, logoW, altoT * 3, 'S')
    if (fotoLogo) {
      try {
        doc.addImage(fotoLogo, /^data:image\/png/i.test(fotoLogo) ? 'PNG' : 'JPEG',
          ML + 3, y + 2, logoW - 6, altoT * 3 - 4)
      } catch { celda(ML, y, logoW, altoT * 3, empresa, { bold: true, size: 7 }) }
    } else {
      celda(ML, y, logoW, altoT * 3, empresa, { bold: true, size: 7 })
    }

    celda(ML + logoW, y, CW - logoW, altoT,
      (formato.nombre ?? 'Inspección').toUpperCase(),
      { bold: true, size: 12 })

    const libre = CW - logoW
    const rotulos: [string, string][] = [
      ['Versión', formato.version ?? '1'],
      ['Código', formato.codigo ?? ''],
      ['Área', 'SST'],
      // Del formato, no de la inspección: son el control del documento.
      ['Fecha Responsable', ddmmaaaa(formato.fecha_responsable)],
      ['Fecha de Revisión', ddmmaaaa(formato.fecha_revision)],
    ]
    const w = libre / rotulos.length
    rotulos.forEach(([r, v], i) => {
      const x = ML + logoW + i * w
      celda(x, y + altoT, w, altoT, r, { bold: true, size: 7 })
      celda(x, y + altoT * 2, w, altoT, v, { size: 7.5 })
    })
    y += altoT * 3

    // ── Fecha, lugar, hora, responsables, periodicidad ─────────────
    const anchoPer = 72
    const util = CW - anchoPer
    const par = (x: number, yy: number, w: number, rot: string, valor: string) => {
      const wr = w * 0.40
      rotulo(x, yy, wr, altoT, rot, 5.8)
      celda(x + wr, yy, w - wr, altoT, valor, { size: 7.5, alinear: 'left' })
    }

    const tres = util / 3
    par(ML, y, tres, 'FECHA DE LA INSPECCIÓN', ddmmaaaa(inspeccion.fecha))
    par(ML + tres, y, tres, 'LUGAR', lugarDe(inspeccion))
    par(ML + tres * 2, y, tres, 'HORA INSPECCIÓN', inspeccion.hora ?? '')
    par(ML, y + altoT, tres, 'RESPONSABLE DE LA INSPECCIÓN',
      inspeccion.responsable_nombre ?? '')
    par(ML + tres, y + altoT, tres, 'CARGO', inspeccion.responsable_cargo ?? '')
    par(ML + tres * 2, y + altoT, tres, 'RESPONSABLE DEL LUGAR',
      inspeccion.responsable_lugar ?? '')

    // La periodicidad: el rótulo arriba y las cuatro casillas en dos filas,
    // con la X en rojo donde va, igual que en la hoja.
    rotulo(ML + util, y, anchoPer, altoT * 0.8, 'PERIODICIDAD DE INSPECCIÓN', 5.8)
    const ops = PERIODICIDADES_FORMATO
    const alturaOp = (altoT * 2 - altoT * 0.8) / 2
    const wo = anchoPer / 4
    ops.forEach((o, i) => {
      const fila = Math.floor(i / 2), col = i % 2
      const x = ML + util + col * wo * 2
      const yy = y + altoT * 0.8 + fila * alturaOp
      celda(x, yy, wo, alturaOp, o.nombre.toUpperCase(),
        { bold: true, size: 5.4, fondo: C.verde, color: C.blanco })
      celda(x + wo, yy, wo, alturaOp,
        inspeccion.periodicidad === o.id ? 'X' : '',
        { bold: true, size: 8, color: C.rojo })
    })
    y += altoT * 2

    // ── Indicaciones ───────────────────────────────────────────────
    if (formato.indicaciones) {
      celda(ML, y, CW, 5, 'Indicaciones: ' + formato.indicaciones,
        { size: 6, alinear: 'left' })
      y += 5
    }

    // ── El encabezado de la tabla ──────────────────────────────────
    const altoEnc = ALTO_BANDA + ALTO_CRITERIOS
    let x = ML
    for (const banda of bandas) {
      const ancho = banda.columnas.reduce((s, c) => s + anchoDe(c), 0)
      if (banda.titulo) {
        // Banda con título: el título arriba y sus columnas debajo.
        celda(x, y, ancho, ALTO_BANDA, banda.titulo,
          { bold: true, size: 6, fondo: C.crema })
        let xc = x
        for (const col of banda.columnas) {
          celda(xc, y + ALTO_BANDA, anchoDe(col), ALTO_CRITERIOS, col.etiqueta,
            { bold: true, size: 5.8, fondo: C.crema })
          xc += anchoDe(col)
        }
      } else {
        // Sin título: cada columna ocupa todo el alto.
        let xc = x
        for (const col of banda.columnas) {
          celda(xc, y, anchoDe(col), altoEnc, col.etiqueta,
            { bold: true, size: 6, fondo: C.crema })
          xc += anchoDe(col)
        }
      }
      x += ancho
    }

    // Las bandas verdes de los grupos de criterios, y debajo los nombres.
    let indice = 0
    for (const g of formato.grupos ?? []) {
      const n = g.criterios.length
      if (!n) continue
      celda(xDeCriterio(indice), y, anchoCrit * n, ALTO_BANDA, g.titulo.toUpperCase(),
        { bold: true, size: 6, fondo: C.verde, color: C.blanco })
      g.criterios.forEach((cr, k) => {
        celdaGirada(xDeCriterio(indice + k), y + ALTO_BANDA, anchoCrit,
          ALTO_CRITERIOS, cr.titulo)
      })
      indice += n
    }
    y += altoEnc

    texto(inspeccion.consecutivo ?? '', ML, 7.5, 6.5, C.grisTexto, true)
    if (hojas > 1) {
      texto(`Hoja ${hoja} de ${hojas}`, W - MR, 7.5, 6, C.grisTexto, false, 'right')
    }
    return y
  }

  // ── Cuántas filas caben por hoja ────────────────────────────────────
  const alturaPie = 38
  const porHoja = Math.max(1, Math.floor((H - yTabla - ALTO_BANDA - ALTO_CRITERIOS
    - alturaPie - 8) / ALTO_FILA))
  const hojas = Math.max(1, Math.ceil(items.length / porHoja))

  const filaDeElemento = (it: ItemInspeccion, y: number) => {
    let x = ML
    for (const col of columnas) {
      celda(x, y, anchoDe(col), ALTO_FILA, valorDe(it, col.clave), {
        size: col.clave === 'codigo' ? 6.5 : 5.8,
        bold: col.clave === 'codigo',
        alinear: col.clave === 'ubicacion' ? 'left' : 'center',
      })
      x += anchoDe(col)
    }
    criterios.forEach((cr, i) => {
      const m = it.respuestas?.[cr.id]
      celda(xDeCriterio(i), y, anchoCrit, ALTO_FILA, m ?? '', {
        bold: true, size: 6.5,
        color: m === 'NC' ? C.rojo : m === 'C' ? C.verdeOk : C.grisTexto,
      })
    })
  }

  for (let hoja = 0; hoja < hojas; hoja++) {
    if (hoja > 0) doc.addPage()
    let y = encabezado(hoja + 1, hojas)

    for (const it of items.slice(hoja * porHoja, (hoja + 1) * porHoja)) {
      filaDeElemento(it, y)
      y += ALTO_FILA
    }

    if (hoja !== hojas - 1) continue

    // ── El pie, solo en la última hoja ───────────────────────────────
    y += 2
    const conHallazgo = items.filter(i => String(i.hallazgo ?? '').trim())
    const cuentaTotal = contarTodo(items, criterios)

    celda(ML, y, CW * 0.72, 5.5, 'OBSERVACIONES ADICIONALES',
      { bold: true, size: 6.5, fondo: C.verde, color: C.blanco, alinear: 'left' })
    celda(ML + CW * 0.72, y, CW * 0.28, 5.5, 'RESULTADO',
      { bold: true, size: 6.5, fondo: C.verde, color: C.blanco })
    y += 5.5

    const lineas: string[] = []
    for (const it of conHallazgo) {
      const p = contar(it.respuestas, criterios)
      lineas.push(`${it.codigo ?? ''}: ${it.hallazgo}`
        + (p.nc ? ` (${p.nc} criterio${p.nc > 1 ? 's' : ''} en NC)` : ''))
    }
    if (String(inspeccion.observaciones ?? '').trim()) {
      lineas.push(String(inspeccion.observaciones).trim())
    }
    const altoObs = 17
    celda(ML, y, CW * 0.72, altoObs,
      lineas.length ? lineas.join('\n') : 'Sin hallazgos.',
      { size: 6, alinear: 'left' })

    const xr = ML + CW * 0.72, wr = CW * 0.28
    celda(xr, y, wr, altoObs, '', {})
    const pct = cuentaTotal.cumplimiento
    texto(pct === null ? '—' : `${pct}%`, xr + wr / 2, y + 7.5, 15,
      pct === null ? C.grisTexto : pct >= 90 ? C.verdeOk : pct >= 70 ? C.ambar : C.rojo,
      true, 'center')
    texto('cumplimiento', xr + wr / 2, y + 10.6, 5.5, C.grisTexto, false, 'center')
    texto(`${items.length} elemento(s) - C ${cuentaTotal.c} - NC ${cuentaTotal.nc}`
      + ` - NA ${cuentaTotal.na}`,
      xr + wr / 2, y + 14.5, 5.5, C.oscuro, false, 'center')
    y += altoObs

    // La firma
    const wf = 72
    celda(ML, y, wf, 15, '', {})
    if (fotoFirma) {
      try {
        doc.addImage(fotoFirma, /^data:image\/png/i.test(fotoFirma) ? 'PNG' : 'JPEG',
          ML + 6, y + 1, wf - 12, 9.5)
      } catch { /* sin firma sale igual */ }
    }
    texto('FIRMA DE QUIEN REALIZA LA INSPECCIÓN', ML + wf / 2, y + 13.3, 5.4,
      C.oscuro, true, 'center')

    celda(ML + wf, y, CW - wf, 15, '', {})
    texto(inspeccion.responsable_nombre ?? '', ML + wf + 3, y + 5, 7.5, C.oscuro, true)
    texto(inspeccion.responsable_cargo ?? '', ML + wf + 3, y + 9, 6.5, C.grisTexto)
    texto(
      inspeccion.estado === 'cerrada'
        ? `Cerrada el ${ddmmaaaa(String(inspeccion.cerrada_at ?? '').slice(0, 10))}`
        : 'BORRADOR - todavía no está cerrada',
      W - MR - 3, y + 5, 6.5,
      inspeccion.estado === 'cerrada' ? C.verdeOk : C.rojo, true, 'right')
    texto(empresa, W - MR - 3, y + 9, 6, C.grisTexto, false, 'right')
  }

  // ── La lámina del final ─────────────────────────────────────────────
  // El formato la lleva, y es lo que mira quien inspecciona cuando no sabe
  // si eso que está viendo es el anillo o el precinto. Va en su propia hoja
  // para que salga grande: metida en un rincón no se le ve nada.
  if (fotoPie) {
    const m = await medidas(fotoPie)
    doc.addPage()
    if (formato.pie_titulo) {
      texto(formato.pie_titulo.toUpperCase(), W / 2, 14, 11, C.verde, true, 'center')
    }
    const arriba = formato.pie_titulo ? 20 : 12
    const alto = H - arriba - 10
    const ancho = m ? Math.min(CW, alto * (m.w / m.h)) : CW * 0.5
    const altoReal = m ? Math.min(alto, ancho * (m.h / m.w)) : alto
    try {
      doc.addImage(fotoPie, /^data:image\/png/i.test(fotoPie) ? 'PNG' : 'JPEG',
        (W - ancho) / 2, arriba, ancho, altoReal)
    } catch { /* si no entra, la hoja sale con su título y ya */ }
    texto(`${formato.codigo ?? ''} v${formato.version ?? ''} - ${empresa}`,
      W / 2, H - 5, 6, C.grisTexto, false, 'center')
  }

  const nombre = `${formato.codigo ?? 'Inspección'} ${inspeccion.consecutivo ?? ''}`
    + `${lugarDe(inspeccion) ? ' ' + lugarDe(inspeccion) : ''}.pdf`
  doc.save(nombre.replace(/[\\/:*?"<>|]/g, '-'))
}
