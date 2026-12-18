/**
 * La matriz de exámenes médicos en Excel: lo que se baja y lo que se sube.
 *
 * Es la hoja ACTIVOS del libro de la empresa: mismas columnas en la misma letra,
 * mismos anchos y colores. Estado en días y Alerta van como fórmulas, igual que
 * en el libro, para que al pegar sigan calculándose solas. Próximo examen va
 * como valor: puede ser un año después o una fecha que escribió el médico, y
 * una fórmula la pisaría.
 *
 * Al subir, la fila es la verdad: lo que queda en blanco en el Excel queda en
 * blanco en el sistema. Las filas vacías se ignoran sin dejar nada.
 */

import { TIPOS_EXAMEN, alertaExamen, proximoExamen, hoyBogota } from '@/lib/salud'

export interface FilaExportar {
  nombre: string
  cedula: string
  cargo: string | null
  fecha_realizado: string
  tipo: string
  nombre_examen: string
  vence: string | null
  /** Si otro examen del mismo tipo lo reemplazó, la fecha de ese examen nuevo. */
  reemplazado_el?: string | null
  recomendaciones: string | null
  accion: string | null
  seguimiento: string | null
}

export interface FilaImportada {
  fila: number
  /** La hoja de donde viene: ACTIVOS (examen vigente) o HISTORIAL GENERAL (examen archivado). */
  hoja: string
  cedula: string
  fecha: string
  tipo: string
  nombreExamen: string
  cargo: string | null
  vence: string | null
  recomendaciones: string | null
  accion: string | null
  seguimiento: string | null
}

export interface ErrorImportacion { fila: number; motivo: string }

const ANCHOS = [4.11, 17.78, 27.55, 21.22, 19.11, 22.44, 22.66, 14.44, 28.78, 43, 20.22, 21.78]
const VERDE = 'FF1B3D2A'
const BLANCO = 'FFFFFFFF'
const BORDE = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Fecha de Excel (número de serie) o de cualquier texto razonable, como 'YYYY-MM-DD'. */
function aFecha(v: any): string | null {
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400000))
    return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
  }
  if (typeof v === 'object' && 'result' in v) return aFecha(v.result)
  const s = texto(v)
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return null
}

/** El texto de una celda, sea normal, enriquecido, fórmula o enlace. */
function texto(v: any): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return ''
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t: any) => t.text).join('').trim()
    if ('result' in v) return texto(v.result)
    if ('text' in v) return String(v.text).trim()
    return ''
  }
  return String(v).trim()
}

/** Tipos como los escribe la hoja, a los identificadores del sistema. */
const TIPO_DESDE_TEXTO: Record<string, string> = {
  INGRESO: 'ingreso',
  PERIODICO: 'periodico',
  RETIRO: 'retiro',
  EGRESO: 'retiro',
  'POST INCAPACIDAD': 'post_incapacidad',
  REINTEGRO: 'reintegro',
  'CAMBIO DE OCUPACION': 'cambio_ocupacion',
  'CAMBIO DE OCUPACIÓN': 'cambio_ocupacion',
}

/** Número de altura de una fila: lo que ocupa el texto más largo de la fila. */
function altoFila(textos: string[]): number {
  let lineas = 1
  textos.forEach((t, i) => {
    const ancho = ANCHOS[9 + i] ?? 20
    const porLinea = Math.max(10, Math.floor(ancho * 1.15))
    const n = t.split('\n').reduce((acc, parte) => acc + Math.max(1, Math.ceil(parte.length / porLinea)), 0)
    lineas = Math.max(lineas, n)
  })
  return Math.max(30, lineas * 13 + 6)
}

const fechaExcel = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** La fórmula ALERTA de la hoja original, con la fila de cada examen. */
function formulaAlerta(r: number) {
  return `IF($G${r}="","",IF($H${r}<0,"VENCIDO hace "&ABS($H${r})&" días (venció "&TEXT($G${r},"dd/mm/yyyy")&")",`
    + `IF($H${r}<=30,"PROGRAMAR YA - vence "&TEXT($G${r},"dd/mm/yyyy"),`
    + `IF($H${r}<=60,"Próximo examen "&TEXT($G${r},"dd/mm/yyyy")&" ("&$H${r}&" días)","Vigente hasta "&TEXT($G${r},"dd/mm/yyyy")))))`
}

