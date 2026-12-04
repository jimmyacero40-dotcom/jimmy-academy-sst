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
import { estadoDeCompromiso, observacionDeCompromiso } from './comites'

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
  /**
   * El recuadro donde va la X.
   *
   * En el formato cada etiqueta lleva al lado una celda con un cuadro. El
   * cuadro se dibuja siempre, esté marcado o no: un formato impreso para
   * firmar a mano tiene que traer los cuadros vacíos.
   */
  const cuadro = (x: number, w: number, alto: number, marcada: boolean) => {
    const lado = Math.min(w * 0.5, alto * 0.62)
    const cx = x + w / 2 - lado / 2
    const cy = y + alto / 2 - lado / 2
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.35)
    doc.rect(cx, cy, lado, lado, 'S')
    if (marcada) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(lado * 2.4)
      doc.setTextColor(0, 0, 0)
      doc.text('X', cx + lado / 2, cy + lado / 2 + lado * 0.34, { align: 'center' })
    }
  }
  /** El cuadro ocupando una celda entera, que es como va en los puntos 3 y 8. */
  const casilla = (a: string, b: string, alto: number, marcada: boolean) => {
    const c = col(a, b)
    borde(c.x, y, c.w, alto)
    cuadro(c.x, c.w, alto, marcada)
  }

  const valor = (a: string, b: string, s: string, alto: number, size = 8) => {
    const c = col(a, b)
    borde(c.x, y, c.w, alto)
    texto(s, c.x, y, c.w, alto, { size })
  }

  encabezado()

  // ── Identificación legal del comité ──
  seccion('IDENTIFICACIÓN LEGAL DEL COMITÉ')
  // Cada etiqueta con su cuadro al lado, en las mismas columnas del Excel.
  const tipos: [string, string, string, string][] = [
    ['A', 'B', 'C', 'VIGIA SST/COPASST'],
    ['D', 'D', 'E', 'COMITÉ DE CONVIVENCIA LABORAL'],
    ['F', 'F', 'G', 'BRIGADAS DE EMERGENCIA'],
    ['H', 'H', 'I', 'COMITÉ VIAL'],
  ]
  /** Cuál de las cuatro casillas del formato le corresponde a este comité. */
  const marcado = (t: string) => {
    const x = d.comite.tipo
    return (x === 'copasst' && t.startsWith('VIGIA'))
      || (x === 'convivencia' && t.includes('CONVIVENCIA'))
      || (x === 'brigadas' && t.startsWith('BRIGADAS'))
      || (x === 'vial' && t.includes('VIAL'))
  }
  for (const [a, b, caja, t] of tipos) {
    const c = col(a, b)
    fondo(c.x, y, c.w, 9, CREMA); borde(c.x, y, c.w, 9)
    texto(t, c.x, y, c.w, 9, { size: 6, bold: true })
    casilla(caja, caja, 9, marcado(t))
  }
  y += 9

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
  etiqueta('A', 'B', 'TIPO DE REUNIÓN', 7)
  const ordinaria = r.tipo_reunion !== 'extraordinaria'
  const cajas: [string, string, string, boolean][] = [
    ['C', 'D', 'ORDINARIA', ordinaria],
    ['E', 'F', 'EXTRA ORDINARIA', !ordinaria],
  ]
  for (const [a, caja, t, on] of cajas) {
    const c = col(a, a)
    fondo(c.x, y, c.w, 7, CREMA); borde(c.x, y, c.w, 7)
    texto(t, c.x, y, c.w, 7, { size: 6, bold: true })
    casilla(caja, caja, 7, on)
  }
  etiqueta('G', 'G', 'N° ACTA', 7)
  valor('H', 'I', r.numero_acta ?? '', 7, 8)
  y += 7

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
    } else if (r.firmada_en_papel && a.asistio !== false) {
      /*
       * Acta firmada a mano: la firma está en el original, no aquí.
       *
       * Se dice en la casilla en vez de dejarla vacía, porque una casilla
       * vacía se lee como que la persona no firmó. Y no se le estampa su
       * firma registrada: ella firmó el papel, no esto.
       */
      const c = col('H', 'I')
      texto('Firmada en el original', c.x, y, c.w, alto, { size: 5.5, color: GRIS })
    }
    y += alto
  })
  if (r.firmada_en_papel) {
    const c = col('A', 'I')
    borde(c.x, y, c.w, 6)
    texto('Acta diligenciada y firmada en físico. El original firmado reposa en el archivo del '
      + 'sistema de gestión; esta impresión es la transcripción del acta.',
      c.x, y, c.w, 6, { size: 6, align: 'left', pad: 2, color: GRIS })
    y += 6
  }

  // ── 2. Quórum ──
  seccion('2. VERIFICACIÓN DEL QUORUM')
  /*
   * El quórum se cuenta sobre los principales que asistieron.
   *
   * Un suplente va cuando falta su principal; contarlos a todos daría un
   * quórum que el comité no tuvo.
   */
  const cuentan = d.asistentes.filter(a => a.cuenta_quorum && a.asistio !== false)
  const minimo = cuentan.length > 0 ? Math.floor(cuentan.length / 2) + 1 : 0
  const hay = cuentan.length > 0 && cuentan.length >= minimo

  const ALTO_Q = 11
  etiqueta('A', 'B', 'N° TOTAL INTEGRANTES DEL COMITÉ', ALTO_Q, 6)
  valor('C', 'C', String(cuentan.length), ALTO_Q)
  etiqueta('D', 'D', 'N° MINIMO REQUERIDO PARA EL QUORUM', ALTO_Q, 5.5)
  valor('E', 'E', String(minimo), ALTO_Q)
  etiqueta('F', 'G', '¿EXISTE QUORUM DELIBERATORIO Y DECISORIO?', ALTO_Q, 5.5)
  /*
   * El SÍ y el NO, cada uno con su recuadro para la X.
   *
   * La celda se parte en dos: la etiqueta y el cuadro. El cuadro se dibuja
   * siempre, marcado o no, como en los puntos 3 y 8: un formato impreso para
   * diligenciar a mano tiene que traer los dos cuadros vacíos.
   */
  for (const [c0, t, on] of [['H', 'SI', hay], ['I', 'NO', !hay]] as const) {
    const c = col(c0)
    fondo(c.x, y, c.w, ALTO_Q, CREMA); borde(c.x, y, c.w, ALTO_Q)
    const anchoTexto = c.w * 0.55
    texto(t, c.x, y, anchoTexto, ALTO_Q, { size: 7.5, bold: true })
    cuadro(c.x + anchoTexto, c.w - anchoTexto, ALTO_Q, on)
  }
  y += ALTO_Q

  // ── 3. Acta anterior ──
  /*
   * El punto 3 no lleva franja a todo lo ancho.
   *
   * En el formato el título verde ocupa de la A a la E y a su derecha van
   * «SE APRUEBA» y «NO SE APRUEBA», cada uno con su cuadro.
   */
  cabe(14)
  const ALTO_3 = 9
  const tit3 = col('A', 'E')
  fondo(tit3.x, y, tit3.w, ALTO_3, VERDE); borde(tit3.x, y, tit3.w, ALTO_3)
  texto('3. REVISIÓN Y APROBACIÓN DEL ACTA ANTERIOR', tit3.x, y, tit3.w, ALTO_3,
    { size: 8, bold: true, color: BLANCO })
  const sa = col('F'), nsa = col('H')
  fondo(sa.x, y, sa.w, ALTO_3, CREMA); borde(sa.x, y, sa.w, ALTO_3)
  texto('SE APRUEBA', sa.x, y, sa.w, ALTO_3, { size: 6.5, bold: true })
  casilla('G', 'G', ALTO_3, r.acta_anterior_aprobada === true)
  fondo(nsa.x, y, nsa.w, ALTO_3, CREMA); borde(nsa.x, y, nsa.w, ALTO_3)
  texto('NO SE APRUEBA', nsa.x, y, nsa.w, ALTO_3, { size: 6.5, bold: true })
  casilla('I', 'I', ALTO_3, r.acta_anterior_aprobada === false)
  y += ALTO_3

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
    /*
     * OBSERVACIONES lleva el identificador de la Matriz de Mejoras, escrito
     * completo, y debajo el acta de donde viene el compromiso. Los dos números
     * se nombran para que no se confundan: COPASST-2026-001 es el acta y
     * R-116 es el registro de la matriz. Va como texto, sin enlaces.
     */
    const observacion = [
      observacionDeCompromiso(p as any),
      p.acta ? `Viene del acta ${p.acta}` : '',
      p.cerrado_nota ? `Cierre informado: ${p.cerrado_nota}` : '',
    ].filter(Boolean).join('\n')

    const alto = Math.max(9,
      altoDe(p.accion ?? '', col('B', 'D').w, 7),
      altoDe(observacion, col('H', 'I').w, 6.5))
    if (y + alto > ABAJO) { hoja(); encabezadoPend() }
    const celdas: [string, string, string][] = [
      ['A', 'A', String(i + 1)],
      ['B', 'D', p.accion ?? ''],
      ['E', 'F', p.responsable ?? p.responsable_hallazgo ?? ''],
      ['G', 'G', estadoDeCompromiso(p as any)],
      ['H', 'I', observacion],
    ]
    for (const [x1, x2, t] of celdas) {
      const c = col(x1, x2); borde(c.x, y, c.w, alto)
      texto(t, c.x, y, c.w, alto,
        { size: 6.5, align: x1 === 'B' || x1 === 'H' ? 'left' : 'center', pad: 1.5 })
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
    /*
     * La última columna dice en qué quedó el compromiso.
     *
     * Si SST no lo aprobó, lo dice con su motivo. Dejarla en blanco hacía que
     * un compromiso ya revisado se leyera como uno todavía en espera, y el
     * acta no mostraba que hubo una decisión ni cuál fue.
     */
    const seguimiento = c0.matriz_numero
      ? c0.matriz_numero
      : c0.estado_solicitud === 'rechazado'
        ? ['No aprobado por SST', c0.motivo_rechazo].filter(Boolean).join(': ')
        : c0.estado_solicitud === 'pendiente' ? 'En revisión' : ''

    const alto = Math.max(11,
      altoDe(c0.accion ?? '', col('B', 'D').w, 7),
      altoDe(seguimiento, col('I').w, 6))
    if (y + alto > ABAJO) { hoja(); encabezadoComp() }
    const celdas: [string, string, string][] = [
      ['A', 'A', String(i + 1)],
      ['B', 'D', c0.accion ?? ''],
      ['E', 'F', c0.responsable ?? ''],
      ['G', 'H', [fecha(c0.fecha_compromiso), c0.evidencia].filter(Boolean).join(' · ')],
      ['I', 'I', seguimiento],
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
