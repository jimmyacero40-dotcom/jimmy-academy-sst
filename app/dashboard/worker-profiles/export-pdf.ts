import type { WP } from '@/lib/profile-analytics'
import { logoAgrosafeBlanco, marcaEnFranja } from '@/lib/pdf-marca'
import { Informe, PAL } from '@/lib/pdf-flujo'
import { caracterizar, NO_TABULADO, type Pregunta } from '@/lib/caracterizacion'

const NIVEL: Record<number, string> = { 3: 'PRIORITARIO', 2: 'ATENDER', 1: 'SEGUIMIENTO' }
const COLOR_NIVEL: Record<number, [number, number, number]> = { 3: PAL.red, 2: PAL.amber, 1: PAL.blue }
const TIPO: Record<string, string> = {
  si_no: 'Sí o no', opcion: 'Una sola respuesta', multi: 'Varias respuestas',
  numero: 'Número', texto: 'Respuesta escrita',
}

/**
 * Informe de caracterización sociodemográfica. Cada hoja de la ficha va en su
 * propia página; cada pregunta trae su tabulación, su gráfica y su análisis.
 * Los cálculos están en lib/caracterizacion.ts; aquí solo se dibuja.
 */
export async function exportToPDF(perfiles: WP[], company = 'Organización') {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' })
  const marca = await logoAgrosafeBlanco()
  const inf = caracterizar(perfiles)
  const hoy = new Date()
  const fecha = hoy.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

  const I = new Informe(doc, {
    marca, marcaEnFranja, empresa: company, titulo: 'Caracterización sociodemográfica',
    pie: `${company} · Caracterización sociodemográfica · ${fecha}`,
  })

  // ── Portada (hoja 1, sin encabezado de hoja) ───────────────────────
  doc.setFillColor(...PAL.navy); doc.rect(0, 0, 210, 297, 'F')
  doc.setFillColor(...PAL.teal); doc.rect(18, 96, 40, 1.2, 'F')
  marcaEnFranja(doc, marca, 18, 18, 14)
  doc.setTextColor(...PAL.teal); doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text('INFORME', 18, 80)
  doc.setTextColor(...PAL.white); doc.setFontSize(26)
  doc.text('Caracterización', 18, 92)
  doc.text('sociodemográfica', 18, 104)
  doc.setFontSize(12); doc.setFont('helvetica', 'normal')
  doc.text(company, 18, 116)
  doc.setFontSize(9); doc.setTextColor(203, 213, 225)
  doc.text(`${inf.total} fichas analizadas · ${fecha}`, 18, 124)
  I.portadaHecha()

  // ── Resumen y alertas ──────────────────────────────────────────────
  I.nueva()
  I.seccion('Resumen')
  if (inf.total === 0) I.parrafo('Todavía no hay fichas de trabajadores para analizar.', { color: PAL.gray })
  for (const l of inf.lectura) I.parrafo(l, { size: 8.5, espacio: 2 })

  I.seccion('Datos que piden atención')
  I.parrafo('Un dato entra aquí cuando supera el porcentaje que definimos para su tema. Va en prioridad: los de nivel PRIORITARIO primero.', { color: PAL.gray, size: 7.4, espacio: 2.5 })
  const titulos = new Map(inf.secciones.flatMap(s => s.preguntas).map(p => [p.campo, p.titulo]))
  if (!inf.alertas.length) I.parrafo('Ningún dato superó los umbrales. Revise las hojas siguientes para el detalle.', { color: PAL.gray })
  for (const a of inf.alertas) {
    I.caja([`${NIVEL[a.nivel]} · ${titulos.get(a.campo) ?? a.campo}: ${a.texto}`], COLOR_NIVEL[a.nivel])
  }

  I.seccion('Qué no se tabula')
  I.parrafo('Estos datos están en la ficha, pero no se tabulan en este informe:', { color: PAL.gray, size: 7.6, espacio: 1.5 })
  for (const n of NO_TABULADO) I.parrafo(`· ${n}`, { sangria: 2, size: 7.8 })

  // ── Una hoja por cada sección de la ficha ──────────────────────────
  let numero = 0
  for (const sec of inf.secciones) {
    I.nueva()
    I.seccion(sec.titulo)
    if (sec.intro) I.parrafo(sec.intro, { color: PAL.gray, size: 7.4, espacio: 2.5 })
    for (const p of sec.preguntas) {
      numero++
      pregunta(I, p, numero)
    }
  }

  I.finalizar(true)
  doc.save(`caracterizacion-sociodemografica-${hoy.toISOString().slice(0, 10)}.pdf`)
}

function pregunta(I: Informe, p: Pregunta, n: number) {
  I.subtitulo(`${n}. ${p.titulo}`)
  I.parrafo(`${TIPO[p.tipo]} · Base: ${p.base} de ${p.total}`, { size: 6.6, color: PAL.gray, espacio: 1.4 })

  if (p.cifras) {
    I.kpis([
      { rot: 'Promedio', val: String(p.cifras.promedio), color: PAL.blue },
      { rot: 'Mediana', val: String(p.cifras.mediana), color: PAL.teal },
      { rot: 'Mínimo', val: String(p.cifras.minimo), color: PAL.gray },
      { rot: 'Máximo', val: String(p.cifras.maximo), color: PAL.gray },
    ])
  }
  if (!p.soloCuenta && p.barras.length) I.barras(p.barras)
  if (!p.soloCuenta && !p.barras.length && !p.cifras) I.parrafo('Sin respuestas todavía.', { color: PAL.gray, size: 7.5 })

  I.caja(p.analisis, PAL.blue)
  for (const a of p.alertas) I.caja([`${NIVEL[a.nivel]}: ${a.texto}`], COLOR_NIVEL[a.nivel])
}
