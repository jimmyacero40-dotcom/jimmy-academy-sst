/**
 * Las tarjetas de inspección anuales de los recursos de emergencia, listas
 * para imprimir: cuatro por carta, con líneas de corte. Cada tarjeta lleva el
 * recurso, su número, el año, la periodicidad que le toca según la matriz y
 * el registro de los doce meses, para firmar cada inspección.
 *
 * Las medidas, los colores y los textos son los de la tarjeta que entregó
 * Jimmy (AVC, «Tarjeta de inspección — Equipos y recursos de emergencia»).
 * Todo se mide en puntos (pt), como en el PDF original de carta.
 */

import { logoAgrosafe } from '@/lib/pdf-marca'
import { MESES, filaDe, FILA_DE_TIPO, frecuenciaDeTarjeta, matrizSemilla, type FilaMatriz } from '@/lib/matriz-inspecciones'
import { TIPOS, tipoDe } from '@/lib/recursos'

export interface TarjetaInspeccion {
  /** El número del recurso: EXT-001. */
  codigo: string
  /** Lo que se lee en «Recurso:»: el tipo y dónde está. */
  recurso: string
  /** La frecuencia que marca la tarjeta. Nula = ninguna casilla (no aplica). */
  frecuencia: 'Mensual' | 'Bimestral' | 'Trimestral' | 'Semestral' | null
  /** El año impreso en «Año:». */
  anio: number
}

// Colores medidos del PDF original (render a 2×: el color que más aparece en cada zona).
const NAVY: [number, number, number] = [7, 59, 112]        // #073B70: banners, borde, registro
const AZUL_CLARO: [number, number, number] = [234, 241, 248] // #EAF1F8: cajas de datos y encabezado de tabla
const VERDE: [number, number, number] = [23, 130, 59]       // #17823B: barra de periodicidad
const VERDE_BORDE: [number, number, number] = [70, 155, 98] // #469B62: marco de periodicidad
const LINEA: [number, number, number] = [127, 151, 176]     // #7F97B0: líneas de «Recurso», «N.º», «Año»
const LINEA_TABLA: [number, number, number] = [74, 106, 140] // #4A6A8C: cuadrícula del registro
const CASILLA: [number, number, number] = [57, 98, 141]     // #39628D: casillas de periodicidad
const TEXTO: [number, number, number] = [30, 41, 59]        // texto de los valores

// Medidas de la tarjeta (pt). Una tarjeta mide 273 × 363 pt.
const CW = 273
const CH = 363
// Dónde empieza cada tarjeta en la carta: dos columnas y dos filas.
const COLUMNAS = [23.5, 315]
const FILAS = [23.5, 405]
// Dentro de la tarjeta, las cajas empiezan a 9.5 pt de cada borde.
const MARGEN = 9.5
const ANCHO_BLOQUE = 255
// Las columnas del registro, de izquierda a derecha: MES, FECHA, INSPECTOR, FIRMA.
const COLUMNAS_REGISTRO = [9.5, 73.5, 124.5, 203.5, 264.5]
const FILAS_REGISTRO_Y = 194.5
const FIN_REGISTRO_Y = 342
const PERIODICIDADES_TARJETA = ['Mensual', 'Bimestral', 'Trimestral', 'Semestral'] as const
const X_CASILLAS = [13.5, 77, 140.5, 204.5]

const MESES_MAYUSCULA = MESES.map(m => m.toLocaleUpperCase('es-CO'))

/** La tarjeta de cada recurso del inventario, con su periodicidad según la matriz del año. */
export function tarjetasDeInventario(
  recursos: { codigo: string; tipo: string; ubicacion: string | null; sitio_nombre?: string | null; estado: string }[],
  anio: number,
): TarjetaInspeccion[] {
  const filas: FilaMatriz[] = matrizSemilla(anio)
  // Mismo orden que el catálogo de tipos: primero extintores, luego botiquines…
  const orden = (tipo: string) => {
    const i = TIPOS.findIndex(t => t.id === tipo)
    return i < 0 ? 99 : i
  }
  return recursos
    .filter(r => r.estado === 'activo' || r.estado === 'mantenimiento')
    .sort((a, b) => orden(a.tipo) - orden(b.tipo) || a.codigo.localeCompare(b.codigo, 'es'))
    .map(r => {
      const n = FILA_DE_TIPO[r.tipo]
      const fila = n ? filaDe(filas, n) : undefined
      const lugar = [r.sitio_nombre, r.ubicacion].filter(Boolean).join(' · ')
      return {
        codigo: r.codigo,
        recurso: `${tipoDe(r.tipo).nombre}${lugar ? ' · ' + lugar : ''}`,
        frecuencia: fila ? frecuenciaDeTarjeta(fila.frecuencia) : null,
        anio,
      }
    })
}

