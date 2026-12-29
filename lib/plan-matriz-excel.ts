/**
 * La hoja «PROGRAMA FORMACIÓN» del plan de formación, reproducida tal cual.
 *
 * Los estilos, los anchos de columna, las alturas de fila, las combinaciones
 * y los textos de encabezado vienen de la hoja original (lib/plan-matriz-formato.json),
 * leída con exceljs: mismas columnas en la misma letra, mismos colores y la
 * fila 11 congelada, para que el archivo pueda abrirse y seguirse en el libro
 * de siempre.
 *
 * Lo que la plataforma sabe se escribe en su columna: la actividad, la
 * frecuencia, la población, las marcas P/E de cada mes y las observaciones.
 * Lo que no sabe (recursos, responsables, fuente de recursos, y las columnas de
 * convocados y asistentes) se deja vacío a propósito: no se inventa.
 * Los TOTAL son fórmulas SUM, para que se recalculen si alguien cambia una marca.
 */

import formato from './plan-matriz-formato.json'
import type { BloqueMatriz } from './plan-matriz'

type Color = { rgb: string } | { theme: number; tint: number }
interface Estilo {
  fill: Color | null
  font: { name?: string; size?: number; bold: boolean; italic: boolean; color: Color | null }
  al: { h: string | null; v: string | null; wrap: boolean; rot: number | null }
  bd: Partial<Record<'top' | 'bottom' | 'left' | 'right', { style: string; color: Color | null }>>
  fmt: string | null
}

const F = formato as unknown as {
  textos: Record<string, string>
  merges: string[]
  anchos: Record<string, number>
  altos: Record<string, number | null>
  celdas: Record<string, Estilo>
  freeze: { x: number; y: number } | null
  zoom: number | null
  fechaElaboracion: string
}

/** Última columna de la hoja que se reproduce: AI (35). Lo de más a la derecha es de otra hoja de cálculo. */
const ULTIMA_COL = 35
const COL_MES_P = (m: number) => 6 + 2 * (m - 1)   // F, H, J…
const COL_MES_E = (m: number) => 7 + 2 * (m - 1)   // G, I, K…
const MESES_MAYUS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const FILA_INICIO = 12

function colorExcel(c: Color): Record<string, unknown> {
  return 'rgb' in c ? { argb: c.rgb } : { theme: c.theme, tint: c.tint }
}

function aplicarEstilo(celda: any, s: Estilo | undefined) {
  if (!s) return
  if (s.fill) celda.fill = { type: 'pattern', pattern: 'solid', fgColor: colorExcel(s.fill) }
  celda.font = {
    name: s.font.name, size: s.font.size, bold: s.font.bold, italic: s.font.italic,
    color: s.font.color ? colorExcel(s.font.color) : undefined,
  }
  celda.alignment = {
    horizontal: s.al.h ?? undefined,
    vertical: s.al.v ?? undefined,
    wrapText: s.al.wrap,
  }
  const bd: Record<string, unknown> = {}
  for (const lado of ['top', 'bottom', 'left', 'right'] as const) {
    const b = s.bd[lado]
    if (b) bd[lado] = { style: b.style, ...(b.color ? { color: colorExcel(b.color) } : {}) }
  }
  celda.border = bd
  if (s.fmt) celda.numFmt = s.fmt
}

function estiloDe(fila: number, col: number): Estilo | undefined {
  return F.celdas[`${fila},${col}`]
}

/** Columna de una letra de Excel ('AI' → 35). */
function numeroColumna(letras: string): number {
  let n = 0
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/** Combinaciones de la cabecera que caen dentro de la hoja reproducida. */
function combinacionesCabecera(): string[] {
  return F.merges.filter(m => {
    const x = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m)
    return !!x && numeroColumna(x[3]) <= ULTIMA_COL
  })
}

export interface DatosExportar {
  anio: number
  bloques: BloqueMatriz[]
}

