/**
 * La hoja «PROGRAMA FORMACIÓN» del plan de formación, reproducida tal cual.
 *
 * Los estilos, anchos, alturas, combinaciones y textos de encabezado vienen de
 * la hoja original (lib/plan-matriz-formato.json), leída con exceljs: mismas
 * columnas en la misma letra, mismos colores, filas 1 a 11 y columna A
 * congeladas, para que el archivo siga en el libro de siempre.
 *
 * Lo que la plataforma sabe se escribe en su columna: la actividad, la
 * frecuencia, los recursos, el responsable con su X en la fuente de recursos,
 * las marcas P (propuesta) y E (ejecutada) de cada mes, y los convocados,
 * asistentes y cobertura. La COHESIÓN es una columna nueva al final, porque la
 * hoja original no la tiene.
 *
 * Los totales y la cobertura son fórmulas, como en la hoja original, para que
 * se recalculen si alguien cambia un valor.
 */

import formato from './plan-matriz-formato.json'
import { POBLACION_TODOS, RESPONSABLE_TEXTO, fuenteDe, type BloqueMatriz } from './plan-matriz'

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

/** Última columna: BL (64), la de COHESIÓN. */
const ULTIMA_COL = 64
const COL_COHESION = 64
const COL_MES_P = (m: number) => 6 + 2 * (m - 1)    // F, H, J…
const COL_MES_E = (m: number) => 7 + 2 * (m - 1)    // G, I, K…
const COL_MES_C = (m: number) => 40 + 2 * (m - 1)   // AN, AP, AR…
const COL_MES_A = (m: number) => 41 + 2 * (m - 1)   // AO, AQ, AS…
const MESES_MAYUS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const FILA_INICIO = 12
const COL_FUENTE = { PROPIOS: 31, ARL: 32, EPS: 33, OTROS: 34 } as const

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

