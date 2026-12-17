import { jsPDF } from 'jspdf'

/**
 * La orden de exámenes médicos ocupacionales que Talento Humano envía a una IPS
 * para las personas que va a contratar. Se genera en memoria y se entrega de
 * una vez; la orden queda guardada en la base, no el PDF.
 */

export interface DatosOrdenIPS {
  empresa: string
  numero: number
  /** AAAA-MM-DD */
  fecha: string
  prestador: string
  /** Etiqueta del tipo de examen: Ingreso, Periódico… */
  tipo: string
  cargo: string | null
  examenes: string[]
  personas: { nombre: string; cedula: string | null; cargo: string | null }[]
  notas: string | null
  /** Quien emitió la orden. */
  expide: string
}

// Carta: 612 x 792 puntos. Márgenes de 60.
const ANCHO_PAG = 612
const ALTO_PAG = 792
const MARGEN = 60
const ANCHO = ANCHO_PAG - MARGEN * 2
const LIMITE = ALTO_PAG - 60
const INICIO = 64
const LINEA = 13

/** 2026-12-17 → 17/12/2026 */
const dmy = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function generarOrdenIPS(d: DatosOrdenIPS): Buffer {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  let y = INICIO

  const nuevaPagina = () => { doc.addPage(); y = INICIO }
  const asegurar = (alto: number) => { if (y + alto > LIMITE) nuevaPagina() }

  /** Escribe un párrafo que ajusta al ancho y salta de página si hace falta. */
  const parrafo = (texto: string, x = MARGEN, ancho = ANCHO, negrita = false) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal')
    doc.setFontSize(10)
    for (const linea of doc.splitTextToSize(texto, ancho) as string[]) {
      asegurar(LINEA)
      doc.text(linea, x, y)
      y += LINEA
    }
  }

  // Encabezado
  if (d.empresa) parrafo(d.empresa, MARGEN, ANCHO, true)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('ORDEN DE EXÁMENES MÉDICOS OCUPACIONALES', MARGEN, y + 8)
  y += 26
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Orden N° ${String(d.numero).padStart(4, '0')}`, MARGEN, y)
  doc.text(`Fecha: ${dmy(d.fecha)}`, ANCHO_PAG - MARGEN, y, { align: 'right' })
  y += 26

  // Destinatario
  parrafo('Señores')
  parrafo(d.prestador, MARGEN, ANCHO, true)
  y += 10

  // Qué se pide
  const cargo = d.cargo ? `, para el cargo de ${d.cargo}` : ''
  parrafo(`Solicitamos realizar a las personas relacionadas a continuación los exámenes médicos ocupacionales de ${d.tipo.toLowerCase()}${cargo}.`)
  y += 10

  // Tabla de personas
  const cols = { n: 26, nombre: 200, cedula: 90 }
  cols.nombre = ANCHO - cols.n - cols.cedula - 150
  const xs = { n: MARGEN, nombre: MARGEN + cols.n, cedula: MARGEN + cols.n + cols.nombre, cargo: MARGEN + cols.n + cols.nombre + cols.cedula }
  const anchoCargo = ANCHO - (xs.cargo - MARGEN)

  const encabezadoTabla = () => {
    asegurar(LINEA + 10)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('N°', xs.n + 2, y)
    doc.text('Nombre y apellidos', xs.nombre + 2, y)
    doc.text('Cédula', xs.cedula + 2, y)
    doc.text('Cargo', xs.cargo + 2, y)
    y += 4
    doc.setLineWidth(0.6)
    doc.line(MARGEN, y, ANCHO_PAG - MARGEN, y)
    y += LINEA - 2
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
  }
  encabezadoTabla()

  d.personas.forEach((p, i) => {
    const nombre = doc.splitTextToSize(p.nombre, cols.nombre - 6) as string[]
    const cargoLineas = doc.splitTextToSize(p.cargo ?? '—', anchoCargo - 6) as string[]
    const lineas = Math.max(nombre.length, cargoLineas.length, 1)
    const alto = lineas * 11 + 6
    if (y + alto > LIMITE) { nuevaPagina(); encabezadoTabla() }
    doc.text(String(i + 1), xs.n + 2, y + 9)
    doc.text(nombre, xs.nombre + 2, y + 9)
    doc.text(p.cedula ?? '—', xs.cedula + 2, y + 9)
    doc.text(cargoLineas, xs.cargo + 2, y + 9)
    y += alto
    doc.setLineWidth(0.3)
    doc.setDrawColor(190)
    doc.line(MARGEN, y, ANCHO_PAG - MARGEN, y)
    doc.setDrawColor(0)
  })
  y += 18

  // Exámenes
  parrafo('Exámenes que deben practicarse:', MARGEN, ANCHO, true)
  for (const examen of d.examenes) {
    const lineas = doc.splitTextToSize(examen, ANCHO - 14) as string[]
    lineas.forEach((linea, i) => {
      asegurar(LINEA)
      if (i === 0) doc.text('•', MARGEN + 4, y)
      doc.text(linea, MARGEN + 14, y)
      y += LINEA
    })
  }
  y += 10

  if (d.notas) {
    parrafo('Observaciones:', MARGEN, ANCHO, true)
    parrafo(d.notas)
    y += 6
  }

  parrafo('Agradecemos enviar los resultados y el concepto de aptitud de cada persona a la empresa que expide esta orden.')
  y += 26

  // Firma de quien expide: la pone a mano; el sistema no firma por nadie.
  asegurar(70)
  doc.setLineWidth(0.6)
  doc.line(MARGEN, y + 30, MARGEN + 220, y + 30)
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text(d.expide || '', MARGEN, y + 42)
  doc.setFontSize(9)
  doc.text('Expide · firma y sello', MARGEN, y + 54)

  // Número de página en cada hoja
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text(`Orden N° ${String(d.numero).padStart(4, '0')} · Página ${p} de ${total}`, ANCHO_PAG / 2, ALTO_PAG - 36, { align: 'center' })
  }

  return Buffer.from(doc.output('arraybuffer'))
}
