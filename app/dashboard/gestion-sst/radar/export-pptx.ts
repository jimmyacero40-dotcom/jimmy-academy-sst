/**
 * El informe de gerencia, en PowerPoint.
 *
 * Sigue la plantilla con la que Talento Humano presenta el avance semanal:
 * portada, resumen ejecutivo con cifras y gráfico, y una lámina por asunto con
 * su avance. Sale editable a propósito —el profesional de SST retoca antes de
 * presentar—, y por eso es .pptx y no una imagen.
 *
 * Lo que aquí se escribe sale de los hechos, no de un relato semanal: cuántos
 * registros tiene el asunto, cuántos se cerraron y cuándo se movió por última
 * vez. Lo único redactado a mano es qué se necesita de gerencia.
 */

import {
  NIVELES, ESTADOS_ASUNTO, PRIORIDADES_ASUNTO, DIAS_QUIETO,
  alertasDe, ordenGerencial, dia,
  type Asunto,
} from '@/lib/radar-asuntos'

const VERDE = '0F2A20'
const VERDE_CLARO = '10B981'
const ROJO = 'DC2626'
const AMBAR = 'F59E0B'
const GRIS = '64748B'
const BLANCO = 'FFFFFF'

const COLOR_NIVEL: Record<string, string> = {
  decision: ROJO, apoyo: 'EA580C', seguimiento: 'EAB308', informativo: VERDE_CLARO,
}

/** El logo, para la portada y el pie. */
async function logo(): Promise<string | null> {
  try {
    const r = await fetch('/images/agrosafe-pdf.jpg')
    if (!r.ok) return null
    const b = await r.blob()
    return await new Promise(ok => {
      const fr = new FileReader()
      fr.onload = () => ok(String(fr.result))
      fr.readAsDataURL(b)
    })
  } catch { return null }
}

/**
 * La librería se carga como archivo suelto, no empaquetada.
 *
 * La versión moderna del paquete trae ramas para Node —leer archivos, hacer
 * peticiones— que en el navegador no se usan pero que el empaquetador intenta
 * resolver y se cae. La versión de navegador viene lista en `public/vendor`.
 */
async function cargarLibreria(): Promise<any> {
  const w = window as any
  if (w.PptxGenJS) return w.PptxGenJS
  await new Promise<void>((ok, mal) => {
    const s = document.createElement('script')
    s.src = '/vendor/pptxgen.bundle.js'
    s.onload = () => ok()
    s.onerror = () => mal(new Error('No se pudo cargar el generador de PowerPoint'))
    document.head.appendChild(s)
  })
  if (!w.PptxGenJS) throw new Error('No se pudo cargar el generador de PowerPoint')
  return w.PptxGenJS
}