/** Número de columna de unas letras de Excel ('AI' → 35). */
function numeroColumna(letras: string): number {
  let n = 0
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/** Combinaciones de la cabecera que caen dentro de la hoja reproducida, más la de COHESIÓN. */
function combinacionesCabecera(): string[] {
  const lista = F.merges.filter(m => {
    const x = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m)
    return !!x && numeroColumna(x[3]) <= ULTIMA_COL
  })
  lista.push('BL9:BL11')
  return lista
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

  for (let c = 1; c <= ULTIMA_COL; c++) {
    const ancho = F.anchos[String(c)]
    if (ancho) ws.getColumn(c).width = ancho
  }
  for (let r = 1; r <= 11; r++) {
    const alto = F.altos[String(r)]
    if (alto) ws.getRow(r).height = alto
  }

  // ── Cabecera (filas 1 a 11) ─────────────────────────────────────────────
  for (let r = 1; r <= 11; r++) {
    for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(r, c), estiloDe(r, c))
  }
  // COHESIÓN copia el estilo de COBERTURA (col 39), que es la columna de porcentaje más parecida.
  for (let r = 1; r <= 11; r++) aplicarEstilo(ws.getCell(r, COL_COHESION), estiloDe(r, 39))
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
  escribir('AJ9', T.AJ9); escribir('AK9', T.AK9); escribir('AL9', T.AL9); escribir('AM9', T.AM9)
  escribir('AN9', T.AN9)
  escribir('BL9', 'COHESIÓN')
  for (let m = 1; m <= 12; m++) {
    escribir(ws.getCell(10, COL_MES_P(m)).address, MESES_MAYUS[m - 1])
    escribir(ws.getCell(11, COL_MES_P(m)).address, 'P')
    escribir(ws.getCell(11, COL_MES_E(m)).address, 'E')
    escribir(ws.getCell(10, COL_MES_C(m)).address, MESES_MAYUS[m - 1])
    escribir(ws.getCell(11, COL_MES_C(m)).address, 'C')
    escribir(ws.getCell(11, COL_MES_A(m)).address, 'A')
  }

  // ── Cuerpo: un bloque por población, con su fila TOTAL ──────────────────
  let fila = FILA_INICIO
  for (const bloque of bloques) {
    if (!bloque.filas.length) continue
    const inicio = fila
    const grupo = bloque.poblacion === POBLACION_TODOS ? 'General' : 'Selección'

    for (const f of bloque.filas) {
      ws.getRow(fila).height = F.altos['14'] ?? 19.95
      for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(fila, c), estiloDe(14, c))

      ws.getCell(fila, 2).value = f.actividad
      ws.mergeCells(fila, 2, fila, 3)
      ws.getCell(fila, 2).alignment = { ...ws.getCell(fila, 2).alignment, wrapText: true }
      ws.getCell(fila, 4).value = f.frecuencia
      ws.getCell(fila, 5).value = f.recursos || null
      ws.getCell(fila, 30).value = f.responsable ? RESPONSABLE_TEXTO[f.responsable] ?? null : null
      const fuente = fuenteDe(f.responsable)
      if (fuente) ws.getCell(fila, COL_FUENTE[fuente]).value = 'x'

      for (let m = 1; m <= 12; m++) {
        const celda = f.meses[m]
        if (celda.P) ws.getCell(fila, COL_MES_P(m)).value = celda.P
        if (celda.E) ws.getCell(fila, COL_MES_E(m)).value = celda.E
        if (celda.C) ws.getCell(fila, COL_MES_C(m)).value = celda.C
        if (celda.A) ws.getCell(fila, COL_MES_A(m)).value = celda.A
      }
      ws.getCell(fila, 35).value = f.observaciones || null
      ws.getCell(fila, 36).value = grupo
      // Convocados, asistentes y cobertura: las mismas fórmulas de la hoja original.
      ws.getCell(fila, 37).value = { formula: `IF(COUNT(AN${fila}:BK${fila})=0,"",SUMIF($AN$11:$BK$11,"C",AN${fila}:BK${fila}))`, result: f.C || '' }
      ws.getCell(fila, 38).value = { formula: `IF(COUNT(AN${fila}:BK${fila})=0,"",SUMIF($AN$11:$BK$11,"A",AN${fila}:BK${fila}))`, result: f.A || '' }
      const cobertura = f.C ? f.A / f.C : ''
      ws.getCell(fila, 39).value = { formula: `IF(AK${fila}="","",IFERROR(AL${fila}/AK${fila},""))`, result: cobertura }
      ws.getCell(fila, COL_COHESION).value = f.evaluados ? f.aprobados / f.evaluados : null
      ws.getCell(fila, COL_COHESION).numFmt = '0%'
      fila++
    }
    const fin = fila - 1

    // Columna POBLACIÓN OBJETIVO: una celda vertical para todo el bloque.
    ws.getCell(inicio, 1).value = bloque.poblacion
    if (fin > inicio) ws.mergeCells(inicio, 1, fin, 1)

    // Fila TOTAL del bloque.
    const total = fila
    ws.getRow(total).height = F.altos['40'] ?? 19.95
    for (let c = 1; c <= ULTIMA_COL; c++) aplicarEstilo(ws.getCell(total, c), estiloDe(40, c))
    ws.getCell(total, 1).value = 'TOTAL'
    ws.mergeCells(total, 1, total, 5)
    ws.mergeCells(total, 30, total, 35)
    const letra = (col: number) => ws.getCell(total, col).address.replace(/\d+/, '')
    for (let m = 1; m <= 12; m++) {
      for (const [col, clave] of [[COL_MES_P(m), 'P'], [COL_MES_E(m), 'E']] as const) {
        const suma = bloque.filas.reduce((s, f) => s + f.meses[m][clave], 0)
        ws.getCell(total, col).value = { formula: `SUM(${letra(col)}${inicio}:${letra(col)}${fin})`, result: suma }
      }
      for (const [col, clave] of [[COL_MES_C(m), 'C'], [COL_MES_A(m), 'A']] as const) {
        const suma = bloque.totales[m][clave]
        ws.getCell(total, col).value = { formula: `SUM(${letra(col)}${inicio}:${letra(col)}${fin})`, result: suma || '' }
      }
    }
    ws.getCell(total, 37).value = { formula: `SUM(AK${inicio}:AK${fin})`, result: bloque.C }
    ws.getCell(total, 38).value = { formula: `SUM(AL${inicio}:AL${fin})`, result: bloque.A }
    ws.getCell(total, 39).value = { formula: `IF(AK${total}=0,"",AL${total}/AK${total})`, result: bloque.C ? bloque.A / bloque.C : '' }
    ws.getCell(total, COL_COHESION).value = bloque.evaluados ? bloque.aprobados / bloque.evaluados : null
    ws.getCell(total, COL_COHESION).numFmt = '0%'
    fila = total + 1
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}
