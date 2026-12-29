/**
 * El informe de la autoevaluación de Estándares Mínimos, en PDF.
 *
 * Sale de lo mismo que ve la pantalla: los datos de la evaluación, el resultado
 * por ciclo PHVA y por estándar, cada numeral con su valoración y su puntaje, y
 * los planes de acción de lo que no cumple o no aplica. El cálculo viene ya hecho
 * de lib/autoevaluacion.ts, para que el PDF y la pantalla digan lo mismo.
 */

import { logoAgrosafe, encabezadoMarca, pieMarca } from '@/lib/pdf-marca'
import {
  ETIQUETA_RESULTADO, ETIQUETA_NIVEL, puntajeDe,
  type CriterioCatalogo, type Resultado, type ResultadosEvaluacion,
} from '@/lib/autoevaluacion'

export interface EvaluacionInforme {
  titulo: string
  tipo: string
  periodo: string
  fecha: string
  estado: string
  cerrada_at: string | null
  realizado_por: string | null
  cargo: string | null
  asesorado_por: string | null
  cargo_asesor: string | null
  ciudad: string | null
  departamento: string | null
  sector: string | null
  clase_riesgo: number | null
  trabajadores_directos: number | null
  trabajadores_indirectos: number | null
}

export interface RespuestaInforme {
  codigo: string
  resultado: Resultado | null
  justificacion?: string | null
  plan_accion?: string | null
  plan_responsable?: string | null
  plan_fecha?: string | null
  plan_observaciones?: string | null
}

export interface InformeAutoevaluacion {
  evaluacion: EvaluacionInforme
  criterios: CriterioCatalogo[]
  respuestas: RespuestaInforme[]
  resultados: ResultadosEvaluacion
  /** Empresa a la que pertenece, si se conoce; sale en el encabezado. */
  empresa?: string
}

const VERDE_OSCURO: [number, number, number] = [15, 42, 32]
const VALORACION: Record<Resultado | 'pendiente', string> = { ...ETIQUETA_RESULTADO, pendiente: 'Pendiente' }
const TIPO: Record<string, string> = { anual: 'Anual', seguimiento: 'Seguimiento' }

/** Una fecha «AAAA-MM-DD» a mediodía, para que ninguna zona horaria la corra de día. */
function fechaLarga(d: string | null): string {
  if (!d) return '—'
  const f = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d)
  return f.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })
}

const numero = (n: number | null | undefined) => (n === null || n === undefined ? '—' : String(n))
const o = (v: string | null | undefined) => (v && v.trim() ? v : '—')

