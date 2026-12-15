import { textoCompleto, type Modulo, type Pregunta } from '@/lib/modulos'
import { tabular, type FilaModulo } from '@/lib/modulos-tabulacion'
import {
  esModuloDeEmergencia, hallazgosCerrados, temasDelModulo, detectarTemas, sinObservacion, abiertas, type TemaDetectado,
} from '@/lib/modulos-analisis'
import { Informe, PAL } from '@/lib/pdf-flujo'
import { logoAgrosafeBlanco, marcaEnFranja } from '@/lib/pdf-marca'

/**
 * El informe de resultados de un módulo de evaluación: resumen, conclusiones,
 * participación, cada pregunta con su gráfica y su análisis, y al final las
 * respuestas de cada trabajador. Mismo motor de hojas que los demás informes.
 */
export async function exportarInformeModuloPDF(
  modulo: Modulo, preguntas: Pregunta[], filas: FilaModulo[], empresa = 'Organización', filtrado = false,
) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' })
  const marca = await logoAgrosafeBlanco()
  const t = tabular(filas, preguntas)
  const emergencia = esModuloDeEmergencia(modulo.nombre)
  const hoy = new Date()
  const fecha = hoy.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
  const pct = (n: number, b: number) => (b ? Math.round((n / b) * 1000) / 10 : 0)
  const total = t.total, resp = t.respondieron

  const I = new Informe(doc, {
    marca, marcaEnFranja, empresa, titulo: `Informe · ${modulo.nombre}`,
    pie: `${empresa} · ${modulo.nombre} · Periodo ${modulo.periodo} · ${fecha}`,
  })

  // ── Portada ────────────────────────────────────────────────────────
  doc.setFillColor(...PAL.navy); doc.rect(0, 0, 210, 297, 'F')
  doc.setFillColor(...PAL.teal); doc.rect(18, 96, 40, 1.2, 'F')
  marcaEnFranja(doc, marca, 18, 18, 14)
  doc.setTextColor(...PAL.teal); doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text(`INFORME DE RESULTADOS · PERIODO ${modulo.periodo}`, 18, 80)
  doc.setTextColor(...PAL.white); doc.setFontSize(24)
  const tituloLineas = doc.splitTextToSize(modulo.nombre, 170) as string[]
  tituloLineas.slice(0, 3).forEach((l, i) => doc.text(l, 18, 92 + i * 11))
  doc.setFontSize(12); doc.setFont('helvetica', 'normal')
  doc.text(empresa, 18, 130)
  doc.setFontSize(9); doc.setTextColor(203, 213, 225)
  doc.text(`${resp} de ${total} trabajadores respondieron (${pct(resp, total)}%) · ${fecha}`, 18, 138)
  if (filtrado) doc.text('Informe con filtros aplicados: solo incluye a los trabajadores filtrados.', 18, 145)
  I.portadaHecha()

  // ── Resumen ────────────────────────────────────────────────────────
  I.nueva()
  I.seccion('Resumen')
  I.kpis([
    { rot: 'Les tocaba', val: String(total), color: PAL.navy },
    { rot: 'Respondieron', val: String(resp), color: PAL.green },
    { rot: 'Pendientes', val: String(t.pendientes), color: t.pendientes ? PAL.amber : PAL.gray },
    { rot: 'Participación', val: `${pct(resp, total)}%`, color: PAL.blue },
  ])
  if (!resp) I.parrafo('Todavía nadie ha enviado sus respuestas.', { color: PAL.gray })
  else I.parrafo(`Respondieron ${resp} de ${total} trabajadores. ${t.pendientes ? `Faltan ${t.pendientes}: conviene recordarles el plazo.` : 'Ya respondieron todos.'}`, { size: 8.5, espacio: 2 })

  // ── Conclusiones ───────────────────────────────────────────────────
  const hallazgos = hallazgosCerrados(t)
  const temas: TemaDetectado[] = emergencia ? temasDelModulo(t) : []
  const atencion = hallazgos.filter(h => h.tipo === 'atencion')
  const funciona = hallazgos.filter(h => h.tipo === 'funciona')

  I.seccion('Conclusiones')
  if (emergencia && temas.length) {
    I.parrafo('Oportunidades de mejora que identifica el personal. Cada trabajador cuenta una vez por tema, aunque lo haya mencionado en varias preguntas abiertas:', { size: 8, bold: true, espacio: 1.5 })
    for (const x of temas.slice(0, 6)) {
      I.caja([`${x.tema}: ${x.n} de ${resp} (${x.pct}%). ${x.recomendacion}`], PAL.amber)
    }
  } else if (!emergencia) {
    I.parrafo('Este módulo no tiene preguntas de temas abiertos que se puedan agrupar; las conclusiones salen de las respuestas cerradas.', { size: 7.4, color: PAL.gray })
  }
  if (atencion.length) {
    I.parrafo('Lo que pide atención:', { size: 8, bold: true, espacio: 1.5 })
    for (const h of atencion) I.caja([`${h.pregunta}: ${h.texto}`], PAL.red)
  }
  if (funciona.length) {
    I.parrafo('Lo que funciona:', { size: 8, bold: true, espacio: 1.5 })
    for (const h of funciona) I.caja([`${h.pregunta}: ${h.texto}`], PAL.green)
  }
  if (!temas.length && !atencion.length && !funciona.length) I.parrafo('Todavía no hay respuestas suficientes para concluir.', { color: PAL.gray })

  // ── Participación ──────────────────────────────────────────────────
  I.nueva()
  I.seccion('Participación por área, finca y cargo')
  I.parrafo(`Porcentaje sobre el total de trabajadores de cada corte. Base: ${total} trabajadores a quienes les tocaba.`, { size: 6.6, color: PAL.gray, espacio: 2 })
  for (const [titulo, lista] of [['Por área', t.porArea], ['Por finca o centro', t.porCentro], ['Por cargo', t.porCargo]] as const) {
    I.subtitulo(titulo)
    I.barras(lista.map(c => ({ etiqueta: c.etiqueta, n: c.n, pct: c.pct })), { limite: 14 })
  }

  // ── Preguntas cerradas ─────────────────────────────────────────────
  const cerradas = t.preguntas.filter(r => ['si_no', 'opcion', 'multiple', 'escala'].includes(r.pregunta.tipo))
  if (cerradas.length) {
    I.nueva()
    I.seccion('Preguntas de selección, una por una')
    I.parrafo('Cada gráfica muestra cuántos trabajadores eligieron cada respuesta. En preguntas de varias respuestas, los porcentajes no suman 100.', { size: 6.6, color: PAL.gray, espacio: 2 })
    for (const r of cerradas) {
      I.subtitulo(`${r.pregunta.orden}. ${r.pregunta.titulo}`)
      I.parrafo(`Base: ${r.respondieron} de ${resp} que respondieron el módulo`, { size: 6.6, color: PAL.gray, espacio: 1.4 })
      if (r.pregunta.tipo === 'escala' && r.promedio !== null) {
        I.kpis([{ rot: 'Promedio de 1 a 5', val: String(r.promedio), color: PAL.blue }])
      }
      I.barras(r.conteos.map(c => ({ etiqueta: c.etiqueta, n: c.n, pct: c.pct })))
      const notas = hallazgos.filter(h => h.pregunta === r.pregunta.titulo).map(h => h.texto)
      if (notas.length) I.caja(notas, PAL.blue)
    }
  }

  // ── Preguntas abiertas ─────────────────────────────────────────────
  const abs = abiertas(t)
  if (abs.length) {
    I.nueva()
    I.seccion('Preguntas abiertas, con sus temas')
    I.parrafo('Lo que escribieron con sus palabras. En el anexo está la respuesta completa de cada trabajador.', { size: 6.6, color: PAL.gray, espacio: 2 })
    for (const r of abs) {
      I.subtitulo(`${r.pregunta.orden}. ${r.pregunta.titulo}`)
      const escribieron = r.textos.filter(x => !sinObservacion(x.texto)).length
      I.parrafo(`Respondieron ${r.respondieron} de ${resp}. Con observación real: ${escribieron}.`, { size: 6.6, color: PAL.gray, espacio: 1.4 })
      if (emergencia) {
        const porTema = detectarTemas(r.textos.map(x => x.texto), resp)
        if (porTema.length) {
          I.barras(porTema.map(x => ({ etiqueta: x.tema, n: x.n, pct: x.pct })), { color: PAL.violet })
        } else I.parrafo('No se repite ningún tema con los criterios del análisis: léalas en el anexo.', { size: 7.4, color: PAL.gray })
      }
      const sin = r.textos.length - escribieron
      if (sin > 0) I.parrafo(`${sin} ${sin === 1 ? 'persona contestó' : 'personas contestaron'} «no», «ninguna» o algo similar.`, { size: 6.8, color: PAL.gray })
    }
  }

  // ── Anexo: cada trabajador ─────────────────────────────────────────
  const enviados = filas.filter(f => f.respuestas).sort((a, b) => a.nombre.localeCompare(b.nombre))
  I.nueva()
  I.seccion('Anexo · Respuestas trabajador por trabajador')
  I.parrafo('Cada trabajador que respondió, con todas sus respuestas en el orden del formulario.', { size: 6.6, color: PAL.gray, espacio: 2 })
  for (const f of enviados) {
    I.hueco(30)
    I.subtitulo(f.nombre)
    I.parrafo(`Cédula ${f.cedula ?? '—'} · ${f.area ?? '—'} · ${f.cargo ?? '—'} · ${f.centro_trabajo ?? '—'}`,
      { size: 6.6, color: PAL.gray, espacio: 1.4 })
    I.caja(preguntas.map(p => {
      const txt = textoCompleto(p, f.respuestas ?? {}) || '—'
      return `${p.orden}. ${p.titulo} ${txt}`
    }), PAL.teal)
  }
  if (!enviados.length) I.parrafo('No hay respuestas enviadas.', { color: PAL.gray })

  I.finalizar(true)
  const nombre = `${modulo.nombre} ${modulo.periodo}`.replace(/[\\/:*?"<>|]+/g, '').trim()
  doc.save(`Informe ${nombre}.pdf`)
}
