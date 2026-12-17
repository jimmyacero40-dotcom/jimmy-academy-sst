import { jsPDF } from 'jspdf'
import { LOGO_FR45_JPEG_BASE64 } from '@/lib/plantillas/fr45-logo'

/**
 * El formato AVC-FR45 (notificación de resultados del examen médico ocupacional)
 * en PDF. Sigue la estructura del formato original de SST: encabezado con logo y
 * control del documento, la carta, la tabla de exámenes y recomendaciones, el
 * cierre y la constancia de recibido del trabajador.
 *
 * Se genera en memoria y se entrega de una vez: no se guarda nada.
 */

export interface DatosFR45 {
  trabajador: { nombre: string; cedula: string | null }
  examen: { tipo: string; nombre: string; fecha: string; prestador: string | null; concepto: string | null; recomendaciones: string }
  /** Nombres de los exámenes que se le practicaron en ese bloque, según el profesiograma. */
  examenesRealizados: string[]
  /** La firma del trabajador, solo si ya firmó el texto que sale en este formato. */
  firma: { dataUrl: string; firmadaAt: string; firmadaNombre: string | null; huella: string | null; ip: string | null } | null
  /** Fecha de emisión del formato, AAAA-MM-DD. */
  emision: string
}

// Medidas en puntos (la hoja es carta: 612 x 792). Los márgenes vienen del original.
const PAGINA = { ancho: 612, alto: 792 }
const MARGEN = { izq: 85, der: 85, arriba: 124, abajo: 72 }
const ANCHO = PAGINA.ancho - MARGEN.izq - MARGEN.der
const LIMITE = PAGINA.alto - MARGEN.abajo
const INTERLINEADO = 13.5

const SUFIJO: Record<string, string> = {
  ingreso: 'de ingreso',
  periodico: 'periódico',
  retiro: 'de egreso',
  reintegro: 'de reintegro',
  cambio_ocupacion: 'por cambio de ocupación',
}

/** Cómo se nombra el examen en el asunto del formato. */
const ASUNTO: Record<string, string> = {
  ingreso: 'de Ingreso',
  periodico: 'Periódico',
  retiro: 'de Egreso',
  reintegro: 'de Reintegro',
  cambio_ocupacion: 'por Cambio de Ocupación',
}

const CONCEPTO: Record<string, string> = {
  apto: 'Apto',
  apto_con_restricciones: 'Apto con restricciones',
  aplazado: 'Aplazado',
  no_apto: 'No apto',
}

/** 2026-12-16 → 16/12/2026 */
const dmy = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** Hora de Bogotá para la constancia de la firma. */
const horaBogota = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' })

