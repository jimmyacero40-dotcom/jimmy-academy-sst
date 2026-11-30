/**
 * El informe del Radar para gerencia.
 *
 * Primero los números y los gráficos, después la lista de lo vencido. Quien
 * lo recibe quiere saber si vamos bien o mal y a quién preguntarle; el detalle
 * de cada acción está en la plataforma.
 */

import { logoAgrosafe, encabezadoMarca, pieMarca, barrasPDF } from '@/lib/pdf-marca'
import {
  ESTADOS, NOMBRE_ORIGEN, TRAMOS, tramoDe, diasAbierta, estaVencida,
  diasDeVencida, venceEstaSemana, type AccionRadar,
} from '@/lib/radar'

const dia = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export async function exportarRadarPDF(acciones: AccionRadar[], empresa = '') {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const logo = await logoAgrosafe()

  const pendientes = acciones.filter(a => a.estado !== 'cerrada')
  const vencidas = pendientes.filter(estaVencida)
  const cerradas = acciones.filter(a => a.estado === 'cerrada')
  const sinResponsable = pendientes.filter(a => !a.responsable_nombre)
  const sinPlazo = pendientes.filter(a => !a.fecha_compromiso)
  const porVencer = pendientes.filter(venceEstaSemana)

  const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
  let y = encabezadoMarca(doc, logo, {
    titulo: 'Radar de acciones de mejora',
    subtitulo: `${empresa ? empresa + ' · ' : ''}Corte al ${hoy}`,
    anchoHoja: W,
  })

  // ── Los cuatro números ──
  const tarjetas: [string, string, [number, number, number]][] = [
    [String(pendientes.length), 'Pendientes', [37, 99, 235]],
    [String(vencidas.length), 'Vencidas', [220, 38, 38]],
    [String(sinResponsable.length), 'Sin responsable', [217, 119, 6]],
    [String(cerradas.length), 'Cerradas', [16, 185, 129]],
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
    `${acciones.length} acciones en total · ${sinPlazo.length} sin fecha comprometida · `
    + `${porVencer.length} vencen esta semana`,
    10, y)
  y += 5

  // ── Dos gráficos: cuánto llevan y de quién son ──
  const porTramo = TRAMOS.map(t => ({
    nombre: t.label,
    valor: pendientes.filter(a => tramoDe(diasAbierta(a)) === t.label).length,
  }))
  const porResp = (() => {
    const m = new Map<string, number>()
    for (const a of pendientes) m.set(a.responsable_nombre ?? 'Sin asignar', (m.get(a.responsable_nombre ?? 'Sin asignar') ?? 0) + 1)
    return [...m.entries()].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor).slice(0, 8)
  })()

  const mitad = (W - 20 - 8) / 2
  const finA = barrasPDF(doc, { x: 10, y, ancho: mitad, titulo: 'Cuánto llevan esperando', filas: porTramo, color: [217, 119, 6] })
  const finB = barrasPDF(doc, { x: 10 + mitad + 8, y, ancho: mitad, titulo: 'Pendientes por responsable', filas: porResp })
  y = Math.max(finA, finB) + 6

  // ── Lo que hay que mirar: lo vencido y lo más viejo ──
  const paraLaTabla = [...pendientes]
    .sort((a, b) => {
      const va = estaVencida(a) ? 1 : 0, vb = estaVencida(b) ? 1 : 0
      if (va !== vb) return vb - va
      return diasAbierta(b) - diasAbierta(a)
    })

  autoTable(doc, {
    head: [['Acción', 'Origen', 'Responsable', 'Detectada', 'Lleva', 'Compromiso', 'Estado']],
    body: paraLaTabla.map(a => [
      a.titulo.slice(0, 90),
      a.fuente === 'reportal' ? 'RePortal' : NOMBRE_ORIGEN(a.origen),
      a.responsable_nombre ?? 'Sin asignar',
      dia(a.fecha_deteccion),
      `${diasAbierta(a)} d`,
      a.fecha_compromiso
        ? dia(a.fecha_compromiso) + (estaVencida(a) ? ` (${diasDeVencida(a)} d tarde)` : '')
        : 'sin plazo',
      ESTADOS[a.estado].label,
    ]),
    startY: y,
    margin: { top: 24, left: 10, right: 10, bottom: 12 },
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, overflow: 'ellipsize', valign: 'middle' },
    headStyles: { fillColor: [15, 42, 32], textColor: 255, fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: [244, 247, 245] },
    columnStyles: {
      0: { cellWidth: 86 }, 1: { cellWidth: 38 }, 2: { cellWidth: 42 },
      3: { cellWidth: 24 }, 4: { cellWidth: 14 }, 5: { cellWidth: 36 }, 6: { cellWidth: 22 },
    },
    // Lo vencido se señala en la propia fila: en un informe impreso no hay
    // dónde hacer clic para enterarse.
    didParseCell: (datos: any) => {
      if (datos.section !== 'body') return
      const a = paraLaTabla[datos.row.index]
      if (a && estaVencida(a)) datos.cell.styles.textColor = [185, 28, 28]
    },
    didDrawPage: (datos: any) => {
      if (datos.pageNumber > 1) {
        encabezadoMarca(doc, logo, {
          titulo: 'Radar de acciones de mejora',
          subtitulo: `Corte al ${hoy}`, anchoHoja: W, altoLogo: 8,
        })
      }
      pieMarca(doc, { anchoHoja: W, altoHoja: H, pagina: datos.pageNumber })
    },
  })

  doc.save(`radar_acciones_${new Date().toISOString().slice(0, 10)}.pdf`)
}
