/**
 * El acta de reunión de comité, en el formato AVC-FR46 V1.
 *
 * Como el AVC-FR54 y el AVC-FR05: es el formato controlado del sistema de
 * gestión documental, con sus mismas secciones, sus mismos colores y su mismo
 * orden. No lleva la marca de AgroSafe ni numeración propia, porque lo que se
 * imprime tiene que poder compararse contra el formato y ser el mismo papel.
 *
 * A diferencia de la tarjeta de reporte, esta no cabe en una hoja: los
 * recuadros de novedades, hallazgos y compromisos crecen con lo que se
 * escriba. Se pagina sola y el encabezado legal se repite en cada hoja, que es
 * como se imprime un formato de varias páginas.
 */

import { FR54_IMAGENES } from './tarjeta-hse-imagenes'

type RGB = [number, number, number]

const HOJA_W = 215.9, HOJA_H = 279.4      // carta, en milímetros
const MARGEN_X = 10
const ARRIBA = 10
const ABAJO = HOJA_H - 12

const VERDE: RGB = [27, 61, 41]
const CREMA: RGB = [239, 230, 147]
const BLANCO: RGB = [255, 255, 255]
const NEGRO: RGB = [0, 0, 0]
const GRIS: RGB = [120, 120, 120]

const ANCHO = HOJA_W - MARGEN_X * 2

/** Las nueve columnas A..I del formato, repartidas en el ancho de la hoja. */
const COLS = [3.16, 11.83, 11.5, 11.5, 11.5, 11.5, 11.5, 12.5, 11.5]
const TOTAL = COLS.reduce((a, b) => a + b, 0)
const X: number[] = COLS.reduce<number[]>((acc, w, i) => {
  acc.push(i === 0 ? MARGEN_X : acc[i - 1] + (COLS[i - 1] / TOTAL) * ANCHO)
  return acc
}, [])
const W = COLS.map(w => (w / TOTAL) * ANCHO)

/** De la letra de columna a su x y su ancho, como en el Excel. */
const col = (a: string, b = a) => {
  const i = a.charCodeAt(0) - 65, j = b.charCodeAt(0) - 65
  return { x: X[i], w: X[j] + W[j] - X[i] }
}

const fecha = (f?: string | null) => {
  if (!f) return ''
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-CO')
}
const hora = (h?: string | null) => (h ? String(h).slice(0, 5) : '')

export interface ActaParaPDF {
  comite: { nombre: string; tipo: string; vigencia_inicio?: string | null
    vigencia_fin?: string | null; documento_codigo?: string | null; documento_fecha?: string | null }
  reunion: any
  asistentes: any[]
  compromisos: any[]
  /** §4: lo que quedó pendiente de actas anteriores. */
  pendientes: any[]
}

