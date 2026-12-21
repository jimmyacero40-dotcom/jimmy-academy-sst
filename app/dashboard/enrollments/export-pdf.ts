/**
 * El informe de cumplimiento de capacitaciones, en PDF, para presentar.
 *
 * Sale de lo que la persona escoge en el armado del informe (capacitaciones y
 * trabajadores). Primero el cumplimiento de esa selección por capacitación; después
 * las listas: quiénes cumplieron y en qué día y hora, y quiénes faltan.
 */

import { logoAgrosafe, encabezadoMarca, pieMarca, barrasPDF } from '@/lib/pdf-marca'

export interface FilaInforme {
  nombre: string
  cedula: string
  area: string | null
  curso: string
  estado: 'pending' | 'in_progress' | 'completed' | 'expired'
  vence: string | null
  realizo: string | null
  puntaje: number | null
}

export interface OpcionesInforme {
  empresa: string
  /** Lo que se escogió, en palabras, para que el informe lo declare. */
  filtros: string
  /**
   * Qué listas salen abajo: las dos por separado, solo quienes cumplieron, o solo
   * quienes faltan. Los indicadores de arriba siempre cubren toda la selección.
   */
  modo: 'todos' | 'cumplieron' | 'faltan'
}

const ETIQUETA: Record<FilaInforme['estado'], string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Completado',
  expired: 'Vencido',
}

const pct = (parte: number, total: number) => (total ? Math.round((parte / total) * 100) : 0)

/** Una fecha suelta («2026-12-24») a mediodía, para que ninguna zona la corra de día. */
function diaCorto(d: string | null): string {
  if (!d) return '—'
  const f = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d)
  return f.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Día y hora en 24 horas, en la hora de Colombia. */