export async function exportarMatrizSalud(filas: FilaExportar[]): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'))
  const libro = new (ExcelJS as any).Workbook()
  libro.creator = 'AgroSafe'
  const h = libro.addWorksheet('ACTIVOS', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  ANCHOS.forEach((a, i) => { h.getColumn(i + 1).width = a })
  for (const [fila, alto] of Object.entries({ 1: 25.8, 2: 15.6, 3: 17.4, 4: 4.8, 5: 30 })) {
    h.getRow(Number(fila)).height = alto
  }

  const poner = (ref: string, valor: any, o: { negrita?: boolean; tam?: number; fondo?: string; tinta?: string; formato?: string; izquierda?: boolean } = {}) => {
    const c = h.getCell(ref)
    c.value = valor
    c.font = { name: 'Arial', size: o.tam ?? 10, bold: Boolean(o.negrita), color: { argb: o.tinta ?? 'FF000000' } }
    c.alignment = { horizontal: o.izquierda ? 'left' : 'center', vertical: 'middle', wrapText: true }
    if (o.fondo) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fondo } }
    if (o.formato) c.numFmt = o.formato
    c.border = BORDE
    return c
  }

  // Encabezado legal, como en el libro: título, versión, código, área y fechas.
  for (const r of ['A1:B3', 'C1:G1']) h.mergeCells(r)
  poner('A1', '')
  poner('C1', 'MATRIZ DE EXÁMENES MÉDICOS', { negrita: true, tam: 11 })
  poner('C2', 'VERSIÓN', { negrita: true, tam: 11 })
  poner('D2', 'CÓDIGO', { negrita: true, tam: 11 })
  poner('E2', 'ÁREA', { negrita: true, tam: 11 })
  poner('F2', 'FECHA ELABORACIÓN', { negrita: true, tam: 11 })
  poner('G2', 'FECHA DE REVISIÓN', { negrita: true, tam: 11 })
  poner('C3', 1, { tam: 11 })
  poner('D3', 'ACV-MT09', { tam: 11 })
  poner('E3', 'SST', { tam: 11 })
  poner('F3', fechaExcel('2025-12-01'), { tam: 11, formato: 'dd/mm/yyyy' })
  poner('G3', '', { tam: 11 })

  // Encabezados de la tabla, fila 5.
  const encabezados = [
    'N°', 'FECHA DE EXÁMEN', 'NOMBRES Y APELLIDOS', 'CÉDULA', 'CARGO', 'TIPO DE EXÁMEN',
    'PRÓXIMO EXAMEN', 'ESTADO EN DÍAS', 'ALERTA', 'RECOMENDACIONES', 'ACCIÓN', 'SEGUIMIENTO',
  ]
  const letras = 'ABCDEFGHIJKL'
  encabezados.forEach((t, i) => poner(`${letras[i]}5`, t, { negrita: true, fondo: VERDE, tinta: BLANCO }))

  const hoy = hoyBogota()
  filas.forEach((f, i) => {
    const r = 6 + i
    const prox = proximoExamen(f.fecha_realizado, f.vence)
    const alerta = alertaExamen(prox, hoy, f.reemplazado_el ?? null)
    const textos = [f.recomendaciones ?? '', f.accion ?? '', f.seguimiento ?? '']
    h.getRow(r).height = altoFila(textos)

    poner(`A${r}`, i + 1)
    poner(`B${r}`, fechaExcel(f.fecha_realizado), { formato: 'dd/mm/yyyy' })
    poner(`C${r}`, f.nombre, { izquierda: true })
    poner(`D${r}`, /^\d{1,15}$/.test(f.cedula) ? Number(f.cedula) : f.cedula)
    poner(`E${r}`, f.cargo ?? '', { izquierda: true })
    // La columna TIPO DE EXÁMEN lleva el tipo como lo escribe la hoja («Ingreso»);
    // si es «Otro», lleva el texto que se escribió.
    const etiquetaTipo = f.tipo === 'otro'
      ? f.nombre_examen
      : (TIPOS_EXAMEN.find(t => t.id === f.tipo)?.label ?? f.nombre_examen)
    poner(`F${r}`, etiquetaTipo, { izquierda: true })
    poner(`G${r}`, prox ? fechaExcel(prox) : '', { formato: 'dd/mm/yyyy;@' })
    // Estado en días y Alerta: fórmulas, con su resultado para quien no recalcule.
    // Un examen reemplazado no vence: su contador queda fijo el día del reemplazo.
    // Por eso ahí se escribe el valor y no la fórmula, que volvería a decir VENCIDO.
    if (f.reemplazado_el) {
      poner(`H${r}`, alerta.dias ?? '', { formato: '0' })
      poner(`I${r}`, alerta.texto, { izquierda: true })
    } else {
      poner(`H${r}`, { formula: `IF($G${r}="","",$G${r}-TODAY())`, result: alerta.dias ?? '' }, { formato: '0' })
      poner(`I${r}`, { formula: formulaAlerta(r), result: alerta.texto }, { izquierda: true })
    }
    poner(`J${r}`, f.recomendaciones ?? '', { izquierda: true })
    poner(`K${r}`, f.accion ?? '', { izquierda: true })
    poner(`L${r}`, f.seguimiento ?? '', { izquierda: true })
  })

  const buffer = await libro.xlsx.writeBuffer()
  return Buffer.from(buffer as ArrayBuffer)
}

