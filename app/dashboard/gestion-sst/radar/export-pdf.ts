/**
 * El Radar en PDF, para archivar y para quien lo quiera impreso.
 *
 * Mismo orden que en pantalla y que en el PowerPoint: primero lo que espera
 * una decisión, después lo que está quieto. Lo urgente va señalado en rojo
 * porque en papel no hay dónde hacer clic para enterarse.
 */

import { logoAgrosafe, encabezadoMarca, pieMarca, barrasPDF } from '@/lib/pdf-marca'
import {
  NIVELES, ESTADOS_ASUNTO, PRIORIDADES_ASUNTO, DIAS_QUIETO,
  alertasDe, ordenGerencial, dia, cerradoReciente, historicoResuelto,
  type Asunto, type Nivel,
} from '@/lib/radar-asuntos'

export async function exportarRadarPDF(asuntos: Asunto[], empresa = '') {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const logo = await logoAgrosafe()

  const vivos = asuntos.filter(a => a.estado !== 'cerrado')
  const cerrados = asuntos.filter(a => a.estado === 'cerrado')
  const porDecidir = vivos.filter(a => a.nivel === 'decision')
  const quietos = vivos.filter(a => (a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO)
  const criticos = vivos.filter(a => a.prioridad === 'inmediata')
  const conVencidas = vivos.filter(a => a.registros_vencidos > 0)

  const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
  let y = encabezadoMarca(doc, logo, {
    titulo: 'Radar de asuntos SST',
    subtitulo: `${empresa ? empresa + ' · ' : ''}Corte al ${hoy}`,
    anchoHoja: W,
  })

  const tarjetas: [string, string, [number, number, number]][] = [
    [String(vivos.length), 'Asuntos abiertos', [37, 99, 235]],
    [String(porDecidir.length), 'Esperando decisión de Gerencia', [220, 38, 38]],
    [String(quietos.length), `Sin movimiento ${DIAS_QUIETO}+ días`, [217, 119, 6]],
    [String(criticos.length), 'Críticos abiertos', [220, 38, 38]],
  ]
  const anchoT = (W - 20 - 9) / 4
  tarjetas.forEach(([valor, rotulo, color], i) => {
    const x = 10 + i * (anchoT + 3)
    doc.setDrawColor(222, 228, 225); doc.setLineWidth(0.3)
    doc.roundedRect(x, y, anchoT, 16, 2, 2, 'S')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(color[0], color[1], color[2])
    doc.text(valor, x + 4, y + 8)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(70, 70, 70)
    doc.text(rotulo, x + 4, y + 13)
  })
  y += 21

  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(60, 60, 60)
  doc.text(
    `${asuntos.length} asuntos en total · ${cerrados.length} cerrados · ${conVencidas.length} con acciones vencidas`,
    10, y)
  y += 5

  const mitad = (W - 20 - 8) / 2
  const niveles = Object.keys(NIVELES) as Nivel[]
  const finA = barrasPDF(doc, {
    x: 10, y, ancho: mitad, titulo: 'Qué espera cada asunto de Gerencia',
    filas: niveles.map(n => ({ nombre: NIVELES[n].corto, valor: vivos.filter(a => a.nivel === n).length })),
  })
  const finB = barrasPDF(doc, {
    x: 10 + mitad + 8, y, ancho: mitad, titulo: 'Días esperando una decisión', color: [220, 38, 38],
    filas: porDecidir
      .filter(a => (a.dias_esperando ?? 0) > 0)
      .sort((a, b) => (b.dias_esperando ?? 0) - (a.dias_esperando ?? 0))
      .slice(0, 6)
      .map(a => ({ nombre: `${a.codigo ?? ''} ${a.titulo}`.trim().slice(0, 34), valor: a.dias_esperando ?? 0 })),
  })
  y = Math.max(finA, finB) + 6

  // La tabla principal es de lo que sigue abierto. Lo resuelto va aparte: si
  // va revuelto, la mitad de los renglones son cosas que ya no hay que mirar.
  const lista = [...asuntos].filter(a => a.estado !== 'cerrado' || cerradoReciente(a))
    .sort(ordenGerencial)

  autoTable(doc, {
    head: [['Asunto', 'Nivel', 'Estado', 'Responsable', 'Abierto', 'Sin mover', 'Registros', 'Qué se necesita de Gerencia']],
    body: lista.map(a => [
      `${a.codigo ?? ''} ${a.titulo}`.trim(),
      NIVELES[a.nivel].corto,
      ESTADOS_ASUNTO[a.estado].label,
      a.responsable ?? 'Sin asignar',
      `${a.dias_abierto ?? 0} d`,
      a.estado === 'cerrado' ? '—' : `${a.dias_sin_movimiento ?? 0} d`,
      `${a.total_registros - a.registros_abiertos}/${a.total_registros}`
        + (a.registros_vencidos ? ` · ${a.registros_vencidos} venc.` : ''),
      (a.decision_requerida ?? '').slice(0, 120),
    ]),
    startY: y,
    margin: { top: 24, left: 10, right: 10, bottom: 12 },
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: [15, 42, 32], textColor: 255, fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: [244, 247, 245] },
    columnStyles: {
      0: { cellWidth: 60 }, 1: { cellWidth: 20 }, 2: { cellWidth: 34 }, 3: { cellWidth: 28 },
      4: { cellWidth: 15 }, 5: { cellWidth: 17 }, 6: { cellWidth: 24 }, 7: { cellWidth: 64 },
    },
    // Lo que grita, en rojo: en papel no hay dónde hacer clic para enterarse.
    didParseCell: (datos: any) => {
      if (datos.section !== 'body') return
      const a = lista[datos.row.index]
      if (a && alertasDe(a).some(x => x.color === '#DC2626' || x.color === '#EF4444')) {
        datos.cell.styles.textColor = [185, 28, 28]
      }
    },
    didDrawPage: (datos: any) => {
      if (datos.pageNumber > 1) {
        encabezadoMarca(doc, logo, {
          titulo: 'Radar de asuntos SST', subtitulo: `Corte al ${hoy}`, anchoHoja: W, altoLogo: 8,
        })
      }
      pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: datos.pageNumber })
    },
  })

  // Lo resuelto en el año, como constancia y en una tabla corta.
  const resueltos = historicoResuelto(asuntos)
  if (resueltos.length) {
    const desde = (doc as any).lastAutoTable?.finalY ?? y
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(15, 42, 32)
    doc.text(`Lo resuelto en ${new Date().getFullYear()} · ${resueltos.length} asuntos`, 10, desde + 6)
    autoTable(doc, {
      head: [['Asunto', 'Responsable', 'Cerrado el', 'Cómo quedó']],
      body: resueltos.map(a => [
        `${a.codigo ?? ''} ${a.titulo}`.trim(),
        a.responsable ?? 'Sin asignar',
        dia(a.fecha_cierre ?? a.ultimo_movimiento_real),
        // Cómo quedó, completo: autoTable parte el texto en renglones, así
        // que no hay por qué cortarlo con puntos suspensivos.
        (a.situacion || a.gestion_sst || '').replace(/\s+/g, ' ').trim()
          || `${a.total_registros} registros de la Matriz, cerrados`,
      ]),
      startY: desde + 9,
      margin: { top: 24, left: 10, right: 10, bottom: 12 },
      theme: 'grid',
      // Una fila no se parte entre dos páginas: partida, la primera hoja
      // termina con un pedazo de frase sin asunto al lado.
      rowPageBreak: 'avoid',
      styles: { fontSize: 7, cellPadding: 1.5, overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: [16, 185, 129], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      alternateRowStyles: { fillColor: [244, 250, 247] },
      columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: 45 }, 2: { cellWidth: 45 }, 3: { cellWidth: 62 } },
      didDrawPage: (datos: any) => {
        if (datos.pageNumber > 1) {
          encabezadoMarca(doc, logo, {
            titulo: 'Radar de asuntos SST', subtitulo: `Corte al ${hoy}`, anchoHoja: W, altoLogo: 8,
          })
        }
        pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: datos.pageNumber })
      },
    })
  }

  doc.save(`radar_asuntos_${new Date().toISOString().slice(0, 10)}.pdf`)
}
