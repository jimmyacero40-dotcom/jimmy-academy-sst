/**
 * El informe de formación por rango de fechas, en PDF.
 *
 * Sale de lo mismo que se ve en la pestaña Informe: los indicadores del rango,
 * el resumen por mes y el detalle de cada formación impartida. Cobertura y
 * cohesión se explican al pie para que quien lo lea sepa cómo se calcularon.
 */

import type { InformeRango, Resumen } from '@/lib/plan-informe'
import { logoAgrosafe, encabezadoMarca, pieMarca } from '@/lib/pdf-marca'
import { DEFINICIONES, notaEvaluadosSinAprobar } from '@/lib/plan-informe-nota'

const VERDE_OSCURO: [number, number, number] = [15, 42, 32]

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)

/** Una fecha «AAAA-MM-DD» a mediodía, para que ninguna zona horaria la corra de día. */
function fechaCorta(d: string): string {
  const f = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d)
  return f.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', year: 'numeric' })
}

const RESPONSABLE: Record<string, string> = {
  lider_sst: 'Líder SST', analista_sst: 'Analista SST', recurso_externo: 'Recurso externo', eps: 'EPS', arl: 'ARL',
}

export async function exportarInformePDF(informe: InformeRango, nombrePlan: string) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 10
  const logo = await logoAgrosafe()

  const periodo = `${fechaCorta(informe.desde)} al ${fechaCorta(informe.hasta)}`
  let y = encabezadoMarca(doc, logo, {
    titulo: 'Informe de formación SST',
    subtitulo: `${nombrePlan} · Periodo ${periodo}`,
    anchoHoja: W,
    altoLogo: 11,
  })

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

  const encabezadoTabla = {
    headStyles: { fillColor: VERDE_OSCURO, textColor: 255 },
    styles: { fontSize: 8, cellPadding: 1.5 },
    margin: { left: M, right: M },
  }

  // ── 1. Indicadores del rango ──
  titulo('1. Indicadores del rango')
  const t = informe.total
  autoTable(doc, {
    startY: y,
    head: [['Formaciones', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión']],
    body: [[String(t.formaciones), String(t.programados), String(t.asistieron), pct(t.cobertura), String(t.evaluados), String(t.aprobados), pct(t.cohesion)]],
    ...encabezadoTabla,
    styles: { ...encabezadoTabla.styles, halign: 'center', fontSize: 10, cellPadding: 3 },
  })
  despues()

  // ── 2. Por mes ──
  const filaResumen = (nombre: string, r: Resumen) => [
    nombre, String(r.formaciones), String(r.programados), String(r.asistieron), pct(r.cobertura),
    String(r.evaluados), String(r.aprobados), pct(r.cohesion),
  ]
  titulo('2. Por mes')
  if (!informe.porMes.length) {
    asegurar(6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text('No hay formaciones impartidas en este rango.', M, y + 3)
    y += 8
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Mes', 'Formaciones', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión']],
      body: informe.porMes.map(m => filaResumen(m.nombre, m)),
      ...encabezadoTabla,
    })
    despues()
  }

  // ── 3. Formaciones impartidas ──
  titulo('3. Formaciones impartidas')
  if (!informe.formaciones.length) {
    asegurar(6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text('Ninguna formación tiene fecha dentro de este rango.', M, y + 3)
    y += 8
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Fecha', 'Formación', 'Población', 'Frecuencia', 'Responsable', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión']],
      body: informe.formaciones.map(f => [
        fechaCorta(f.fecha),
        f.actividad,
        f.poblacion,
        f.frecuencia,
        f.responsable ? (RESPONSABLE[f.responsable] ?? f.responsable) : '—',
        String(f.programados),
        String(f.asistieron),
        pct(f.cobertura),
        String(f.evaluados),
        String(f.aprobados),
        pct(f.cohesion),
      ]),
      ...encabezadoTabla,
      styles: { ...encabezadoTabla.styles, overflow: 'linebreak', valign: 'top' },
      columnStyles: { 1: { cellWidth: 60 } },
    })
    despues()
  }

  // ── Cómo se calcula ──
  asegurar(16)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...VERDE_OSCURO)
  doc.text('Cómo se calcula', M, y + 3)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(60, 60, 60)
  const sinAprobar = notaEvaluadosSinAprobar(informe.total.evaluados, informe.total.aprobados)
  const notas = [
    'Cobertura = personas que asistieron ÷ personas programadas. Asistió es la marca manual de asistencia o haber completado el curso en SSTudio.',
    ...DEFINICIONES,
    ...(sinAprobar ? [`Por qué no coinciden evaluados y aprobados: ${sinAprobar}`] : []),
    'Una formación es impartida cuando su fecha cae dentro del rango; las canceladas y postergadas no cuentan.',
  ]
  doc.text(notas, M, y + 7, { maxWidth: W - 2 * M })
  doc.setTextColor(0, 0, 0)

  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: p })
  }

  const slug = `${nombrePlan}-${informe.desde}-a-${informe.hasta}`.replace(/[^\w-]+/g, '_')
  doc.save(`informe-formacion-${slug}.pdf`)
}