function diaYHora(ts: string | null): string {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('es-CO', {
    timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).replace(',', '')
}

export async function exportarTrazabilidadPDF(filas: FilaInforme[], o: OpcionesInforme) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const logo = await logoAgrosafe()

  const hoy = new Date().toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })
  const titulo = 'Informe de cumplimiento de capacitaciones'
  const subtitulo = `${o.empresa ? o.empresa + ' · ' : ''}Corte al ${hoy}`

  // Lo que ocupa el encabezado de cada hoja después de la primera.
  const cabeza = (p: number): number => (p > 1
    ? encabezadoMarca(doc, logo, { titulo, subtitulo: `Corte al ${hoy}`, anchoHoja: W, altoLogo: 8 })
    : 0)

  // ── Indicadores por capacitación de la selección (siempre toda la selección) ──
  const porCurso = new Map<string, { curso: string; total: number; hechas: number; enCurso: number; pendientes: number; vencidas: number }>()
  for (const f of filas) {
    const c = porCurso.get(f.curso) ?? { curso: f.curso, total: 0, hechas: 0, enCurso: 0, pendientes: 0, vencidas: 0 }
    c.total++
    if (f.estado === 'completed') c.hechas++
    else if (f.estado === 'in_progress') c.enCurso++
    else if (f.estado === 'expired') c.vencidas++
    else c.pendientes++
    porCurso.set(f.curso, c)
  }
  const cursos = [...porCurso.values()].sort((a, b) => a.curso.localeCompare(b.curso, 'es'))

  const hechas = filas.filter(f => f.estado === 'completed').length
  const personas = new Set(filas.map(f => f.cedula || f.nombre)).size

  let y = encabezadoMarca(doc, logo, { titulo, subtitulo, anchoHoja: W })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(60, 60, 60)
  const meta = [
    `${filas.length} matrículas`,
    `${personas} ${personas === 1 ? 'trabajador' : 'trabajadores'}`,
    `${hechas} cumplieron (${pct(hechas, filas.length)}%)`,
    `${filas.length - hechas} faltan`,
    o.filtros,
  ].filter(Boolean).join(' · ')
  doc.text(meta, 10, y)
  y += 6

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(15, 42, 32)
  doc.text('1. Cumplimiento por capacitación', 10, y)
  y += 3

  autoTable(doc, {
    head: [['Capacitación', 'Asignadas', 'Cumplieron', 'En curso', 'Pendientes', 'Vencidas', '% cumplimiento']],
    body: cursos.map(c => [
      c.curso, String(c.total), String(c.hechas), String(c.enCurso), String(c.pendientes), String(c.vencidas),
      `${pct(c.hechas, c.total)}%`,
    ]),
    startY: y,
    margin: { top: 24, left: 10, right: 10, bottom: 12 },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.6, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: [15, 42, 32], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 247, 245] },
    columnStyles: {
      0: { cellWidth: 117 }, 1: { cellWidth: 22, halign: 'right' }, 2: { cellWidth: 26, halign: 'right' },
      3: { cellWidth: 22, halign: 'right' }, 4: { cellWidth: 26, halign: 'right' }, 5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 23, halign: 'right' },
    },
    didDrawPage: (d: any) => { if (d.pageNumber > 1) cabeza(d.pageNumber) },
  })
  y = ((doc as any).lastAutoTable?.finalY ?? y) + 8

  // Barras: qué porcentaje de cada capacitación ya cumplió.
  const alturaBarras = 8 + cursos.length * 6 + 4
  if (y + alturaBarras > H - 16) {
    doc.addPage()
    y = cabeza(doc.getNumberOfPages()) || 26
  }
  y = barrasPDF(doc, {
    x: 10, y, ancho: W - 20,
    titulo: 'Porcentaje que ya cumplió, por capacitación',
    filas: cursos.map(c => ({ nombre: c.curso, valor: pct(c.hechas, c.total) })),
    color: [16, 109, 73],
  }) + 6

  // ── Listas por trabajador ───────────────────────────────────────────────
  const ordenar = (lista: FilaInforme[]) => [...lista].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es') || a.curso.localeCompare(b.curso, 'es'))
  const cumplieron = ordenar(filas.filter(f => f.estado === 'completed'))
  const faltan = ordenar(filas.filter(f => f.estado !== 'completed'))

  const lista = (encabezado: string, rows: FilaInforme[], marcarFaltantes: boolean) => {
    if (y + 30 > H - 16) {
      doc.addPage()
      y = cabeza(doc.getNumberOfPages()) || 26
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(15, 42, 32)
    doc.text(`${encabezado} (${rows.length})`, 10, y)
    y += 3
    if (!rows.length) {
      doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(90, 90, 90)
      doc.text('Ninguno en esta selección.', 10, y + 5)
      y += 12
      return
    }
    autoTable(doc, {
      head: [['Nº', 'Trabajador', 'Cédula', 'Área', 'Capacitación', 'Estado', 'Vence', 'Realizó (día y hora)', 'Puntaje']],
      body: rows.map((f, i) => [
        String(i + 1),
        f.nombre,
        f.cedula || '—',
        f.area || '—',
        f.curso,
        ETIQUETA[f.estado],
        diaCorto(f.vence),
        f.estado === 'completed' ? diaYHora(f.realizo) : '—',
        f.puntaje !== null ? `${f.puntaje}%` : '—',
      ]),
      startY: y,
      margin: { top: 24, left: 10, right: 10, bottom: 12 },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 1.4, overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: [15, 42, 32], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 247, 245] },
      columnStyles: {
        0: { cellWidth: 8 }, 1: { cellWidth: 56 }, 2: { cellWidth: 20 }, 3: { cellWidth: 28 },
        4: { cellWidth: 64 }, 5: { cellWidth: 20 }, 6: { cellWidth: 20 }, 7: { cellWidth: 30 }, 8: { cellWidth: 12, halign: 'right' },
      },
      // Lo que falta se marca en color, para que se vea en papel.
      didParseCell: (d: any) => {
        if (d.section !== 'body' || !marcarFaltantes) return
        const f = rows[d.row.index]
        if (f && d.column.index === 5) {
          d.cell.styles.textColor = f.estado === 'expired' ? [185, 28, 28] : [180, 83, 9]
          d.cell.styles.fontStyle = 'bold'
        }
      },
      didDrawPage: (d: any) => { if (d.pageNumber > 1) cabeza(d.pageNumber) },
    })
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 8
  }

  if (o.modo === 'todos') {
    lista('2. Quiénes ya cumplieron', cumplieron, false)
    lista('3. Quiénes faltan por cumplir', faltan, true)
  } else if (o.modo === 'cumplieron') {
    lista('2. Quiénes ya cumplieron', cumplieron, false)
  } else {
    lista('2. Quiénes faltan por cumplir', faltan, true)
  }

  // Pie y número de página en todas las hojas, al final, cuando ya se sabe cuántas son.
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: p })
  }

  const fecha = new Date().toISOString().slice(0, 10)
  doc.save(`Trazabilidad_${fecha}.pdf`)
}