export async function exportarRadarPPTX(asuntos: Asunto[], empresa = '') {
  const PptxGenJS = await cargarLibreria()
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'          // 10 × 5.63 pulgadas
  pptx.author = 'AgroSafe'
  pptx.company = empresa || 'AgroVenture Capital'
  pptx.title = 'Radar SST · Avance de gestión'

  const marca = await logo()
  const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

  const vivos = asuntos.filter(a => a.estado !== 'cerrado')
  const cerrados = asuntos.filter(a => a.estado === 'cerrado')
  const porDecidir = vivos.filter(a => a.nivel === 'decision')
  const quietos = vivos.filter(a => (a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO)
  const criticos = vivos.filter(a => a.prioridad === 'inmediata')
  const conVencidas = vivos.filter(a => a.registros_vencidos > 0)

  const pie = (s: any, n: number) => {
    s.addText(`RADAR SST · ${empresa || 'AGROVENTURE CAPITAL'} · CORTE AL ${hoy.toUpperCase()}`,
      { x: 0.4, y: 5.15, w: 8.2, h: 0.3, fontSize: 8, color: GRIS, fontFace: 'Arial' })
    s.addText(String(n), { x: 9.1, y: 5.15, w: 0.5, h: 0.3, fontSize: 8, color: GRIS, align: 'right', fontFace: 'Arial' })
  }

  // ── 1. Portada ──
  const portada = pptx.addSlide()
  portada.background = { color: VERDE }
  if (marca) portada.addImage({ data: marca, x: 0.5, y: 0.45, w: 2.2, h: 0.74 })
  portada.addText('INFORME DE GESTIÓN · SEGURIDAD Y SALUD EN EL TRABAJO',
    { x: 0.5, y: 1.7, w: 9, h: 0.3, fontSize: 11, color: '9DBFB0', bold: true, charSpacing: 2, fontFace: 'Arial' })
  portada.addText('RADAR DE\nASUNTOS SST',
    { x: 0.5, y: 2.05, w: 9, h: 1.5, fontSize: 40, color: BLANCO, bold: true, lineSpacingMultiple: 0.9, fontFace: 'Arial' })
  portada.addText(`Corte al ${hoy}`,
    { x: 0.5, y: 3.6, w: 9, h: 0.3, fontSize: 14, color: BLANCO, fontFace: 'Arial' })
  portada.addText('Presentado a: Gerencia   ·   Preparado por el área de SST',
    { x: 0.5, y: 4.6, w: 9, h: 0.3, fontSize: 10, color: '9DBFB0', fontFace: 'Arial' })

  // ── 2. Resumen ejecutivo ──
  const resumen = pptx.addSlide()
  resumen.addText('RESUMEN EJECUTIVO',
    { x: 0.4, y: 0.3, w: 6, h: 0.35, fontSize: 18, bold: true, color: VERDE, fontFace: 'Arial' })
  resumen.addText('Estado general de los asuntos de SST',
    { x: 0.4, y: 0.68, w: 6, h: 0.25, fontSize: 11, color: GRIS, fontFace: 'Arial' })

  const tarjetas: [number, string, string, string][] = [
    [vivos.length, 'Asuntos abiertos', `${cerrados.length} cerrados de ${asuntos.length}`, '2563EB'],
    [porDecidir.length, 'Esperando decisión', 'de Gerencia', ROJO],
    [quietos.length, `Sin movimiento ${DIAS_QUIETO}+ días`, 'medido por hechos', AMBAR],
    [criticos.length, 'Críticos abiertos', `${conVencidas.length} con acciones vencidas`, ROJO],
  ]
  tarjetas.forEach(([n, titulo, pieT, color], i) => {
    const x = 0.4 + i * 2.35
    resumen.addShape(pptx.ShapeType.roundRect, {
      x, y: 1.05, w: 2.15, h: 1.05, fill: { color: 'F4F7F5' }, line: { color: 'DDE4E0', width: 0.5 }, rectRadius: 0.06,
    })
    resumen.addText(String(n), { x: x + 0.12, y: 1.12, w: 1.9, h: 0.5, fontSize: 26, bold: true, color, fontFace: 'Arial' })
    resumen.addText(titulo, { x: x + 0.12, y: 1.58, w: 1.9, h: 0.22, fontSize: 9.5, bold: true, color: '1F2937', fontFace: 'Arial' })
    resumen.addText(pieT, { x: x + 0.12, y: 1.78, w: 1.9, h: 0.22, fontSize: 8, color: GRIS, fontFace: 'Arial' })
  })

  // Gráfico: qué espera cada asunto de gerencia
  const niveles = (Object.keys(NIVELES) as (keyof typeof NIVELES)[])
  resumen.addChart(pptx.ChartType.bar, [{
    name: 'Asuntos abiertos',
    labels: niveles.map(n => NIVELES[n].corto),
    values: niveles.map(n => vivos.filter(a => a.nivel === n).length),
  }], {
    x: 0.4, y: 2.3, w: 4.6, h: 2.6,
    barDir: 'col', chartColors: niveles.map(n => COLOR_NIVEL[n]),
    showValue: true, dataLabelFontSize: 10, dataLabelColor: '1F2937',
    showLegend: false, catAxisLabelFontSize: 9, valAxisHidden: true,
    title: 'Qué espera cada asunto de Gerencia', showTitle: true, titleFontSize: 11, titleColor: VERDE,
  })

  // Los que más llevan esperando
  const espera = porDecidir
    .filter(a => (a.dias_esperando ?? 0) > 0)
    .sort((a, b) => (b.dias_esperando ?? 0) - (a.dias_esperando ?? 0))
    .slice(0, 6)
  if (espera.length) {
    resumen.addChart(pptx.ChartType.bar, [{
      name: 'Días esperando',
      labels: espera.map(a => (a.codigo ?? '') + ' ' + a.titulo.slice(0, 28)),
      values: espera.map(a => a.dias_esperando ?? 0),
    }], {
      x: 5.1, y: 2.3, w: 4.5, h: 2.6,
      barDir: 'bar', chartColors: [ROJO],
      showValue: true, dataLabelFontSize: 9, dataLabelPosition: 'outEnd', dataLabelColor: '1F2937',
      showLegend: false, catAxisLabelFontSize: 8, valAxisHidden: true,
      title: 'Días esperando una decisión', showTitle: true, titleFontSize: 11, titleColor: VERDE,
    })
  }
  pie(resumen, 2)

  // ── 3. Una lámina por asunto, en el orden en que se presentan ──
  const paraPresentar = [...asuntos].sort(ordenGerencial)
    .filter(a => a.estado !== 'cerrado' || (a.dias_sin_movimiento ?? 99) < 30)

  paraPresentar.forEach((a, i) => {
    const s = pptx.addSlide()
    const nivel = NIVELES[a.nivel]
    const color = COLOR_NIVEL[a.nivel]

    s.addText(`${a.codigo ?? ''} · ${nivel.label.toUpperCase()}`,
      { x: 0.4, y: 0.28, w: 9.2, h: 0.25, fontSize: 10, bold: true, color, charSpacing: 1, fontFace: 'Arial' })
    s.addText(a.titulo,
      { x: 0.4, y: 0.55, w: 9.2, h: 0.5, fontSize: 19, bold: true, color: VERDE, fontFace: 'Arial' })

    // La cinta de estado: prioridad, estado y responsable.
    const cintas = [
      [PRIORIDADES_ASUNTO[a.prioridad].label.toUpperCase(), PRIORIDADES_ASUNTO[a.prioridad].color.replace('#', '')],
      [ESTADOS_ASUNTO[a.estado].label, ESTADOS_ASUNTO[a.estado].color.replace('#', '')],
      [a.responsable || 'SIN RESPONSABLE', GRIS],
    ] as [string, string][]
    cintas.forEach(([texto, c], k) => {
      s.addText(texto, {
        x: 0.4 + k * 2.4, y: 1.1, w: 2.3, h: 0.28, fontSize: 9, bold: true, color: c,
        fill: { color: 'F4F7F5' }, align: 'center', valign: 'middle', fontFace: 'Arial',
      })
    })

    // Lo que pasó: salido de los registros, no de un relato.
    // Lo de «uno» y «varios» se escribe bien: un informe que dice «1 acciones»
    // se lee como que lo armó una máquina sin cuidado.
    const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

    const hechos: string[] = []
    const cerradosAqui = a.total_registros - a.registros_abiertos
    if (a.total_registros) {
      hechos.push(`${plural(a.total_registros, 'registro', 'registros')} de la Matriz de Mejoras: `
        + `${plural(cerradosAqui, 'cerrado', 'cerrados')} y ${plural(a.registros_abiertos, 'abierto', 'abiertos')}.`)
    }
    if (a.reportes.length) hechos.push(`${plural(a.reportes.length, 'reporte', 'reportes')} de RePortal asociados.`)
    hechos.push(`Abierto hace ${a.dias_abierto ?? 0} días. Último movimiento: ${dia(a.ultimo_movimiento_real)}.`)
    if (a.registros_vencidos) {
      hechos.push(`${plural(a.registros_vencidos, 'acción pasada', 'acciones pasadas')} de su fecha comprometida.`)
    }

    // La situación solo se escribe si alguien la escribió: repetir abajo lo
    // mismo que dicen los hechos llena la lámina sin decir nada nuevo.
    let y = 1.55
    if (a.situacion) {
      s.addText('SITUACIÓN', { x: 0.4, y, w: 5.6, h: 0.22, fontSize: 9, bold: true, color: GRIS, charSpacing: 1, fontFace: 'Arial' })
      s.addText(a.situacion,
        { x: 0.4, y: y + 0.23, w: 5.6, h: 1.0, fontSize: 10.5, color: '1F2937', valign: 'top', fontFace: 'Arial' })
      y += 1.3
    }

    /*
     * Lo que ha hecho SST.
     *
     * Sin esto, un asunto abierto hace 89 días parece abandonado. La verdad
     * suele ser que SST ya verificó, cotizó, registró y solicitó, y lo que
     * falta es la decisión que se pide al lado. Es la lámina donde eso se
     * sustenta, no se defiende de palabra en la reunión.
     */
    if (a.gestion_sst) {
      s.addText('LO QUE HA HECHO SST', { x: 0.4, y, w: 5.6, h: 0.22, fontSize: 9, bold: true, color: GRIS, charSpacing: 1, fontFace: 'Arial' })
      s.addText(a.gestion_sst,
        { x: 0.4, y: y + 0.23, w: 5.6, h: 1.0, fontSize: 10.5, color: '1F2937', valign: 'top', fontFace: 'Arial' })
      y += 1.3
    }

    const yHechos = y
    s.addText('LO QUE SE HA MOVIDO', { x: 0.4, y: yHechos, w: 5.6, h: 0.22, fontSize: 9, bold: true, color: GRIS, charSpacing: 1, fontFace: 'Arial' })
    s.addText(hechos.map(h => ({ text: h, options: { bullet: true, fontSize: 10, color: '374151' } })),
      { x: 0.4, y: yHechos + 0.23, w: 5.6, h: Math.max(0.8, 4.15 - yHechos), valign: 'top', fontFace: 'Arial' })

    // Lo que se le pide a gerencia, al lado y destacado.
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.2, y: 1.55, w: 3.4, h: 2.2, fill: { color: 'FEF2F2' }, line: { color, width: 1 }, rectRadius: 0.08,
    })
    s.addText(nivel.label.toUpperCase(),
      { x: 6.35, y: 1.65, w: 3.1, h: 0.25, fontSize: 9, bold: true, color, charSpacing: 1, fontFace: 'Arial' })
    s.addText(a.decision_requerida || 'Sin requerimiento registrado.',
      { x: 6.35, y: 1.92, w: 3.1, h: 1.7, fontSize: 10.5, color: '1F2937', valign: 'top', fontFace: 'Arial' })

    const alertas = alertasDe(a)
    if (alertas.length) {
      s.addText(alertas.map(x => x.label).join('   ·   '),
        { x: 6.2, y: 3.85, w: 3.4, h: 0.3, fontSize: 9, bold: true, color: ROJO, align: 'center', fontFace: 'Arial' })
    }

    pie(s, i + 3)
  })

  await pptx.writeFile({ fileName: `Radar_SST_${new Date().toISOString().slice(0, 10)}.pptx` })
}