export async function generarFR45(d: DatosFR45): Promise<Buffer> {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.setDrawColor(0, 0, 0)

  let y = MARGEN.arriba
  const nuevaPagina = () => { doc.addPage(); y = MARGEN.arriba }
  const asegurar = (alto: number) => { if (y + alto > LIMITE) nuevaPagina() }

  /** Escribe un párrafo con ajuste de línea; devuelve su alto. */
  const parrafo = (texto: string, tam = 11, estilo: 'normal' | 'bold' = 'normal', sangria = 0) => {
    doc.setFont('helvetica', estilo)
    doc.setFontSize(tam)
    const lineas = doc.splitTextToSize(texto, ANCHO - sangria) as string[]
    const paso = tam * 1.25
    for (const l of lineas) {
      asegurar(paso)
      doc.text(l, MARGEN.izq + sangria, y + tam)
      y += paso
    }
  }
  const espacio = (alto: number) => { y += alto }

  const sufijo = SUFIJO[d.examen.tipo] ?? d.examen.nombre.toLowerCase()
  const esOtro = !SUFIJO[d.examen.tipo]
  const concepto = d.examen.concepto ? (CONCEPTO[d.examen.concepto] ?? d.examen.concepto) : 'Sin concepto registrado'

  // Carta
  parrafo(`Paipa, Boyacá, ${dmy(d.emision)}`)
  espacio(10)
  parrafo('Señor(a)')
  parrafo(d.trabajador.nombre.toUpperCase(), 11, 'bold')
  espacio(10)
  parrafo(`Asunto: Notificación Resultados Examen Médico Ocupacional ${esOtro ? d.examen.nombre : ASUNTO[d.examen.tipo]}`, 11, 'bold')
  espacio(10)
  parrafo('Reciba un cordial saludo.')
  espacio(8)
  parrafo(
    `Por medio de la presente le informamos las recomendaciones médicas resultantes del examen médico ocupacional ${esOtro ? d.examen.nombre.toLowerCase() : sufijo}, realizado el ${dmy(d.examen.fecha)}, en IPS ${(d.examen.prestador || 'no registrada').replace(/^IPS\s+/i, '')}:`,
  )
  espacio(10)

  // Tabla de exámenes y concepto con recomendaciones
  const colIzq = 155.7
  const colDer = ANCHO - colIzq
  const pad = 6
  const filaTabla = (etiqueta: string, lineasValor: string[]) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    const etiquetaLineas = doc.splitTextToSize(etiqueta, colIzq - pad * 2) as string[]
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const valorLineas = lineasValor.flatMap(t => doc.splitTextToSize(t, colDer - pad * 2) as string[])
    const alto = Math.max(etiquetaLineas.length, valorLineas.length) * 12.5 + pad * 2
    asegurar(alto)
    doc.rect(MARGEN.izq, y, colIzq, alto)
    doc.rect(MARGEN.izq + colIzq, y, colDer, alto)
    doc.setFont('helvetica', 'bold')
    etiquetaLineas.forEach((l, i) => doc.text(l, MARGEN.izq + pad, y + pad + 9 + i * 12.5))
    doc.setFont('helvetica', 'normal')
    valorLineas.forEach((l, i) => doc.text(l, MARGEN.izq + colIzq + pad, y + pad + 9 + i * 12.5))
    y += alto
  }

  const examenes = d.examenesRealizados.length ? d.examenesRealizados : [d.examen.nombre]
  filaTabla('Exámenes Realizados', examenes.map(e => `• ${e}`))
  const recomendaciones = d.examen.recomendaciones
    .split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => (/^[-•]/.test(l) ? `• ${l.replace(/^[-•]\s*/, '')}` : `• ${l}`))
  filaTabla('Resultados Concepto Médico Ocupacional', [`Concepto médico: ${concepto}`, ...recomendaciones])
  espacio(16)

  parrafo('Recuerde tramitar ante su EPS las recomendaciones dadas por el médico especialista.')
  espacio(10)
  parrafo('Estaremos realizando seguimiento a este compromiso.')
  espacio(10)
  parrafo('Atentamente')
  espacio(14)
  asegurar(40)
  parrafo('Jimmy Acero- Líder SST')
  parrafo('C.C. 1052392965')
  espacio(12)
  parrafo('Copia original:   Hoja de vida del trabajador', 10)
  espacio(16)

  // Constancia de recibido del trabajador
  const cols = [3114, 2693, 3119].map(t => (t / 8926) * ANCHO)
  const xs = [MARGEN.izq, MARGEN.izq + cols[0], MARGEN.izq + cols[0] + cols[1]]
  const altoTitulo = 22
  const altoEtiqueta = 18
  const altoValor = d.firma ? 74 : 48
  asegurar(altoTitulo + altoEtiqueta + altoValor)
  doc.rect(MARGEN.izq, y, ANCHO, altoTitulo)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('CONSTANCIA RECIBIDO TRABAJADOR', MARGEN.izq + ANCHO / 2, y + 14.5, { align: 'center' })
  y += altoTitulo
  const etiquetas = ['NOMBRE:', 'CÉDULA', 'FIRMA']
  etiquetas.forEach((t, i) => {
    doc.rect(xs[i], y, cols[i], altoEtiqueta)
    doc.text(t, xs[i] + pad, y + 12.5)
  })
  y += altoEtiqueta
  etiquetas.forEach((_, i) => doc.rect(xs[i], y, cols[i], altoValor))
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(d.trabajador.nombre.toUpperCase(), xs[0] + pad, y + 16, { maxWidth: cols[0] - pad * 2 })
  doc.text(d.trabajador.cedula ?? '', xs[1] + pad, y + 16)
  if (d.firma) {
    const props = doc.getImageProperties(d.firma.dataUrl)
    const anchoFirma = Math.min(cols[2] - pad * 2, 110)
    const altoFirma = Math.min(36, anchoFirma * props.height / props.width)
    doc.addImage(d.firma.dataUrl, 'PNG', xs[2] + pad, y + 4, anchoFirma, altoFirma)
    doc.setFontSize(5.5)
    const pie = `Firmado digitalmente el ${horaBogota(d.firma.firmadaAt)}; huella SHA-256: ${d.firma.huella ?? 'no registrada'}; IP: ${d.firma.ip ?? 'no registrada'}`
    const lineas = doc.splitTextToSize(pie, cols[2] - pad * 2) as string[]
    lineas.slice(0, 4).forEach((l, i) => doc.text(l, xs[2] + pad, y + altoFirma + 9 + i * 6.5))
  }
  y += altoValor
  espacio(4)

  // Encabezado de control, igual que la tabla del Word original: caja del logo a la
  // izquierda y, a la derecha, título, versión, código, área, fechas y folio, con
  // cuadrícula. Medidas tomadas de esa tabla (twips convertidos a puntos).
  const EX = 42.25 // borde izquierdo de la tabla
  const ANCHO_LOGO = 87.5
  const X1 = EX + ANCHO_LOGO // zona de texto
  const X_FIN = 561.9
  const Y0 = 35.4 // el encabezado empieza a 0,49 in
  const ALTO_TITULO = 27.9
  const ALTO_FILA = 21
  const ALTO_HDR = ALTO_TITULO + ALTO_FILA * 2
  const celdas: [string, number][] = [
    ['Versión', 47.2], ['Código', 85.05], ['Área', 42.55],
    ['Fecha De Elaboración', 113.4], ['Fecha De Revisión', 104.45], ['Folio', 39.5],
  ]
  const linea = (x1: number, y1: number, x2: number, y2: number) => doc.line(x1, y1, x2, y2)
  const total = doc.getNumberOfPages()

  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.5)
    // Caja del logo (ocupa las tres filas) con el logo a su tamaño original.
    doc.rect(EX, Y0, ANCHO_LOGO, ALTO_HDR)
    doc.addImage('data:image/jpeg;base64,' + LOGO_FR45_JPEG_BASE64, 'JPEG', EX + (ANCHO_LOGO - 80.2) / 2, Y0 + (ALTO_HDR - 65.8) / 2, 80.2, 65.8)
    // Título: borde arriba, abajo y a la derecha.
    linea(X1, Y0, X_FIN, Y0)
    linea(X1, Y0 + ALTO_TITULO, X_FIN, Y0 + ALTO_TITULO)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text('NOTIFICACIÓN RESULTADOS EXÁMENES MEDICOS OCUPACIONALES', X1 + (X_FIN - X1) / 2, Y0 + ALTO_TITULO / 2 + 3.5, { align: 'center' })
    // Filas de etiquetas y de valores, con línea bajo cada una y separación por celda.
    linea(X1, Y0 + ALTO_TITULO + ALTO_FILA, X_FIN, Y0 + ALTO_TITULO + ALTO_FILA)
    linea(X1, Y0 + ALTO_HDR, X_FIN, Y0 + ALTO_HDR)
    linea(X_FIN, Y0, X_FIN, Y0 + ALTO_HDR)
    const valores = ['1', 'AVC-FR45', 'SST', '29/12/2025', '', `${p} de ${total}`]
    let x = X1
    celdas.forEach(([etiqueta, ancho], k) => {
      if (k > 0) linea(x, Y0 + ALTO_TITULO, x, Y0 + ALTO_HDR)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text(etiqueta, x + ancho / 2, Y0 + ALTO_TITULO + ALTO_FILA / 2 + 2.8, { align: 'center', maxWidth: ancho - 4 })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.text(valores[k], x + ancho / 2, Y0 + ALTO_TITULO + ALTO_FILA + ALTO_FILA / 2 + 2.8, { align: 'center', maxWidth: ancho - 4 })
      x += ancho
    })
    linea(EX, Y0 + ALTO_HDR + 6, X_FIN, Y0 + ALTO_HDR + 6)
  }

  return Buffer.from(doc.output('arraybuffer'))
}
