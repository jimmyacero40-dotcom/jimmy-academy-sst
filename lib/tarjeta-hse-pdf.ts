/**
 * La tarjeta de reporte HSE, en el formato AVC-FR54 V1.
 *
 * Esto NO es un informe de la plataforma: es el formato controlado del sistema
 * de gestión documental, reproducido tal cual está el Excel —mismas columnas,
 * mismas filas, mismos colores, mismos iconos, mismo encabezado legal—. Por eso
 * no lleva la marca de AgroSafe ni numeración de páginas: lo que se imprime
 * tiene que poder compararse contra el formato y ser el mismo papel.
 *
 * Una sola hoja, tamaño carta, vertical. Si el trabajador escribió más de lo
 * que cabe en el recuadro, el texto se reduce hasta caber en vez de pasarse a
 * una segunda hoja, porque el formato es de una página.
 */

import type { ReporteHSE } from './reportes-hse'
import { FR54_IMAGENES } from './tarjeta-hse-imagenes'

type RGB = [number, number, number]

// ── La hoja ───────────────────────────────────────────────────────────
const HOJA_W = 215.9, HOJA_H = 279.4      // carta, en milímetros
const MARGEN_X = 6.35                      // 0.25", como el Excel
const MARGEN_Y = 10

/** Los anchos de columna A..H del Excel, en sus propias unidades. */
const COLS = [16.797, 15.199, 19, 12, 15.199, 15.199, 15.199, 15.199]

/** Los altos de las filas 1..30 del Excel, en puntos. */
const FILAS = [
  35, 18, 19.75, 3.5, 28.25, 28.25, 19, 30.5, 30.5, 19,
  25.25, 25.25, 25.25, 25.25, 25.25, 25.25, 25.25,
  16.25, 67.25, 16.25, 22.25, 17.5,
  26.5, 26.5, 26, 26.5, 26.5, 26.5, 21, 20.5,
]

// ── Los colores del formato ───────────────────────────────────────────
const VERDE: RGB = [27, 61, 41]       // franjas de sección
const CREMA: RGB = [239, 230, 147]    // casillas de tipo de reporte
const ROJO: RGB = [255, 0, 0]
const VERDE_CLARO: RGB = [64, 119, 66]
const AZUL: RGB = [79, 119, 161]
const BLANCO: RGB = [255, 255, 255]
const NEGRO: RGB = [0, 0, 0]

const CONTENIDO_W = HOJA_W - MARGEN_X * 2
const CONTENIDO_H = HOJA_H - MARGEN_Y * 2
const POR_UNIDAD = CONTENIDO_W / COLS.reduce((a, b) => a + b, 0)
const PT_A_MM = CONTENIDO_H / (FILAS.reduce((a, b) => a + b, 0) * 0.352778)

/** Dónde empieza cada columna, acumulado. */
const X: number[] = COLS.reduce<number[]>((acc, w, i) => {
  acc.push(i === 0 ? MARGEN_X : acc[i - 1] + COLS[i - 1] * POR_UNIDAD)
  return acc
}, [])
const ANCHO = COLS.map(w => w * POR_UNIDAD)

/** Dónde empieza cada fila (1..30), acumulado. */
const Y: number[] = FILAS.reduce<number[]>((acc, h, i) => {
  acc.push(i === 0 ? MARGEN_Y : acc[i - 1] + FILAS[i - 1] * 0.352778 * PT_A_MM)
  return acc
}, [])
const ALTO = FILAS.map(h => h * 0.352778 * PT_A_MM)

interface Celda { x: number; y: number; w: number; h: number }

/** Una celda o un rango, como se nombra en el Excel: celda('A', 'H', 10). */
function celda(colIni: string, colFin: string, filaIni: number, filaFin = filaIni): Celda {
  const a = colIni.charCodeAt(0) - 65, b = colFin.charCodeAt(0) - 65
  const f = filaIni - 1, g = filaFin - 1
  return {
    x: X[a], y: Y[f],
    w: X[b] + ANCHO[b] - X[a],
    h: Y[g] + ALTO[g] - Y[f],
  }
}