export async function exportarAutoevaluacionPDF(inf: InformeAutoevaluacion) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 10
  const logo = await logoAgrosafe()
  const ev = inf.evaluacion
  const respuestaDe = new Map(inf.respuestas.map(r => [r.codigo, r]))
  const resultadoDe = (codigo: string): Resultado | null => respuestaDe.get(codigo)?.resultado ?? null

  let y = encabezadoMarca(doc, logo, {
    titulo: 'Autoevaluación de Estándares Mínimos',
    subtitulo: `${inf.empresa ? inf.empresa + ' · ' : ''}${ev.titulo} · Resolución 0312 de 2019`,
    anchoHoja: W,
    altoLogo: 11,
  })

  // Si el bloque no cabe en lo que queda de hoja, se pasa a la siguiente.
  const asegurar = (alto: number) => {
    if (y + alto > H - 14) { doc.addPage(); y = 12 }
  }
  const titulo = (texto: string) => {
    asegurar(12)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...VERDE_OSCURO)
    doc.text(texto, M, y + 4)
    doc.setTextColor(0, 0, 0)
    y += 7
  }
  const despues = () => { y = (doc as any).lastAutoTable.finalY + 6 }

  // ── 1. Datos de la evaluación ──
  titulo('1. Datos de la evaluación')
  const datos: string[][] = [
    ['Tipo', TIPO[ev.tipo] ?? o(ev.tipo), 'Periodo', o(ev.periodo)],
    ['Fecha', fechaLarga(ev.fecha), 'Estado', ev.estado === 'cerrada' ? `Cerrada el ${fechaLarga(ev.cerrada_at)}` : 'Borrador (en curso)'],
    ['Realizada por', [ev.realizado_por, ev.cargo].filter(Boolean).join(' · ') || '—', 'Asesorada por', [ev.asesorado_por, ev.cargo_asesor].filter(Boolean).join(' · ') || '—'],
    ['Ciudad / departamento', [ev.ciudad, ev.departamento].filter(Boolean).join(' · ') || '—', 'Sector', o(ev.sector)],
    ['Clase de riesgo', numero(ev.clase_riesgo), 'Trabajadores directos / indirectos', `${numero(ev.trabajadores_directos)} / ${numero(ev.trabajadores_indirectos)}`],
  ]
  autoTable(doc, {
    startY: y,
    body: datos,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.8, textColor: [20, 20, 20] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45 }, 2: { fontStyle: 'bold', cellWidth: 45 } },
    margin: { left: M, right: M },
  })
  despues()

  // ── 2. Resultado ──
  const r = inf.resultados
  titulo('2. Resultado')
  const nivel = r.completa && r.nivel
    ? `Nivel: ${ETIQUETA_NIVEL[r.nivel]}`
    : `Resultado parcial: faltan ${r.pendientes} ítem(es) por calificar`
  asegurar(6)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text(`Puntaje: ${r.total} de ${r.maximo} puntos · ${nivel}`, M, y + 3)
  y += 7

  autoTable(doc, {
    startY: y,
    head: [['Valoración', 'Cantidad']],
    body: [
      [ETIQUETA_RESULTADO.cumple, String(r.distribucion.cumple)],
      [ETIQUETA_RESULTADO.no_cumple, String(r.distribucion.no_cumple)],
      [ETIQUETA_RESULTADO.no_aplica, String(r.distribucion.no_aplica)],
      ['Pendiente', String(r.distribucion.pendiente)],
    ],
    headStyles: { fillColor: VERDE_OSCURO, textColor: 255 },
    styles: { fontSize: 8, cellPadding: 1.5 },
    tableWidth: 90,
    margin: { left: M },
  })
  despues()

  const tablaGrupos = (nombre: string, grupos: ResultadosEvaluacion['ciclos']) => {
    asegurar(20)
    autoTable(doc, {
      startY: y,
      head: [[nombre, 'Obtenido', 'Máximo', 'Cumplimiento']],
      body: grupos.map(g => [g.nombre, String(g.obtenido), String(g.maximo), `${g.porcentaje}%`]),
      headStyles: { fillColor: VERDE_OSCURO, textColor: 255 },
      styles: { fontSize: 8, cellPadding: 1.5 },
      margin: { left: M, right: M },
    })
    despues()
  }
  tablaGrupos('Ciclo PHVA', r.ciclos)
  tablaGrupos('Estándar', r.estandares)

  // ── 3. Preguntas, valoración y puntaje ──
  titulo('3. Preguntas, valoración y puntaje')
  autoTable(doc, {
    startY: y,
    head: [['Numeral', 'Ciclo PHVA', 'Estándar', 'Ítem', 'Criterio (pregunta)', 'Valoración', 'Valor', 'Puntaje']],
    body: inf.criterios.map(c => {
      const res = resultadoDe(c.codigo)
      const puntaje = puntajeDe(c.valor, res)
      return [c.codigo, c.ciclo, c.estandar, c.item, c.criterio, VALORACION[res ?? 'pendiente'], String(c.valor), puntaje === null ? '—' : String(puntaje)]
    }),
    headStyles: { fillColor: VERDE_OSCURO, textColor: 255 },
    styles: { fontSize: 7, cellPadding: 1.4, overflow: 'linebreak', valign: 'top' },
    columnStyles: { 0: { cellWidth: 16 }, 6: { cellWidth: 12, halign: 'center' }, 7: { cellWidth: 16, halign: 'center' } },
    margin: { left: M, right: M },
  })
  despues()

  // ── 4. Planes de acción ──
  titulo('4. Planes de acción')
  const conPlan = inf.criterios.filter(c => {
    const res = resultadoDe(c.codigo)
    return res === 'no_cumple' || res === 'no_aplica'
  })
  if (!conPlan.length) {
    asegurar(6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text('No hay ítems que no cumplan ni que no apliquen.', M, y + 3)
    y += 8
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Numeral', 'Criterio', 'Valoración', 'Justificación', 'Plan de acción', 'Responsable', 'Fecha objetivo', 'Observaciones del plan']],
      body: conPlan.map(c => {
        const x = respuestaDe.get(c.codigo)
        const res = x?.resultado ?? null
        const sinPlan = res === 'no_cumple' && !(x?.plan_accion ?? '').trim()
        return [
          c.codigo,
          c.criterio,
          VALORACION[res ?? 'pendiente'],
          o(x?.justificacion),
          sinPlan ? 'Sin plan definido' : o(x?.plan_accion),
          o(x?.plan_responsable),
          x?.plan_fecha ? fechaLarga(x.plan_fecha) : '—',
          o(x?.plan_observaciones),
        ]
      }),
      headStyles: { fillColor: VERDE_OSCURO, textColor: 255 },
      styles: { fontSize: 7, cellPadding: 1.4, overflow: 'linebreak', valign: 'top' },
      columnStyles: { 0: { cellWidth: 16 } },
      margin: { left: M, right: M },
    })
    despues()
  }

  // Pie con la marca y la página, en todas las hojas.
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: p })
  }

  const slug = `${ev.titulo}-${ev.periodo}`.replace(/[^\w-]+/g, '_')
  doc.save(`autoevaluacion-${slug}.pdf`)
}
