// Informe de formación por rango de fechas: las capacitaciones impartidas en el
// rango, con sus indicadores, y un resumen por mes.
//
// «Impartida» = el ítem tiene fecha programada dentro del rango y no está
// cancelado ni postergado. Un ítem sin fecha no se puede ubicar en un rango y
// no entra; por eso la matriz (que sí muestra meses sin fecha) y el informe
// pueden dar números distintos.

import { RESPONSABLE_TEXTO, porcentaje, poblacionDe, FRECUENCIA_TEXTO, type ConteoItem, type ItemMatriz } from './plan-matriz'
import { MESES } from './plan-fechas'

export interface Resumen {
  formaciones: number
  programados: number
  asistieron: number
  cobertura: number | null
  evaluados: number
  aprobados: number
  cohesion: number | null
}

export interface FormacionImpartida {
  id: string
  fecha: string
  mes: number
  actividad: string
  poblacion: string
  frecuencia: string
  responsable: string
  programados: number
  asistieron: number
  cobertura: number | null
  evaluados: number
  aprobados: number
  cohesion: number | null
}

export interface InformeRango {
  desde: string
  hasta: string
  formaciones: FormacionImpartida[]
  porMes: (Resumen & { mes: number; nombre: string })[]
  total: Resumen
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/

export function resumenDe(lista: { programados: number; asistieron: number; evaluados: number; aprobados: number }[]): Resumen {
  const suma = (k: 'programados' | 'asistieron' | 'evaluados' | 'aprobados') => lista.reduce((s, x) => s + x[k], 0)
  const programados = suma('programados')
  const asistieron = suma('asistieron')
  const evaluados = suma('evaluados')
  const aprobados = suma('aprobados')
  return {
    formaciones: lista.length,
    programados,
    asistieron,
    cobertura: porcentaje(asistieron, programados),
    evaluados,
    aprobados,
    cohesion: porcentaje(aprobados, evaluados),
  }
}

export function informeDeRango(
  items: ItemMatriz[],
  conteos: Record<string, ConteoItem>,
  desde: string,
  hasta: string,
): InformeRango {
  if (!FECHA.test(desde) || !FECHA.test(hasta)) throw new Error('Las fechas deben venir como AAAA-MM-DD')
  if (desde > hasta) throw new Error('La fecha inicial es posterior a la final')

  const formaciones: FormacionImpartida[] = []
  for (const item of items) {
    if (!item.scheduled_date || item.estado === 'cancelada' || item.estado === 'postergada') continue
    const fecha = item.scheduled_date.slice(0, 10)
    if (fecha < desde || fecha > hasta) continue
    const c = conteos[item.id] ?? { asignados: 0, asistieron: 0, evaluados: 0, aprobados: 0 }
    formaciones.push({
      id: item.id,
      fecha,
      mes: Number(fecha.slice(5, 7)),
      actividad: item.trainings.title,
      poblacion: poblacionDe(item.plan_item_targets),
      frecuencia: FRECUENCIA_TEXTO[item.periodicity] ?? '',
      responsable: item.responsable ? RESPONSABLE_TEXTO[item.responsable] ?? '' : '',
      programados: c.asignados,
      asistieron: c.asistieron,
      cobertura: porcentaje(c.asistieron, c.asignados),
      evaluados: c.evaluados ?? 0,
      aprobados: c.aprobados ?? 0,
      cohesion: porcentaje(c.aprobados ?? 0, c.evaluados ?? 0),
    })
  }
  formaciones.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.actividad.localeCompare(b.actividad, 'es'))

  const porMes: InformeRango['porMes'] = []
  const meses = [...new Set(formaciones.map(f => f.mes))].sort((a, b) => a - b)
  for (const mes of meses) {
    const delMes = formaciones.filter(f => f.mes === mes)
    porMes.push({ mes, nombre: MESES[mes - 1], ...resumenDe(delMes) })
  }

  return { desde, hasta, formaciones, porMes, total: resumenDe(formaciones) }
}