const fechaLarga = (s?: string | null) => {
  if (!s) return ''
  const d = new Date(String(s).length === 10 ? s + 'T12:00:00' : String(s))
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

export async function exportarTarjetaFR54(r: ReporteHSE) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'letter' })

  // ── Herramientas de dibujo ──────────────────────────────────────────
  const fondo = (c: Celda, color: RGB) => {
    doc.setFillColor(...color)
    doc.rect(c.x, c.y, c.w, c.h, 'F')
  }
  const borde = (c: Celda, grosor = 0.2) => {
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(grosor)
    doc.rect(c.x, c.y, c.w, c.h, 'S')
  }

  /**
   * Texto dentro de una celda, centrado vertical como en el Excel.
   *
   * Si no cabe, baja el tamaño hasta que quepa: el formato es de una hoja y
   * perder una línea de lo que escribió el trabajador sería peor que leerlo
   * un punto más pequeño.
   */
  const texto = (
    s: string, c: Celda,
    o: { size?: number; bold?: boolean; color?: RGB; align?: 'left' | 'center'
         valign?: 'centro' | 'arriba'; pad?: number } = {},
  ) => {
    if (!s) return
    const align = o.align ?? 'center'
    const pad = o.pad ?? 1.2
    const color = o.color ?? NEGRO
    let size = o.size ?? 10
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
    doc.setTextColor(...color)

    let lineas: string[] = []
    for (;;) {
      doc.setFontSize(size)
      lineas = doc.splitTextToSize(s, c.w - pad * 2)
      const altoTexto = lineas.length * size * 0.352778 * 1.18
      if (altoTexto <= c.h - 1 || size <= 5) break
      size -= 0.5
    }

    const interlinea = size * 0.352778 * 1.18
    const altoTexto = lineas.length * interlinea
    // En los recuadros grandes el texto arranca arriba, como en un formulario
    // escrito a mano; centrado dejaría lo escrito flotando en la mitad.
    let yy = o.valign === 'arriba'
      ? c.y + pad + size * 0.352778 * 0.82
      : c.y + (c.h - altoTexto) / 2 + size * 0.352778 * 0.82
    for (const l of lineas) {
      doc.text(l, align === 'center' ? c.x + c.w / 2 : c.x + pad, yy, { align })
      yy += interlinea
    }
  }

  /** El recuadro donde va la X. Marcado o no, el cuadro siempre se dibuja. */
  const casilla = (c: Celda, marcada: boolean) => {
    const lado = Math.min(c.w, c.h) * 0.52
    const cx = c.x + c.w / 2 - lado / 2
    const cy = c.y + c.h / 2 - lado / 2
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3)
    doc.rect(cx, cy, lado, lado, 'S')
    if (marcada) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(lado * 2.3)
      doc.setTextColor(0, 0, 0)
      doc.text('X', cx + lado / 2, cy + lado / 2 + lado * 0.33, { align: 'center' })
    }
  }

  const imagen = (dato: string, c: Celda, lado: number) => {
    try {
      doc.addImage(dato, 'JPEG', c.x + (c.w - lado) / 2, c.y + (c.h - lado) / 2, lado, lado)
    } catch { /* si una imagen falla, el formato sigue siendo legible */ }
  }

  // ── Encabezado legal (filas 1 a 3) ──────────────────────────────────
  const logo = celda('A', 'A', 1, 3)
  borde(logo)
  try {
    const alto = logo.h * 0.86, ancho = alto * (120 / 159)
    doc.addImage(FR54_IMAGENES.logo, 'JPEG',
      logo.x + (logo.w - ancho) / 2, logo.y + (logo.h - alto) / 2, ancho, alto)
  } catch { /* vacío antes que roto */ }

  const titulo = celda('B', 'H', 1)
  borde(titulo); texto('TARJETA DE REPORTE HSE', titulo, { size: 14, bold: true })

  const enc: [string, string, string, string][] = [
    ['B', 'B', 'Versión', '1'],
    ['C', 'C', 'Código', 'AVC-FR54'],
    ['D', 'D', 'Área', 'SST'],
    ['E', 'F', 'Fecha de Elaboración', '29/10/2025'],
    ['G', 'H', 'Fecha de Revisión', ''],
  ]
  for (const [a, b, etiqueta, valor] of enc) {
    const c1 = celda(a, b, 2), c2 = celda(a, b, 3)
    borde(c1); borde(c2)
    texto(etiqueta, c1, { size: 9, bold: true })
    texto(valor, c2, { size: 9 })
  }

  // ── Datos de quien reporta (filas 5 y 6) ────────────────────────────
  const franjaVerde = (c: Celda, s: string, size = 10) => {
    fondo(c, VERDE); borde(c)
    texto(s, c, { size, bold: true, color: BLANCO })
  }
  const dato = (c: Celda, s: string, size = 10) => { borde(c); texto(s, c, { size, align: 'center' }) }

  franjaVerde(celda('A', 'B', 5), 'Fecha del reporte:')
  dato(celda('C', 'E', 5), fechaLarga(r.fecha_reporte))
  franjaVerde(celda('F', 'F', 5), 'Lugar')
  dato(celda('G', 'H', 5), r.lugar ?? '')

  franjaVerde(celda('A', 'B', 6), 'Nombre y apellido de quien reporta')
  dato(celda('C', 'E', 6), r.reporta_nombre ?? '')
  franjaVerde(celda('F', 'F', 6), 'Cédula')
  dato(celda('G', 'H', 6), r.reporta_cedula ?? '')

  // ── 1. Tipo de reporte (filas 7 a 9) ────────────────────────────────
  franjaVerde(celda('A', 'H', 7),
    '1. Tipo de reporte. Indique con una X en el recuadro que desea reportar')

  const marcados = new Set((r.tipos ?? []).map(t => t.toLowerCase().trim()))
  const tipos: [string, string, number][] = [
    ['A', 'Acto Inseguro', 8], ['C', 'Condición insegura', 8],
    ['E', 'Reporte de incidente', 8], ['G', 'Evento no deseado', 8],
    ['A', 'Rehúso de actividad', 9], ['C', 'Reporte ambiental', 9],
    ['E', 'Sugerencia ambiental', 9], ['G', 'Sugerencia SST', 9],
  ]
  for (const [col, etiqueta, fila] of tipos) {
    const cEtiqueta = celda(col, col, fila)
    const cCasilla = celda(String.fromCharCode(col.charCodeAt(0) + 1), String.fromCharCode(col.charCodeAt(0) + 1), fila)
    fondo(cEtiqueta, CREMA); borde(cEtiqueta)
    texto(etiqueta, cEtiqueta, { size: 9, bold: true })
    borde(cCasilla)
    casilla(cCasilla, marcados.has(etiqueta.toLowerCase()))
  }

  // ── 2. ¿Qué sucedió? (filas 10 a 17) ────────────────────────────────
  franjaVerde(celda('A', 'H', 10), '2. ¿Qué sucedió? Indique claramente lo que desea reportar')
  const caja2 = celda('A', 'H', 11, 17)
  borde(caja2, 0.4)
  // Si le devolvieron el reporte y él aclaró, la aclaración va aquí mismo:
  // es parte de lo que sucedió, no un anexo que se pierde.
  const queSucedio = [
    r.descripcion ?? '',
    r.ampliacion ? `\nAclaración de quien reporta: ${r.ampliacion}` : '',
  ].join('').trim()
  texto(queSucedio, caja2, { size: 10, align: 'left', valign: 'arriba', pad: 2.5 })

  // ── 3. Acción inmediata (filas 18 a 21) ─────────────────────────────
  franjaVerde(celda('A', 'H', 18), '3. Acción Inmediata. (Indique con una X en el recuadro)')

  const hechas = new Set((r.acciones_inmediatas ?? []).map(a => a.toLowerCase().trim()))
  const acciones: [string, string, string, string, RGB, RGB][] = [
    ['A', 'B', 'detener',    'Se detuvo la tarea',          ROJO, BLANCO],
    ['C', 'D', 'corregir',   'Se corrigió de inmediato',    VERDE_CLARO, BLANCO],
    ['E', 'F', 'supervisor', 'Se informó al supervisor',    AZUL, BLANCO],
    ['G', 'H', 'senalizar',  'Se señalizó o aisló el área', CREMA, NEGRO],
  ]
  for (const [a, b, icono, etiqueta, color, tinta] of acciones) {
    const fila19 = celda(a, b, 19)
    borde(fila19)
    const izquierda: Celda = { ...fila19, w: fila19.w / 2 }
    const derecha: Celda = { ...fila19, x: fila19.x + fila19.w / 2, w: fila19.w / 2 }
    imagen(FR54_IMAGENES[icono], izquierda, Math.min(izquierda.w, fila19.h) * 0.78)
    casilla(derecha, hechas.has(etiqueta.toLowerCase()))

    const fila20 = celda(a, b, 20)
    fondo(fila20, color); borde(fila20)
    texto(etiqueta, fila20, { size: 9, bold: true, color: tinta })
  }

  const fila21 = celda('A', 'H', 21)
  borde(fila21)
  texto(`¿Otra acción o sugerencia?:   ${r.otra_accion ?? ''}`, fila21,
    { size: 10, align: 'left', pad: 2.5 })

  // ── 4. Sugerencia de mejora (filas 22 a 28) ─────────────────────────
  franjaVerde(celda('A', 'H', 22), '4. Sugerencia de mejora o intervención')
  const caja4 = celda('A', 'H', 23, 28)
  borde(caja4, 0.4)
  texto(r.sugerencia_mejora ?? '', caja4, { size: 10, align: 'left', valign: 'arriba', pad: 2.5 })

  // ── 5. Seguimiento, que diligencia SST (filas 29 y 30) ──────────────
  franjaVerde(celda('A', 'A', 29, 30), '5. Seguimiento')

  const etiquetaRecibe = celda('B', 'B', 29, 30)
  fondo(etiquetaRecibe, CREMA); borde(etiquetaRecibe)
  texto('Nombre y firma de quien recibe la solicitud', etiquetaRecibe, { size: 9, bold: true })

  /*
   * Quién recibió la solicitud.
   *
   * Nunca queda en blanco: el reporte entra por AgroSafe, que es la
   * plataforma del área de SST, y es el área la que lo recibe. Un formato con
   * ese recuadro vacío es un hallazgo en una auditoría de procesos, y además
   * sería falso: alguien sí lo recibió. Si después una persona concreta lo
   * firma, su nombre y su firma reemplazan al área.
   */
  const firma = celda('C', 'E', 29, 30)
  borde(firma)
  const recibe = r.recibe_nombre?.trim() || 'ÁREA DE SEGURIDAD Y SALUD EN EL TRABAJO'
  const porLaPlataforma = !r.recibe_nombre?.trim()
  if (r.recibe_firma) {
    try {
      const alto = firma.h * 0.6
      doc.addImage(r.recibe_firma, 'PNG', firma.x + 3, firma.y + 1.5, firma.w - 6, alto)
      texto(recibe, { ...firma, y: firma.y + alto, h: firma.h - alto }, { size: 8 })
    } catch { texto(recibe, firma, { size: 9 }) }
  } else if (porLaPlataforma) {
    // Sin firma de puño y letra, se dice cómo y cuándo se recibió: eso es lo
    // que hace las veces de acuse, y es comprobable en la plataforma.
    const arriba: Celda = { ...firma, h: firma.h * 0.58 }
    const abajo: Celda = { ...firma, y: firma.y + firma.h * 0.58, h: firma.h * 0.42 }
    texto(recibe, arriba, { size: 8.5, bold: true })
    texto(`Recibido en AgroSafe${r.codigo ? ` · ${r.codigo}` : ''}`
      + `${r.enviado_at ? ` · ${new Date(r.enviado_at).toLocaleDateString('es-CO')}` : ''}`,
      abajo, { size: 7 })
  } else {
    texto(recibe, firma, { size: 9 })
  }

  const etiquetaNum = celda('F', 'F', 29, 30)
  fondo(etiquetaNum, CREMA); borde(etiquetaNum)
  texto('N° de seguimiento en matriz de Mejoras', etiquetaNum, { size: 8, bold: true })

  const valorNum = celda('G', 'H', 29, 30)
  borde(valorNum)
  texto((r as any).matriz_numero ?? r.matriz_mejoras_num ?? '', valorNum, { size: 10, bold: true })

  doc.save(`AVC-FR54_${(r.codigo || 'tarjeta').replace(/\s+/g, '_')}.pdf`)
}