export async function exportarActaFR46(d: ActaParaPDF) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'letter' })

  let y = ARRIBA

  const fondo = (x: number, yy: number, w: number, h: number, c: RGB) => {
    doc.setFillColor(...c); doc.rect(x, yy, w, h, 'F')
  }
  const borde = (x: number, yy: number, w: number, h: number, grosor = 0.2) => {
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(grosor); doc.rect(x, yy, w, h, 'S')
  }

  /** Texto dentro de un recuadro, centrado o a la izquierda, que no se sale. */
  const texto = (
    s: string, x: number, yy: number, w: number, h: number,
    o: { size?: number; bold?: boolean; color?: RGB; align?: 'left' | 'center'; pad?: number } = {},
  ) => {
    if (!s) return
    const pad = o.pad ?? 1.2
    const align = o.align ?? 'center'
    let size = o.size ?? 9
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
    doc.setTextColor(...(o.color ?? NEGRO))
    let lineas: string[] = []
    for (;;) {
      doc.setFontSize(size)
      lineas = doc.splitTextToSize(s, w - pad * 2)
      if (lineas.length * size * 0.352778 * 1.18 <= h - 0.8 || size <= 5) break
      size -= 0.5
    }
    const interlinea = size * 0.352778 * 1.18
    let ty = yy + (h - lineas.length * interlinea) / 2 + size * 0.352778 * 0.82
    for (const l of lineas) {
      doc.text(l, align === 'center' ? x + w / 2 : x + pad, ty, { align })
      ty += interlinea
    }
  }

  /** Cuánto alto necesita un texto a ese ancho. */
  const altoDe = (s: string, w: number, size = 9) => {
    doc.setFontSize(size); doc.setFont('helvetica', 'normal')
    const lineas = doc.splitTextToSize(s || ' ', w - 3)
    return Math.max(6, lineas.length * size * 0.352778 * 1.25 + 2)
  }

  // ── El encabezado legal, que se repite en cada hoja ──
  function encabezado() {
    const alto = 16
    const logo = col('A', 'B')
    borde(logo.x, y, logo.w, alto)
    try {
      const h = alto * 0.8, w = h * (120 / 159)
      doc.addImage(FR54_IMAGENES.logo, 'JPEG', logo.x + (logo.w - w) / 2, y + alto * 0.1, w, h)
    } catch { /* vacío antes que roto */ }

    const titulo = col('C', 'I')
    borde(titulo.x, y, titulo.w, 6)
    texto('REUNIONES COMITÉS', titulo.x, y, titulo.w, 6, { size: 12, bold: true })

    const cab: [string, string, string, string][] = [
      ['C', 'C', 'Versión', '1'],
      ['D', 'D', 'Código', 'AVC-FR46'],
      ['E', 'E', 'Área', 'SST'],
      ['F', 'G', 'Fecha Elaboración', '29/01/2026'],
      ['H', 'I', 'Fecha de Revisión', ''],
    ]
    for (const [a, b, etiqueta, valor] of cab) {
      const c = col(a, b)
      borde(c.x, y + 6, c.w, 5); borde(c.x, y + 11, c.w, 5)
      texto(etiqueta, c.x, y + 6, c.w, 5, { size: 6.5, bold: true })
      texto(valor, c.x, y + 11, c.w, 5, { size: 6.5 })
    }
    y += alto + 2
  }

  function hoja() { doc.addPage(); y = ARRIBA; encabezado() }
  const cabe = (alto: number) => { if (y + alto > ABAJO) hoja() }

  /** La franja verde de una sección. */
  const seccion = (titulo: string) => {
    cabe(12)
    const c = col('A', 'I')
    fondo(c.x, y, c.w, 6, VERDE); borde(c.x, y, c.w, 6)
    texto(titulo, c.x, y, c.w, 6, { size: 8.5, bold: true, color: BLANCO })
    y += 6
  }
  /** Una celda con fondo crema, de las que el formato usa como etiqueta. */
  const etiqueta = (a: string, b: string, s: string, alto: number, size = 7) => {
    const c = col(a, b)
    fondo(c.x, y, c.w, alto, CREMA); borde(c.x, y, c.w, alto)
    texto(s, c.x, y, c.w, alto, { size, bold: true })
  }
  const valor = (a: string, b: string, s: string, alto: number, size = 8) => {
    const c = col(a, b)
    borde(c.x, y, c.w, alto)
    texto(s, c.x, y, c.w, alto, { size })
  }

  encabezado()

  // ── Identificación legal del comité ──
  seccion('IDENTIFICACIÓN LEGAL DEL COMITÉ')
  const tipos: [string, string, string][] = [
    ['A', 'B', 'VIGIA SST/COPASST'], ['C', 'D', 'COPASST'],
    ['E', 'F', 'BRIGADAS DE EMERGENCIA'], ['G', 'I', 'COMITÉ VIAL'],
  ]
  /*
   * Cuál de las cuatro casillas se marca.
   *
   * El formato trae vigía/COPASST, COPASST, brigadas y comité vial. El comité
   * de convivencia no tiene casilla propia, así que no se marca ninguna: poner
   * la X en la de vigía sería decir que es otro comité. Su nombre queda
   * escrito debajo, que es lo honesto mientras el formato no se actualice.
   */
  const marcado = (t: string) => {
    const x = d.comite.tipo
    return (x === 'copasst' && t === 'COPASST')
      || (x === 'brigadas' && t.startsWith('BRIGADAS'))
      || (x === 'vial' && t.includes('VIAL'))
  }
  for (const [a, b, t] of tipos) {
    const c = col(a, b)
    fondo(c.x, y, c.w, 7, CREMA); borde(c.x, y, c.w, 7)
    texto(marcado(t) ? `X  ${t}` : t, c.x, y, c.w, 7, { size: 6.5, bold: true })
  }
  y += 7

  if (d.comite.tipo === 'convivencia') {
    const c = col('A', 'I')
    borde(c.x, y, c.w, 5)
    texto(`COMITÉ: ${d.comite.nombre}`, c.x, y, c.w, 5,
      { size: 7, bold: true, align: 'left', pad: 2 })
    y += 5
  }

  etiqueta('A', 'B', 'PERIODO DE VIGENCIA', 10, 7)
  const periodo = [['INICIO', d.comite.vigencia_inicio], ['FIN', d.comite.vigencia_fin]] as const
  periodo.forEach(([t, v], i) => {
    const e = col('C'), val = col('D', 'E')
    fondo(e.x, y + i * 5, e.w, 5, CREMA); borde(e.x, y + i * 5, e.w, 5)
    texto(t, e.x, y + i * 5, e.w, 5, { size: 6.5, bold: true })
    borde(val.x, y + i * 5, val.w, 5)
    texto(fecha(v), val.x, y + i * 5, val.w, 5, { size: 7.5 })
  })
  etiqueta('F', 'F', 'DOCUMENTO VALIDEZ', 10, 6.5)
  const docs = [['CÓDIGO', d.comite.documento_codigo], ['FECHA EXPEDICIÓN', fecha(d.comite.documento_fecha)]] as const
  docs.forEach(([t, v], i) => {
    const e = col('G'), val = col('H', 'I')
    fondo(e.x, y + i * 5, e.w, 5, CREMA); borde(e.x, y + i * 5, e.w, 5)
    texto(t, e.x, y + i * 5, e.w, 5, { size: 6, bold: true })
    borde(val.x, y + i * 5, val.w, 5)
    texto(String(v ?? ''), val.x, y + i * 5, val.w, 5, { size: 7.5 })
  })
  y += 10

  // ── Datos de la reunión ──
  const r = d.reunion
  seccion('DATOS DE LA REUNIÓN')
  etiqueta('A', 'B', 'TIPO DE REUNIÓN', 6)
  const ordinaria = r.tipo_reunion !== 'extraordinaria'
  const cajas: [string, string, string, boolean][] = [
    ['C', 'D', 'ORDINARIA', ordinaria],
    ['E', 'F', 'EXTRA ORDINARIA', !ordinaria],
  ]
  for (const [a, b, t, on] of cajas) {
    const c = col(a, b)
    fondo(c.x, y, c.w, 6, CREMA); borde(c.x, y, c.w, 6)
    texto(on ? `X  ${t}` : t, c.x, y, c.w, 6, { size: 6.5, bold: true })
  }
  etiqueta('G', 'G', 'N° ACTA', 6)
  valor('H', 'I', r.numero_acta ?? '', 6, 8)
  y += 6

  etiqueta('A', 'B', 'FECHA', 6); valor('C', 'E', fecha(r.fecha), 6)
  etiqueta('F', 'G', 'LUGAR', 6); valor('H', 'I', r.lugar ?? '', 6)
  y += 6
  etiqueta('A', 'B', 'HORA INICIO', 6); valor('C', 'E', hora(r.hora_inicio), 6)
  etiqueta('F', 'G', 'HORA FINALIZACIÓN', 6); valor('H', 'I', hora(r.hora_fin), 6)
  y += 6

  // ── Orden del día ──
  seccion('ORDEN DEL DÍA')
  const orden: [string, string][] = [
    ['1. Verificación de asistencia', '6. Hallazgos y recomendaciones del comité'],
    ['2. Verificación de Quorum', '7. Decisiones, acuerdos y compromisos'],
    ['3. Revisión y aprobación del acta anterior', '8. Declaración de validez'],
    ['4. Seguimiento a compromisos pendientes', '9. Cierre de la reunión'],
    ['5. Revisión de novedades en SST/desarrollo de la reunión', ''],
  ]
  for (const [izq, der] of orden) {
    const a = col('A', 'E'), b = col('F', 'I')
    borde(a.x, y, a.w, 5); borde(b.x, y, b.w, 5)
    texto(izq, a.x, y, a.w, 5, { size: 7, align: 'left', pad: 2 })
    texto(der, b.x, y, b.w, 5, { size: 7, align: 'left', pad: 2 })
    y += 5
  }

  // ── 1. Asistencia ──
  seccion('1. VERIFICACIÓN DE ASISTENCIA')
  const colsAsis: [string, string, string][] = [
    ['A', 'A', 'N°'], ['B', 'C', 'NOMBRES Y APELLIDOS'], ['D', 'E', 'CÉDULA'],
    ['F', 'G', 'CARGO Y/O FUNCIÓN'], ['H', 'I', 'FIRMA'],
  ]
  const encabezadoAsis = () => {
    for (const [a, b, t] of colsAsis) {
      const c = col(a, b)
      fondo(c.x, y, c.w, 6, CREMA); borde(c.x, y, c.w, 6)
      texto(t, c.x, y, c.w, 6, { size: 7, bold: true })
    }
    y += 6
  }
  encabezadoAsis()
  d.asistentes.forEach((a, i) => {
    const alto = 11
    if (y + alto > ABAJO) { hoja(); encabezadoAsis() }
    const celdas: [string, string, string][] = [
      ['A', 'A', String(i + 1)],
      ['B', 'C', a.nombre + (a.es_invitado ? ' (invitado)' : '')],
      ['D', 'E', a.cedula ?? ''],
      ['F', 'G', [a.cargo, a.rol_comite].filter(Boolean).join(' · ')],
      ['H', 'I', ''],
    ]
    for (const [x1, x2, t] of celdas) {
      const c = col(x1, x2)
      borde(c.x, y, c.w, alto)
      if (t) texto(t, c.x, y, c.w, alto, { size: 6.5 })
    }
    if (a.firma) {
      const c = col('H', 'I')
      try { doc.addImage(a.firma, 'PNG', c.x + 2, y + 1, c.w - 4, alto - 2) } catch { /* sigue */ }
    }
    y += alto
  })

  // ── 2. Quórum ──
  seccion('2. VERIFICACIÓN DEL QUORUM')
  const cuentan = d.asistentes.filter(a => a.cuenta_quorum)
  const minimo = cuentan.length > 0 ? Math.floor(cuentan.length / 2) + 1 : 0
  const hay = cuentan.length > 0 && cuentan.length >= minimo
  etiqueta('A', 'C', 'N° TOTAL INTEGRANTES DEL COMITÉ', 10, 6.5)
  valor('D', 'D', String(cuentan.length), 10)
  etiqueta('E', 'F', 'N° MINIMO REQUERIDO PARA EL QUORUM', 10, 6)
  valor('G', 'G', String(minimo), 10)
  const si = col('H'), no = col('I')
  fondo(si.x, y, si.w, 10, CREMA); borde(si.x, y, si.w, 10)
  texto(hay ? 'X  SI' : 'SI', si.x, y, si.w, 10, { size: 7, bold: true })
  fondo(no.x, y, no.w, 10, CREMA); borde(no.x, y, no.w, 10)
  texto(!hay ? 'X  NO' : 'NO', no.x, y, no.w, 10, { size: 7, bold: true })
  y += 10
  const nota = col('A', 'I')
  borde(nota.x, y, nota.w, 5)
  texto('¿EXISTE QUORUM DELIBERATORIO Y DECISORIO? Se cuenta sobre los integrantes principales.',
    nota.x, y, nota.w, 5, { size: 6, align: 'left', pad: 2, color: GRIS })
  y += 5

  // ── 3. Acta anterior ──
  seccion('3. REVISIÓN Y APROBACIÓN DEL ACTA ANTERIOR')
  const ap = col('A', 'E'), sa = col('F', 'G'), nsa = col('H', 'I')
  borde(ap.x, y, ap.w, 7)
  fondo(sa.x, y, sa.w, 7, CREMA); borde(sa.x, y, sa.w, 7)
  fondo(nsa.x, y, nsa.w, 7, CREMA); borde(nsa.x, y, nsa.w, 7)
  texto(r.acta_anterior_aprobada === true ? 'X  SE APRUEBA' : 'SE APRUEBA', sa.x, y, sa.w, 7, { size: 7, bold: true })
  texto(r.acta_anterior_aprobada === false ? 'X  NO SE APRUEBA' : 'NO SE APRUEBA', nsa.x, y, nsa.w, 7, { size: 7, bold: true })
  y += 7

  // ── 4. Compromisos pendientes ──
  seccion('4. SEGUIMIENTO A COMPROMISOS PENDIENTES')
  const colsPend: [string, string, string][] = [
    ['A', 'A', 'N°'], ['B', 'D', 'COMPROMISO'], ['E', 'F', 'RESPONSABLE'],
    ['G', 'G', 'ESTADO'], ['H', 'I', 'OBSERVACIONES'],
  ]
  const encabezadoPend = () => {
    for (const [a, b, t] of colsPend) {
      const c = col(a, b)
      fondo(c.x, y, c.w, 6, CREMA); borde(c.x, y, c.w, 6)
      texto(t, c.x, y, c.w, 6, { size: 7, bold: true })
    }
    y += 6
  }
  encabezadoPend()
  if (!d.pendientes.length) {
    const c = col('A', 'I'); borde(c.x, y, c.w, 7)
    texto('Sin compromisos pendientes de actas anteriores.', c.x, y, c.w, 7, { size: 7, color: GRIS })
    y += 7
  }
  d.pendientes.forEach((p, i) => {
    const alto = Math.max(9, altoDe(p.accion ?? '', col('B', 'D').w, 7))
    if (y + alto > ABAJO) { hoja(); encabezadoPend() }
    const celdas: [string, string, string][] = [
      ['A', 'A', String(i + 1)],
      ['B', 'D', p.accion ?? ''],
      ['E', 'F', p.responsable ?? p.responsable_hallazgo ?? ''],
      ['G', 'G', p.estado_hallazgo ?? 'PENDIENTE'],
      ['H', 'I', [p.matriz_numero, p.acta].filter(Boolean).join(' · ')],
    ]
    for (const [x1, x2, t] of celdas) {
      const c = col(x1, x2); borde(c.x, y, c.w, alto)
      texto(t, c.x, y, c.w, alto, { size: 6.5, align: x1 === 'B' ? 'left' : 'center', pad: 1.5 })
    }
    y += alto
  })

  // ── 5 y 6: los textos ──
  const bloque = (titulo: string, nota: string, contenido: string) => {
    seccion(titulo)
    const c = col('A', 'I')
    borde(c.x, y, c.w, 5)
    texto(nota, c.x, y, c.w, 5, { size: 6, align: 'left', pad: 2, color: GRIS })
    y += 5
    const alto = Math.max(22, altoDe(contenido, c.w, 8))
    cabe(alto)
    const c2 = col('A', 'I')
    borde(c2.x, y, c2.w, alto)
    texto(contenido || '', c2.x, y, c2.w, alto, { size: 8, align: 'left', pad: 2.5 })
    y += alto
  }
  bloque('5. REVISIÓN DE NOVEDADES',
    'Nota: Resumen claro y objetivo de los temas tratados, análisis realizados y observaciones',
    r.novedades ?? '')
  bloque('6. HALLAZGOS Y RECOMENDACIONES DEL COMITÉ',
    'Condiciones inseguras, actos inseguros, situaciones de convivencia, riesgos identificados',
    r.hallazgos ?? '')

  // ── 7. Decisiones, acuerdos y compromisos ──
  seccion('7. DECISIONES, ACUERDOS Y COMPROMISOS')
  const colsComp: [string, string, string][] = [
    ['A', 'A', 'N°'], ['B', 'D', 'ACCIÓN'], ['E', 'F', 'RESPONSABLE'],
    ['G', 'H', 'FECHA COMPROMISO/ EVIDENCIA'], ['I', 'I', 'N° SEGUIMIENTO MT. MEJORAS'],
  ]
  const encabezadoComp = () => {
    for (const [a, b, t] of colsComp) {
      const c = col(a, b)
      fondo(c.x, y, c.w, 8, CREMA); borde(c.x, y, c.w, 8)
      texto(t, c.x, y, c.w, 8, { size: 6, bold: true })
    }
    y += 8
  }
  encabezadoComp()
  if (!d.compromisos.length) {
    const c = col('A', 'I'); borde(c.x, y, c.w, 7)
    texto('Sin compromisos registrados.', c.x, y, c.w, 7, { size: 7, color: GRIS })
    y += 7
  }
  d.compromisos.forEach((c0, i) => {
    const alto = Math.max(11, altoDe(c0.accion ?? '', col('B', 'D').w, 7))
    if (y + alto > ABAJO) { hoja(); encabezadoComp() }
    const celdas: [string, string, string][] = [
      ['A', 'A', String(i + 1)],
      ['B', 'D', c0.accion ?? ''],
      ['E', 'F', c0.responsable ?? ''],
      ['G', 'H', [fecha(c0.fecha_compromiso), c0.evidencia].filter(Boolean).join(' · ')],
      ['I', 'I', c0.matriz_numero ?? (c0.estado_solicitud === 'pendiente' ? 'En revisión' : '')],
    ]
    for (const [x1, x2, t] of celdas) {
      const c = col(x1, x2); borde(c.x, y, c.w, alto)
      texto(t, c.x, y, c.w, alto, { size: 6.5, align: x1 === 'B' ? 'left' : 'center', pad: 1.5 })
    }
    y += alto
  })

  // ── 8 y 9 ──
  seccion('8. DECLARACIÓN DE VALIDEZ Y OBLIGATORIEDAD')
  const dec = col('A', 'I')
  const textoDec = 'Las decisiones y compromisos consignados en la presente acta son de obligatorio '
    + 'cumplimiento para los responsables designados, dentro de los plazos establecidos.'
  const altoDec = Math.max(10, altoDe(textoDec, dec.w, 7.5))
  cabe(altoDec)
  borde(dec.x, y, dec.w, altoDec)
  texto(textoDec, dec.x, y, dec.w, altoDec, { size: 7.5, align: 'left', pad: 2.5 })
  y += altoDec

  seccion('9. CIERRE DE LA REUNIÓN')
  etiqueta('A', 'C', 'HORA DE CIERRE', 7)
  valor('D', 'E', hora(r.hora_cierre), 7)
  etiqueta('F', 'G', 'FECHA PROXIMA REUNIÓN', 7, 6.5)
  valor('H', 'I', fecha(r.proxima_reunion), 7)
  y += 7

  const nombre = `AVC-FR46_${String(r.numero_acta ?? 'acta').replace(/\s+/g, '_')}.pdf`
  doc.save(nombre)
}
