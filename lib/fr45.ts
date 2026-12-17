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
const MARGEN = { izq: 85, der: 85, arriba: 118, abajo: 72 }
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
  espacio(34)
  asegurar(60)
  doc.line(MARGEN.izq, y, MARGEN.izq + 200, y)
  espacio(12)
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

  // Control del documento en cada página: logo, título, código y folio.
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.addImage('data:image/jpeg;base64,' + LOGO_FR45_JPEG_BASE64, 'JPEG', MARGEN.izq, 34, 66, 54)
    const xTabla = MARGEN.izq + 80
    const anchoTabla = ANCHO - 80
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('NOTIFICACIÓN RESULTADOS EXÁMENES MEDICOS OCUPACIONALES', xTabla + anchoTabla / 2, 46, { align: 'center' })
    const celdas = [
      ['Versión', '1', 38], ['Código', 'AVC-FR45', 60], ['Área', 'SST', 36],
      ['Fecha De Elaboración', '29/12/2025', 92], ['Fecha De Revisión', '', 76], ['Folio', `${p} de ${total}`, 0],
    ] as [string, string, number][]
    const restante = anchoTabla - celdas.slice(0, 5).reduce((s, c) => s + c[2], 0)
    celdas[5][2] = restante
    let x = xTabla
    const yEtiqueta = 56
    const altoCelda = 18
    for (const [etiqueta, valor, ancho] of celdas) {
      doc.rect(x, yEtiqueta, ancho, altoCelda)
      doc.rect(x, yEtiqueta + altoCelda, ancho, altoCelda)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(5.5)
      doc.text(etiqueta, x + ancho / 2, yEtiqueta + 7, { align: 'center', maxWidth: ancho - 2 })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.text(valor, x + ancho / 2, yEtiqueta + altoCelda + 12, { align: 'center', maxWidth: ancho - 2 })
      x += ancho
    }
    doc.setLineWidth(0.6)
    doc.line(MARGEN.izq, 100, MARGEN.izq + ANCHO, 100)
    doc.setLineWidth(0.5)
  }

  return Buffer.from(doc.output('arraybuffer'))
}