/** La hoja del plan, lista para bajar. Devuelve el archivo .xlsx como buffer. */
export async function exportarPlanMatriz({ anio, bloques }: DatosExportar): Promise<Buffer> {
  const ExcelJS: any = (await import('exceljs')).default ?? (await import('exceljs'))
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AgroSafe SST'
  const ws = wb.addWorksheet('PROGRAMA FORMACIÓN', {
    views: [{
      state: 'frozen', xSplit: F.freeze?.x ?? 1, ySplit: F.freeze?.y ?? 11,
      topLeftCell: 'B12', zoomScale: F.zoom ?? 70, zoomScaleNormal: F.zoom ?? 70,
    }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  // Anchos y alturas, tal cual la hoja original.
  for (let c = 1; c <= ULTIMA_COL; c++) {
    const ancho = F.anchos[String(c)]
    if (ancho) ws.getColumn(c).width = ancho
  }
  for (let r = 1; r <= 11; r++) {
    const alto = F.altos[String(r)]
    if (alto) ws.getRow(r).height = alto
  }

  // Cabecera: estilos de las filas 1 a 11, luego las combinaciones y los textos.
  for (let r = 1; r <= 11; r++) {
    for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(r, c), estiloDe(r, c))
  }
  for (const m of combinacionesCabecera()) ws.mergeCells(m)

  const T = F.textos
  const escribir = (dir: string, valor: unknown) => { ws.getCell(dir).value = valor }
  escribir('B1', T.B1)
  escribir('B2', T.B2); escribir('C2', T.C2); escribir('E2', T.E2); escribir('F2', T.F2); escribir('P2', T.P2)
  escribir('B3', T.B3); escribir('C3', T.C3); escribir('E3', T.E3)
  const [a, me, d] = F.fechaElaboracion.split('-').map(Number)
  escribir('F3', new Date(Date.UTC(a, me - 1, d)))
  escribir('A5', T.A5); escribir('E5', T.E5); escribir('U5', T.U5); escribir('AE5', T.AE5)
  escribir('A6', T.A6); escribir('E6', T.E6); escribir('U6', T.U6); escribir('AE6', T.AE6)
  escribir('A9', T.A9); escribir('B9', T.B9); escribir('D9', T.D9); escribir('E9', T.E9)
  escribir('F9', `CRONOGRAMA AÑO ${anio}`)
  escribir('AD9', T.AD9); escribir('AE9', T.AE9); escribir('AI9', T.AI9)
  escribir('AE10', T.AE11); escribir('AF10', T.AF11); escribir('AG10', T.AG11); escribir('AH10', T.AH11)
  for (let m = 1; m <= 12; m++) {
    escribir(`${ws.getCell(10, COL_MES_P(m)).address}`, MESES_MAYUS[m - 1])
    escribir(`${ws.getCell(11, COL_MES_P(m)).address}`, 'P')
    escribir(`${ws.getCell(11, COL_MES_E(m)).address}`, 'E')
  }

  // Cuerpo: un bloque por población, con su fila de TOTAL.
  let fila = FILA_INICIO
  for (const bloque of bloques) {
    if (!bloque.filas.length) continue
    const inicio = fila
    for (const f of bloque.filas) {
      ws.getRow(fila).height = F.altos['14'] ?? 19.95
      for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(fila, c), estiloDe(14, c))

      ws.getCell(fila, 2).value = f.actividad
      ws.mergeCells(fila, 2, fila, 3)
      ws.getCell(fila, 4).value = f.frecuencia
      ws.getCell(fila, 2).alignment = { ...ws.getCell(fila, 2).alignment, wrapText: true }

      for (let m = 1; m <= 12; m++) {
        const celda = f.meses[m]
        if (celda.P) ws.getCell(fila, COL_MES_P(m)).value = celda.P
        if (celda.E) ws.getCell(fila, COL_MES_E(m)).value = celda.E
      }
      ws.getCell(fila, 35).value = f.observaciones || null
      fila++
    }
    const fin = fila - 1

    // Columna POBLACIÓN OBJETIVO: una sola celda vertical para todo el bloque.
    ws.getCell(inicio, 1).value = bloque.poblacion
    if (fin > inicio) ws.mergeCells(inicio, 1, fin, 1)

    // Fila TOTAL del bloque.
    const total = fila
    ws.getRow(total).height = F.altos['40'] ?? 19.95
    for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(total, c), estiloDe(40, c))
    ws.getCell(total, 1).value = 'TOTAL'
    ws.mergeCells(total, 1, total, 5)
    ws.mergeCells(total, 30, total, 35)
    for (let m = 1; m <= 12; m++) {
      for (const [col, clave] of [[COL_MES_P(m), 'P'], [COL_MES_E(m), 'E']] as const) {
        const letra = ws.getCell(total, col).address.replace(/\d+/, '')
        const suma = bloque.filas.reduce((s, f) => s + f.meses[m][clave], 0)
        ws.getCell(total, col).value = { formula: `SUM(${letra}${inicio}:${letra}${fin})`, result: suma }
      }
    }
    fila = total + 1
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}