/** Pone un texto y, si no cabe en el ancho, lo achica hasta que quepa. */
function texto(doc: any, s: string, x: number, y: number, o: { size: number; ancho: number; align?: 'left' | 'center' | 'right'; bold?: boolean; color?: [number, number, number] }) {
  let tam = o.size
  doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
  doc.setTextColor(...(o.color ?? TEXTO))
  doc.setFontSize(tam)
  while (tam > 5 && doc.getTextWidth(s) > o.ancho) {
    tam -= 0.25
    doc.setFontSize(tam)
  }
  doc.text(s, x, y, { align: o.align ?? 'left' })
}

function dibujarTarjeta(doc: any, x0: number, y0: number, t: TarjetaInspeccion, logo: string | null) {
  // Marco de la tarjeta.
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(1.6)
  doc.roundedRect(x0 + 0.8, y0 + 0.8, CW - 1.6, CH - 1.6, 10, 10, 'S')

  // Logo centrado, con la proporción del archivo (3 : 1 aprox.).
  if (logo) {
    const ancho = 92
    const alto = ancho * 338 / 1000
    try {
      doc.addImage(logo, logo.startsWith('data:image/png') ? 'PNG' : 'JPEG', x0 + (CW - ancho) / 2, y0 + 16, ancho, alto)
    } catch { /* sin logo la tarjeta sale igual: el texto es lo que se firma */ }
  }

  // Título, en banda azul.
  doc.setFillColor(...NAVY)
  doc.roundedRect(x0 + MARGEN, y0 + 59.5, ANCHO_BLOQUE, 27, 4, 4, 'F')
  texto(doc, 'TARJETA DE INSPECCIÓN', x0 + CW / 2, y0 + 70.5, { size: 10.5, ancho: ANCHO_BLOQUE - 16, align: 'center', bold: true, color: [255, 255, 255] })
  texto(doc, 'EQUIPOS Y RECURSOS DE EMERGENCIA', x0 + CW / 2, y0 + 80.5, { size: 7.2, ancho: ANCHO_BLOQUE - 16, align: 'center', bold: true, color: [255, 255, 255] })

  // Recurso, N.º y año, con su línea para escribir.
  doc.setFillColor(...AZUL_CLARO)
  doc.roundedRect(x0 + MARGEN, y0 + 91.5, ANCHO_BLOQUE, 38, 4, 4, 'F')
  const filasDatos: [string, string, number][] = [
    ['Recurso:', t.recurso, 103.5],
    ['N.º:', t.codigo, 115.5],
    ['Año:', String(t.anio), 127.5],
  ]
  doc.setLineWidth(0.6)
  doc.setDrawColor(...LINEA)
  for (const [etiqueta, valor, y] of filasDatos) {
    texto(doc, etiqueta, x0 + 14, y0 + y - 1.5, { size: 8, ancho: 44, bold: true, color: NAVY })
    doc.line(x0 + 58.5, y0 + y, x0 + 264, y0 + y)
    texto(doc, valor, x0 + 60, y0 + y - 1.8, { size: 8.5, ancho: 202 })
  }

  // Periodicidad: barra verde y las cuatro casillas.
  doc.setFillColor(...VERDE)
  doc.roundedRect(x0 + MARGEN, y0 + 134.5, ANCHO_BLOQUE, 11, 3, 3, 'F')
  texto(doc, 'PERIODICIDAD DE INSPECCIÓN SST', x0 + CW / 2, y0 + 142.3, { size: 7, ancho: ANCHO_BLOQUE - 16, align: 'center', bold: true, color: [255, 255, 255] })
  doc.setDrawColor(...VERDE_BORDE)
  doc.setLineWidth(0.8)
  doc.roundedRect(x0 + MARGEN, y0 + 145.5, ANCHO_BLOQUE, 20, 3, 3, 'S')
  PERIODICIDADES_TARJETA.forEach((nombre, i) => {
    const cx = x0 + X_CASILLAS[i]
    const cy = y0 + 154
    doc.setDrawColor(...CASILLA)
    doc.setLineWidth(0.7)
    doc.roundedRect(cx, cy, 8, 8, 1.2, 1.2, 'S')
    if (t.frecuencia === nombre) {
      texto(doc, 'X', cx + 4, cy + 6.2, { size: 8, ancho: 8, align: 'center', bold: true, color: NAVY })
    }
    texto(doc, nombre, cx + 11, cy + 6.3, { size: 7, ancho: 56, color: NAVY })
  })

  // Registro de los doce meses.
  doc.setFillColor(...NAVY)
  doc.roundedRect(x0 + MARGEN, y0 + 170.5, ANCHO_BLOQUE, 11, 2, 2, 'F')
  texto(doc, 'REGISTRO DE INSPECCIONES', x0 + CW / 2, y0 + 178.3, { size: 7, ancho: ANCHO_BLOQUE - 16, align: 'center', bold: true, color: [255, 255, 255] })

  doc.setFillColor(...AZUL_CLARO)
  doc.rect(x0 + MARGEN, y0 + 181.5, ANCHO_BLOQUE, 13, 'F')
  const encabezados = ['MES', 'FECHA', 'INSPECTOR', 'FIRMA']
  encabezados.forEach((h, i) => {
    const ancho = COLUMNAS_REGISTRO[i + 1] - COLUMNAS_REGISTRO[i]
    texto(doc, h, x0 + (COLUMNAS_REGISTRO[i] + COLUMNAS_REGISTRO[i + 1]) / 2, y0 + 190.3, { size: 6.5, ancho: ancho - 4, align: 'center', bold: true, color: NAVY })
  })

  const alto = (FIN_REGISTRO_Y - FILAS_REGISTRO_Y) / 12
  doc.setDrawColor(...LINEA_TABLA)
  doc.setLineWidth(0.4)
  for (let r = 0; r <= 12; r++) {
    const y = y0 + FILAS_REGISTRO_Y + r * alto
    doc.line(x0 + MARGEN, y, x0 + MARGEN + ANCHO_BLOQUE, y)
  }
  for (const x of COLUMNAS_REGISTRO.slice(1, -1)) {
    doc.line(x0 + x, y0 + 181.5 + 13, x0 + x, y0 + FIN_REGISTRO_Y)
  }
  for (let r = 0; r < 12; r++) {
    const yc = y0 + FILAS_REGISTRO_Y + r * alto + alto / 2 + 2.2
    texto(doc, MESES_MAYUSCULA[r], x0 + (COLUMNAS_REGISTRO[0] + COLUMNAS_REGISTRO[1]) / 2, yc, { size: 6.5, ancho: 58, align: 'center', bold: true, color: NAVY })
  }
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(0.8)
  doc.rect(x0 + MARGEN, y0 + 181.5, ANCHO_BLOQUE, FIN_REGISTRO_Y - 181.5, 'S')

  // Pie de la tarjeta.
  texto(doc, 'Una firma por cada inspección realizada.', x0 + CW / 2, y0 + 350.5, { size: 5.8, ancho: ANCHO_BLOQUE, align: 'center', color: TEXTO })
  texto(doc, 'SEGURIDAD Y SALUD EN EL TRABAJO', x0 + CW / 2, y0 + 357.8, { size: 6.2, ancho: ANCHO_BLOQUE, align: 'center', bold: true, color: NAVY })
}

/** Las líneas de corte entre tarjetas, que se imprimen de punteado. */
function lineasDeCorte(doc: any) {
  doc.setDrawColor(150, 160, 170)
  doc.setLineWidth(0.5)
  doc.setLineDashPattern([3, 2], 0)
  doc.line(306, 6, 306, 786)
  doc.line(6, 396, 606, 396)
  doc.setLineDashPattern([], 0)
}

/**
 * Baja el PDF de las tarjetas: una hoja carta con hasta cuatro tarjetas por
 * hoja. Si hay más de cuatro, siguen en hojas nuevas, con sus cortes.
 */
export async function exportarTarjetasPDF(tarjetas: TarjetaInspeccion[], anio: number, opciones?: { logo?: string | null }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' })
  const logo = opciones?.logo !== undefined ? opciones.logo : await logoAgrosafe()

  tarjetas.forEach((t, i) => {
    if (i > 0 && i % 4 === 0) doc.addPage()
    const pos = i % 4
    dibujarTarjeta(doc, COLUMNAS[pos % 2], FILAS[Math.floor(pos / 2)], t, logo)
  })
  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p)
    lineasDeCorte(doc)
  }
  doc.save(`Tarjetas_inspeccion_EMERGENCIA_${anio}.pdf`)
}
