import { tabular, porPregunta, type Fila } from '@/lib/peligros-tabulacion'
import { analizarRespuesta, cruceAreaPeligro, peligrosConControlInsuficiente, recomendacionDe, respuestasDe, temasEn } from '@/lib/peligros-analisis'
import { Informe, PAL } from '@/lib/pdf-flujo'
import { logoAgrosafeBlanco, marcaEnFranja } from '@/lib/pdf-marca'

/**
 * El consolidado de la identificación de peligros: lo que se adjunta a la
 * matriz y lo que pide un auditor como evidencia de la participación.
 *
 * Orden: resumen, peligros, clases, medidas que no alcanzan, cruce por área,
 * cada pregunta con su análisis, y al final una hoja por trabajador con todas
 * sus respuestas (el «formulario» de cada uno, como en Google Forms).
 */
export async function exportarResultadosPDF(filas: Fila[], periodo: number, empresa = 'Organización') {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' })
  const marca = await logoAgrosafeBlanco()
  const t = tabular(filas)
  const preguntas = porPregunta(filas)
  const participantes = t.participantes
  const hoy = new Date()
  const fecha = hoy.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

  const I = new Informe(doc, {
    marca, marcaEnFranja, empresa, titulo: 'Consolidado de la identificación de peligros',
    pie: `${empresa} · Consolidado de peligros · Periodo ${periodo} · ${fecha}`,
  })

  // ── Portada ────────────────────────────────────────────────────────
  doc.setFillColor(...PAL.navy); doc.rect(0, 0, 210, 297, 'F')
  doc.setFillColor(...PAL.teal); doc.rect(18, 96, 40, 1.2, 'F')
  marcaEnFranja(doc, marca, 18, 18, 14)
  doc.setTextColor(...PAL.teal); doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text(`PERIODO ${periodo}`, 18, 80)
  doc.setTextColor(...PAL.white); doc.setFontSize(26)
  doc.text('Identificación', 18, 92)
  doc.text('de peligros', 18, 104)
  doc.setFontSize(12); doc.setFont('helvetica', 'normal')
  doc.text(empresa, 18, 116)
  doc.setFontSize(9); doc.setTextColor(203, 213, 225)
  doc.text(`${participantes} de ${t.totalTrabajadores} trabajadores participaron (${t.pctParticipacion}%) · ${fecha}`, 18, 124)
  I.portadaHecha()

  // ── Resumen ────────────────────────────────────────────────────────
  I.nueva()
  I.seccion('Resumen')
  I.kpis([
    { rot: 'Trabajadores', val: String(t.totalTrabajadores), color: PAL.navy },
    { rot: 'Participaron', val: String(participantes), color: PAL.green },
    { rot: 'Pendientes', val: String(t.pendientes), color: t.pendientes ? PAL.amber : PAL.gray },
    { rot: 'Peligros por persona', val: String(t.promedioPeligros), color: PAL.blue },
  ])
  if (!participantes) I.parrafo('Todavía nadie ha enviado su participación en este periodo.', { color: PAL.gray })
  else {
    const top = t.peligros[0]
    if (top) I.parrafo(`El peligro más señalado es «${top.etiqueta}» (${top.pct}% de los participantes). Cada trabajador marcó en promedio ${t.promedioPeligros} peligros.`, { size: 8.5, espacio: 2 })
    const gTop = [...t.porGrupoPeligro].sort((a, b) => b.n - a.n)[0]
    if (gTop && gTop.n > 0) I.parrafo(`La clase de peligro que más se repite es «${gTop.etiqueta}» (${gTop.pct}%). Recomendación: ${recomendacionDe(gTop.etiqueta)}`, { size: 8.5, espacio: 2 })
    const sinControl = peligrosConControlInsuficiente(filas)
    if (sinControl.length) I.parrafo(`Donde las medidas no alcanzan, el peligro que más aparece es «${sinControl[0].peligro}» (${sinControl[0].pct}% de quienes dijeron que no son suficientes).`, { size: 8.5, espacio: 2 })
  }
  if (t.pendientes > 0) {
    const nombres = filas.filter(f => f.estado === 'Pendiente').map(f => f.nombre ?? 'Sin nombre')
    I.seccion(`Pendientes (${nombres.length})`)
    I.parrafo(nombres.join(' · '), { size: 7.6 })
  }

  // ── Peligros ───────────────────────────────────────────────────────
  I.nueva()
  I.seccion('Peligros identificados')
  I.parrafo(`Base: ${participantes} participantes. Cada trabajador puede marcar varios peligros, así que los porcentajes no suman 100.`, { size: 6.6, color: PAL.gray, espacio: 2 })
  I.barras(t.peligros.map(c => ({ etiqueta: c.etiqueta, n: c.n, pct: c.pct })), { limite: 30 })
  I.caja(analizarRespuesta(preguntas.find(r => r.pregunta.campo === 'peligros')!, participantes, t.porGrupoPeligro), PAL.blue)

  I.seccion('Clases de peligro (GTC 45)')
  I.parrafo('Un trabajador cuenta una sola vez por clase, aunque haya marcado varios peligros de la misma.', { size: 6.6, color: PAL.gray, espacio: 2 })
  I.barras(t.porGrupoPeligro.map(g => ({ etiqueta: g.etiqueta, n: g.n, pct: g.pct })))
  const clasesTop = t.porGrupoPeligro.filter(g => g.n > 0).slice(0, 3)
  for (const g of clasesTop) I.caja([`${g.etiqueta} (${g.pct}%). ${recomendacionDe(g.etiqueta)}`], PAL.teal)

  I.seccion('Donde las medidas no alcanzan')
  const sinControl = peligrosConControlInsuficiente(filas)
  if (!sinControl.length) I.parrafo('Nadie dijo que las medidas actuales no son suficientes, o no hay respuestas todavía.', { color: PAL.gray })
  else {
    I.parrafo('Peligros marcados por quienes dijeron que las medidas no son suficientes o lo son solo en parte. Son el punto a corregir primero.', { size: 6.6, color: PAL.gray, espacio: 2 })
    I.barras(sinControl.map(s => ({ etiqueta: s.peligro, n: s.n, pct: s.pct })), { color: PAL.red })
  }

  I.seccion('Cruce por área')
  const cruce = cruceAreaPeligro(filas)
  if (!cruce.length) I.parrafo('Sin participaciones para cruzar.', { color: PAL.gray })
  else {
    I.parrafo('Para cada área: cuántos participaron y el peligro que más señalan.', { size: 6.6, color: PAL.gray, espacio: 2 })
    I.tabla(['Área', 'Participaron', 'Peligro más señalado', '%', 'Clase'],
      cruce.map(c => [c.area, String(c.participantes), c.masSenalado, `${c.pct}%`, c.grupo]),
      [40, 20, 66, 12, 36])
  }

  // ── Cada pregunta ──────────────────────────────────────────────────
  I.nueva()
  I.seccion('Respuestas pregunta por pregunta')
  I.parrafo('Lo que contestó el personal, tabulado y con su análisis. Las respuestas escritas completas, trabajador por trabajador, están en el anexo.', { size: 6.6, color: PAL.gray, espacio: 2 })
  for (const r of preguntas) {
    if (r.pregunta.tipo === 'peligros') continue
    I.subtitulo(`${r.pregunta.n}. ${r.pregunta.titulo}`)
    I.parrafo(`Base: ${r.respondieron} de ${participantes}`, { size: 6.6, color: PAL.gray, espacio: 1.4 })
    if (r.pregunta.tipo === 'texto') {
      const temas = temasEn(r.textos.map(x => x.texto))
      if (temas.length) I.barras(temas.map(x => ({ etiqueta: x.grupo, n: x.n, pct: x.pct })), { color: PAL.violet })
      else I.parrafo('Sin temas repetidos: las respuestas son particulares. Léalas en el anexo.', { size: 7.4, color: PAL.gray })
    } else if (r.conteos.length) {
      I.barras(r.conteos.map(c => ({ etiqueta: c.etiqueta, n: c.n, pct: c.pct })))
    }
    I.caja(analizarRespuesta(r, participantes), PAL.blue)
  }

  // ── Anexo: un formulario por trabajador ────────────────────────────
  I.nueva()
  I.seccion('Anexo · Respuestas trabajador por trabajador')
  I.parrafo('Cada trabajador que envió su participación, con sus respuestas en el orden del formulario.', { size: 6.6, color: PAL.gray, espacio: 2 })
  const enviados = filas
    .filter(f => f.estado === 'Participó' && f.participacion)
    .sort((a, b) => (a.nombre ?? '').localeCompare(b.nombre ?? ''))
  for (const f of enviados) {
    I.hueco(30)
    I.subtitulo(f.nombre ?? 'Sin nombre')
    const enviado = f.enviado_at ? new Date(f.enviado_at).toLocaleDateString('es-CO') : '—'
    I.parrafo(`Cédula ${f.cedula ?? '—'} · ${f.area ?? '—'} · ${f.cargo ?? '—'} · ${f.centro_trabajo ?? '—'} · Enviado: ${enviado}`,
      { size: 6.6, color: PAL.gray, espacio: 1.4 })
    I.caja(respuestasDe(f).map(x => `${x.n}. ${x.pregunta} ${x.respuesta}`), PAL.teal)
  }
  if (!enviados.length) I.parrafo('No hay participaciones enviadas.', { color: PAL.gray })

  I.finalizar(true)
  doc.save(`consolidado-peligros-${periodo}.pdf`)
}
