/**
 * El kardex de entregas: cada vez que se le dio un elemento a alguien, con su
 * talla, su cantidad, quién lo recibió y quién lo entregó.
 *
 * Por ahora solo salidas, lo que se da. Las entradas —lo que compra la empresa—
 * se agregarán después, en otra columna o en otra hoja.
 *
 * Dos hojas: el detalle, una fila por salida, y el resumen por elemento y talla
 * del periodo, para ver cuánto se ha dado de cada cosa sin sumar a mano.
 */

export interface FilaKardex {
  user_id: string
  fecha: string
  elemento: string
  categoria: string
  talla: string
  referencia: string
  unidad: string
  cantidad: number
  trabajador: string
  cedula: string
  cargo: string
  area: string
  entregado_por: string
  confirmado_at: string | null
  remision: string
}

/** Un instante ISO en hora de Colombia, sin pasar por UTC, que corre el día. */
function enBogota(iso: string): Date {
  return new Date(new Date(iso).getTime() - 5 * 60 * 60 * 1000)
}

/** 'dd/mm/aaaa', como se escribe en Colombia. */
function fechaCO(iso: string): string {
  const [y, m, d] = enBogota(iso).toISOString().slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function horaCO(iso: string): string {
  return enBogota(iso).toISOString().slice(11, 16)
}

const VERDE = 'FF243C2C'
const GRIS = 'FFD0D5DA'

export async function exportarKardex(
  filas: FilaKardex[],
  periodo: { desde: string; hasta: string },
  empresa: string,
): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'))
  const wb = new ExcelJS.Workbook()
  wb.creator = empresa
  wb.created = new Date()

  const rotulo = `${empresa} · Periodo del ${fechaCO(`${periodo.desde}T12:00:00-05:00`)} al ${fechaCO(`${periodo.hasta}T12:00:00-05:00`)} · Solo salidas (lo que se entregó)`

  const bordes = {
    top: { style: 'thin' as const, color: { argb: GRIS } },
    left: { style: 'thin' as const, color: { argb: GRIS } },
    bottom: { style: 'thin' as const, color: { argb: GRIS } },
    right: { style: 'thin' as const, color: { argb: GRIS } },
  }

  // ── Hoja 1: el detalle ──
  const COLS: [string, number][] = [
    ['Fecha', 12], ['Hora', 8], ['Elemento', 36], ['Categoría', 18], ['Talla', 9],
    ['Marca / lote', 22], ['Unidad', 9], ['Salida', 10], ['Trabajador', 34], ['Cédula', 14],
    ['Cargo', 24], ['Área', 16], ['Entregó', 26], ['Confirmó', 13], ['Remisión', 12],
  ]
  const NC = COLS.length
  const ws = wb.addWorksheet('Kardex', { views: [{ state: 'frozen', ySplit: 4 }] })
  COLS.forEach(([, ancho], i) => { ws.getColumn(i + 1).width = ancho })

  ws.mergeCells(1, 1, 1, NC)
  ws.getCell(1, 1).value = 'KARDEX DE ELEMENTOS ENTREGADOS'
  ws.getCell(1, 1).font = { bold: true, size: 13, color: { argb: VERDE } }

  ws.mergeCells(2, 1, 2, NC)
  ws.getCell(2, 1).value = rotulo
  ws.getCell(2, 1).font = { size: 10, color: { argb: 'FF5B6470' } }

  const cab = ws.getRow(4)
  cab.height = 30
  COLS.forEach(([titulo], i) => {
    const c = cab.getCell(i + 1)
    c.value = titulo
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    c.border = bordes
  })

  // Ordenado por elemento y, dentro de cada uno, por fecha: así se lee un kardex.
  const ordenadas = [...filas].sort((a, b) =>
    a.elemento.localeCompare(b.elemento, 'es')
    || a.talla.localeCompare(b.talla, 'es', { numeric: true })
    || a.fecha.localeCompare(b.fecha))

  ordenadas.forEach((f, i) => {
    const fila = ws.getRow(5 + i)
    const valores: (string | number)[] = [
      fechaCO(f.fecha), horaCO(f.fecha), f.elemento, f.categoria, f.talla,
      f.referencia, f.unidad, f.cantidad, f.trabajador, f.cedula,
      f.cargo, f.area, f.entregado_por,
      f.confirmado_at ? fechaCO(f.confirmado_at) : 'Pendiente',
      f.remision,
    ]
    valores.forEach((v, j) => {
      const c = fila.getCell(j + 1)
      c.value = v
      c.border = bordes
      c.alignment = { vertical: 'middle', wrapText: j === 2 || j === 8 || j === 12 }
    })
    fila.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' }
    fila.getCell(8).font = { bold: true }
    if (!f.confirmado_at) fila.getCell(14).font = { color: { argb: 'FFB45309' }, bold: true }
  })

  if (ordenadas.length) {
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: NC } }
  } else {
    ws.getCell(5, 1).value = 'Sin entregas en este periodo.'
    ws.getCell(5, 1).font = { italic: true, color: { argb: 'FF5B6470' } }
  }

  // ── Hoja 2: el resumen por elemento y talla ──
  const grupos = new Map<string, { elemento: string; categoria: string; talla: string; unidad: string; cantidad: number; personas: Set<string>; remisiones: Set<string> }>()
  for (const f of filas) {
    const k = `${f.elemento}\u0001${f.talla}`
    let g = grupos.get(k)
    if (!g) {
      g = { elemento: f.elemento, categoria: f.categoria, talla: f.talla, unidad: f.unidad, cantidad: 0, personas: new Set(), remisiones: new Set() }
      grupos.set(k, g)
    }
    g.cantidad += f.cantidad
    g.personas.add(f.user_id)
    g.remisiones.add(f.remision)
  }
  const resumen = [...grupos.values()].sort((a, b) =>
    a.elemento.localeCompare(b.elemento, 'es') || a.talla.localeCompare(b.talla, 'es', { numeric: true }))

  const rs = wb.addWorksheet('Resumen por elemento', { views: [{ state: 'frozen', ySplit: 3 }] })
  const COLS_R: [string, number][] = [
    ['Elemento', 40], ['Categoría', 20], ['Talla', 10], ['Unidad', 10],
    ['Salidas', 12], ['Personas', 12], ['Remisiones', 13],
  ]
  COLS_R.forEach(([, ancho], i) => { rs.getColumn(i + 1).width = ancho })
  rs.mergeCells(1, 1, 1, COLS_R.length)
  rs.getCell(1, 1).value = 'RESUMEN DE SALIDAS POR ELEMENTO Y TALLA'
  rs.getCell(1, 1).font = { bold: true, size: 13, color: { argb: VERDE } }
  rs.mergeCells(2, 1, 2, COLS_R.length)
  rs.getCell(2, 1).value = rotulo
  rs.getCell(2, 1).font = { size: 10, color: { argb: 'FF5B6470' } }

  const cabR = rs.getRow(3)
  cabR.height = 28
  COLS_R.forEach(([titulo], i) => {
    const c = cabR.getCell(i + 1)
    c.value = titulo
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    c.border = bordes
  })

  resumen.forEach((g, i) => {
    const fila = rs.getRow(4 + i)
    const valores: (string | number)[] = [
      g.elemento, g.categoria, g.talla, g.unidad, g.cantidad, g.personas.size, g.remisiones.size,
    ]
    valores.forEach((v, j) => {
      const c = fila.getCell(j + 1)
      c.value = v
      c.border = bordes
      if (j >= 4) c.alignment = { horizontal: 'right' }
    })
    fila.getCell(5).font = { bold: true }
  })

  if (!resumen.length) {
    rs.getCell(4, 1).value = 'Sin entregas en este periodo.'
    rs.getCell(4, 1).font = { italic: true, color: { argb: 'FF5B6470' } }
  }

  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}