/**
 * Lee la hoja de la matriz. Busca la fila de encabezados por su texto, así que
 * sirve también si la hoja cambió de lugar o si se le agregaron filas arriba.
 * Lanza error si faltan las columnas que identifican al trabajador y al examen.
 */
export async function leerMatrizSalud(archivo: ArrayBuffer): Promise<{ filas: FilaImportada[]; errores: ErrorImportacion[] }> {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'))
  const libro = new (ExcelJS as any).Workbook()
  await libro.xlsx.load(archivo)
  const principal = libro.getWorksheet('ACTIVOS') ?? libro.worksheets[0]
  if (!principal) throw new Error('El archivo no tiene hojas.')
  // El historial guarda los exámenes que se reemplazaron: también son parte de la carga.
  const historial = libro.getWorksheet('HISTORIAL GENERAL')
  const filas: FilaImportada[] = []
  const errores: ErrorImportacion[] = []
  for (const ws of [principal, historial].filter(Boolean)) {
    leerHoja(ws, filas, errores)
  }
  return { filas, errores }
}

function leerHoja(ws: any, filas: FilaImportada[], errores: ErrorImportacion[]): void {

  // Fila de encabezados: la que tiene CÉDULA y TIPO DE EXAMEN.
  let filaEnc = 0
  const cols: Record<string, number> = {}
  for (let r = 1; r <= Math.min(ws.rowCount, 30) && !filaEnc; r++) {
    const fila = ws.getRow(r)
    const encontrados: Record<string, number> = {}
    fila.eachCell({ includeEmpty: false }, (celda: any, col: number) => {
      encontrados[norm(texto(celda.value))] = col
    })
    if (encontrados['CEDULA'] && encontrados['TIPO DE EXAMEN']) {
      filaEnc = r
      Object.assign(cols, encontrados)
    }
  }
  if (!filaEnc) throw new Error('No encuentro la fila de encabezados. Use la matriz que se baja del sistema.')

  const buscar = (...nombres: string[]) => nombres.map(n => cols[norm(n)]).find(Boolean)
  const colFecha = buscar('FECHA DE EXAMEN', 'FECHA DE EXÁMEN')
  const colCedula = buscar('CEDULA', 'CÉDULA')
  const colTipo = buscar('TIPO DE EXAMEN', 'TIPO DE EXÁMEN')
  const colProx = buscar('PROXIMO EXAMEN', 'PRÓXIMO EXAMEN')
  const colCargo = buscar('CARGO')
  const colRec = buscar('RECOMENDACIONES')
  const colAccion = buscar('ACCION', 'ACCIÓN')
  const colSeg = buscar('SEGUIMIENTO')
  for (const [nombre, col] of [['FECHA DE EXÁMEN', colFecha], ['CÉDULA', colCedula], ['TIPO DE EXÁMEN', colTipo]] as const) {
    if (!col) throw new Error(`Falta la columna «${nombre}» en la matriz.`)
  }

  for (let r = filaEnc + 1; r <= ws.rowCount; r++) {
    const fila = ws.getRow(r)
    const celda = (col?: number) => (col ? fila.getCell(col).value : null)
    const valores = [celda(colFecha), celda(colCedula), celda(colTipo), celda(colCargo), celda(colRec), celda(colAccion), celda(colSeg), celda(colProx)]
    // Las filas vacías —que quedan al final de la hoja o con fórmulas sin dato— no cuentan.
    if (valores.every(v => texto(v) === '' && aFecha(v) === null)) continue

    const cedula = texto(celda(colCedula)).replace(/\D/g, '')
    const fecha = aFecha(celda(colFecha))
    const tipoTexto = texto(celda(colTipo))
    const tipo = TIPO_DESDE_TEXTO[norm(tipoTexto)] ?? (tipoTexto ? 'otro' : '')

    if (!cedula) { errores.push({ fila: r, motivo: 'Falta la cédula' }); continue }
    if (!fecha) { errores.push({ fila: r, motivo: 'La fecha del examen no es válida o está vacía' }); continue }
    if (!tipo) { errores.push({ fila: r, motivo: 'Falta el tipo de examen' }); continue }

    const limpio = (v: any) => texto(v) || null
    filas.push({
      fila: r,
      hoja: ws.name,
      cedula,
      fecha,
      tipo,
      nombreExamen: tipo === 'otro' ? tipoTexto : '',
      cargo: limpio(celda(colCargo)),
      vence: aFecha(celda(colProx)),
      recomendaciones: limpio(celda(colRec)),
      accion: limpio(celda(colAccion)),
      seguimiento: limpio(celda(colSeg)),
    })
  }
}

/** El nombre del examen según su tipo, como se muestra en el sistema. */
export function nombreDeTipo(tipo: string): string {
  return `Examen ${TIPOS_EXAMEN.find(t => t.id === tipo)?.label ?? ''}`.trim()
}