/** Porcentaje para mostrar: 0,93 → «93%». Vacío si no hay base. */
export function textoPorcentaje(v: number | null): string {
  return v === null ? '—' : `${Math.round(v * 100)}%`
}

/** El informe en Excel: resumen por mes y detalle de cada formación. */
export async function exportarInforme(informe: InformeRango, nombrePlan: string): Promise<Buffer> {
  const ExcelJS: any = (await import('exceljs')).default ?? (await import('exceljs'))
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AgroSafe SST'
  const ws = wb.addWorksheet('INFORME', { views: [{ state: 'frozen', ySplit: 0 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })

  const VERDE = 'FF1B3D2A'
  const titulo = (celda: any, texto: string) => {
    celda.value = texto
    celda.font = { name: 'Arial', size: 12, bold: true, color: { argb: VERDE } }
  }
  const encabezado = (fila: number, textos: string[]) => {
    textos.forEach((t, i) => {
      const c = ws.getCell(fila, i + 1)
      c.value = t
      c.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }
    })
    ws.getRow(fila).height = 30
  }
  const celda = (fila: number, col: number, valor: unknown, formato?: string) => {
    const c = ws.getCell(fila, col)
    c.value = valor
    c.font = { name: 'Arial', size: 9 }
    c.alignment = { vertical: 'middle', horizontal: col <= 2 ? 'left' : 'center', wrapText: true }
    c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }
    if (formato) c.numFmt = formato
  }
  const pct = '0%'

  titulo(ws.getCell('A1'), `INFORME DE FORMACIÓN SST · ${nombrePlan}`)
  ws.getCell('A2').value = `Periodo: del ${informe.desde} al ${informe.hasta}`
  ws.getCell('A2').font = { name: 'Arial', size: 9 }

  // Resumen total.
  let fila = 4
  titulo(ws.getCell(fila, 1), 'Resumen del periodo')
  fila++
  encabezado(fila, ['Formaciones impartidas', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión'])
  fila++
  const t = informe.total
  ;[t.formaciones, t.programados, t.asistieron, t.cobertura, t.evaluados, t.aprobados, t.cohesion].forEach((v, i) =>
    celda(fila, i + 1, v === null ? '' : v, i === 3 || i === 6 ? pct : undefined))
  fila += 2

  // Resumen por mes.
  titulo(ws.getCell(fila, 1), 'Por mes')
  fila++
  encabezado(fila, ['Mes', 'Formaciones', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión'])
  fila++
  for (const m of informe.porMes) {
    ;[m.nombre, m.formaciones, m.programados, m.asistieron, m.cobertura, m.evaluados, m.aprobados, m.cohesion].forEach((v, i) =>
      celda(fila, i + 1, v === null ? '' : v, i === 4 || i === 7 ? pct : undefined))
    fila++
  }
  if (!informe.porMes.length) {
    ws.getCell(fila, 1).value = 'No hay formaciones impartidas en este periodo.'
    ws.getCell(fila, 1).font = { name: 'Arial', size: 9, italic: true }
    fila++
  }
  fila++

  // Detalle.
  titulo(ws.getCell(fila, 1), 'Detalle de cada formación')
  fila++
  encabezado(fila, ['Fecha', 'Formación', 'Población', 'Frecuencia', 'Responsable', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión'])
  fila++
  for (const f of informe.formaciones) {
    ;[f.fecha, f.actividad, f.poblacion, f.frecuencia, f.responsable, f.programados, f.asistieron, f.cobertura, f.evaluados, f.aprobados, f.cohesion].forEach((v, i) =>
      celda(fila, i + 1, v === null ? '' : v, i === 7 || i === 10 ? pct : undefined))
    fila++
  }

  const anchos = [12, 44, 26, 14, 16, 12, 12, 12, 12, 12, 12]
  anchos.forEach((w, i) => { ws.getColumn(i + 1).width = w })
  return Buffer.from(await wb.xlsx.writeBuffer())
}
