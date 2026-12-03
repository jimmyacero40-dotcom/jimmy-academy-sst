/**
 * El informe de gerencia, en PowerPoint.
 *
 * Usa la plantilla institucional de AgroSafe —«AVANCE DE GESTIÓN»—: la portada
 * con la foto del cultivo y el logo en blanco, y las láminas de contenido en
 * blanco con el logo a color abajo a la derecha, en Century Gothic. Las
 * medidas y los tamaños de letra son los de la plantilla, no una aproximación.
 *
 * Sale editable a propósito: el profesional de SST retoca antes de presentar.
 *
 * Lo que aquí se escribe sale de los hechos, no de un relato semanal: cuántos
 * registros tiene el asunto, cuántos se cerraron y cuándo se movió por última
 * vez. Lo redactado a mano es la situación, lo que ha hecho SST y lo que se
 * necesita de gerencia.
 */

import {
  NIVELES, ESTADOS_ASUNTO, PRIORIDADES_ASUNTO, DIAS_QUIETO,
  alertasDe, ordenGerencial, ordenPorCodigo, topGerencial, dia,
  cerradoReciente, cerradoHace, historicoResuelto, DIAS_CIERRE_RECIENTE, movimientosDe,
  type Asunto,
} from '@/lib/radar-asuntos'

// Los colores de la marca, leídos de la plantilla.
const VERDE = '12382A'
const AZUL = '5C7FA8'
const VERDE_CLARO = '10B981'
const ROJO = 'DC2626'
const AMBAR = 'F59E0B'
const GRIS = '64748B'
const BLANCO = 'FFFFFF'
const TIPO = 'Century Gothic'

const COLOR_NIVEL: Record<string, string> = {
  decision: ROJO, apoyo: 'EA580C', seguimiento: 'EAB308', informativo: VERDE_CLARO,
}

/** Las imágenes de la plantilla, tal como vienen en el archivo original. */
async function imagen(ruta: string): Promise<string | null> {
  try {
    const r = await fetch(ruta)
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
 * Cuánto alto ocupa un texto, para que un bloque no se monte sobre el otro.
 *
 * PowerPoint no reacomoda nada: si a un recuadro se le dan 1,0 pulgadas y el
 * texto necesita 1,8, el sobrante se sale y aterriza encima del bloque de
 * abajo —que fue justo lo que pasó con la situación y la gestión de SST—. Se
 * estima cuántas líneas caben a lo ancho con ese tamaño de letra y se devuelve
 * el alto que de verdad necesita.
 */
function altoDe(texto: string, ancho: number, tamano: number): number {
  // Century Gothic es ancha: cada carácter mide cerca de 0,58 del tamaño.
  const porLinea = Math.max(10, Math.floor((ancho * 72) / (tamano * 0.58)))
  const lineas = texto.split('\n').reduce(
    (n, parrafo) => n + Math.max(1, Math.ceil(parrafo.length / porLinea)), 0)
  // Un 15 % de margen: PowerPoint corta por palabra completa, así que una
  // palabra larga al final del renglón se baja entera y gasta más líneas de
  // las que da la cuenta por caracteres. Quedarse corto aquí es volver a
  // montar un bloque sobre otro.
  return lineas * (tamano * 1.25) / 72 * 1.15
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
  pptx.layout = 'LAYOUT_16x9'          // 10 × 5.63 pulgadas, como la plantilla
  pptx.author = 'AgroSafe'
  pptx.company = empresa || 'AgroVenture Capital'
  pptx.title = 'Avance de gestión · Radar SST'

  const [foto, logoBlanco, marcaAgua, logoColor] = await Promise.all([
    imagen('/plantilla/portada.jpg'),
    imagen('/plantilla/agrosafe-blanco.png'),
    imagen('/plantilla/marca-agua.png'),
    imagen('/plantilla/agrosafe-color.jpg'),
  ])

  const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

  const vivos = asuntos.filter(a => a.estado !== 'cerrado')
  const cerrados = asuntos.filter(a => a.estado === 'cerrado')
  const porDecidir = vivos.filter(a => a.nivel === 'decision')
  const quietos = vivos.filter(a => (a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO)
  const criticos = vivos.filter(a => a.prioridad === 'inmediata')
  const conVencidas = vivos.filter(a => a.registros_vencidos > 0)

  /** Lo común de una lámina de contenido: fondo blanco y el logo a color. */
  function lamina(n: number) {
    const s = pptx.addSlide()
    s.background = { color: BLANCO }
    if (logoColor) s.addImage({ data: logoColor, x: 8.02, y: 4.64, w: 1.83, h: 0.91 })
    s.addText(`AVANCE DE GESTIÓN · ${(empresa || 'AGROVENTURE CAPITAL').toUpperCase()} · CORTE AL ${hoy.toUpperCase()}`,
      { x: 0.41, y: 5.2, w: 6.4, h: 0.25, fontSize: 8, color: GRIS, fontFace: TIPO })
    s.addText(String(n), { x: 7.1, y: 5.2, w: 0.7, h: 0.25, fontSize: 8, color: GRIS, align: 'right', fontFace: TIPO })
    return s
  }

  // ── 1. Portada, con las medidas exactas de la plantilla ──
  const portada = pptx.addSlide()
  portada.background = { color: VERDE }
  if (foto) portada.addImage({ data: foto, x: 0, y: 0, w: 10, h: 5.63 })
  if (marcaAgua) portada.addImage({ data: marcaAgua, x: 4.51, y: -1.28, w: 5.67, h: 4.97 })
  if (logoBlanco) portada.addImage({ data: logoBlanco, x: 6.63, y: 4.74, w: 2.83, h: 0.55 })

  portada.addText([
    { text: 'INFORME DE GESTIÓN · ', options: { fontSize: 11, color: BLANCO, fontFace: TIPO } },
    { text: 'AGROSAFE', options: { fontSize: 11, color: BLANCO, bold: true, fontFace: TIPO } },
  ], { x: 0.41, y: 1.4, w: 5.3, h: 0.3, fontFace: TIPO })

  portada.addText('AVANCE DE\nGESTIÓN',
    { x: 0.41, y: 1.75, w: 5.3, h: 1.5, fontSize: 40, color: BLANCO, bold: true,
      lineSpacingMultiple: 0.92, fontFace: TIPO })

  portada.addText(`RADAR SST · CORTE AL ${hoy.toUpperCase()}`,
    { x: 0.41, y: 3.3, w: 5.3, h: 0.3, fontSize: 12, color: BLANCO, bold: true, charSpacing: 1, fontFace: TIPO })
  portada.addText('Presentado a: Gerencia de Operaciones',
    { x: 0.41, y: 3.75, w: 5.3, h: 0.28, fontSize: 12, color: BLANCO, fontFace: TIPO })
  portada.addText('Preparado por el área de Seguridad y salud en el trabajo',
    { x: 0.41, y: 4.05, w: 5.3, h: 0.25, fontSize: 9, color: BLANCO, fontFace: TIPO })

  // ── 2. Resumen ejecutivo ──
  const resumen = lamina(2)
  resumen.addText('RESUMEN EJECUTIVO',
    { x: 0.41, y: 0.3, w: 6, h: 0.35, fontSize: 18, bold: true, color: VERDE, fontFace: TIPO })
  resumen.addText('Estado general de los asuntos de SST',
    { x: 0.41, y: 0.68, w: 6, h: 0.25, fontSize: 11, color: GRIS, fontFace: TIPO })

  const tarjetas: [number, string, string, string][] = [
    [vivos.length, 'Asuntos abiertos', `${cerrados.length} cerrados de ${asuntos.length}`, AZUL],
    [porDecidir.length, 'Esperando decisión', 'de Gerencia', ROJO],
    [quietos.length, `Sin movimiento ${DIAS_QUIETO}+ días`, 'medido por hechos', AMBAR],
    [criticos.length, 'Críticos abiertos', `${conVencidas.length} con acciones vencidas`, ROJO],
  ]
  tarjetas.forEach(([n, titulo, pieT, color], i) => {
    const x = 0.41 + i * 2.35
    resumen.addShape(pptx.ShapeType.roundRect, {
      x, y: 1.05, w: 2.15, h: 1.05, fill: { color: 'F4F7F5' }, line: { color: 'DDE4E0', width: 0.5 }, rectRadius: 0.06,
    })
    resumen.addText(String(n), { x: x + 0.12, y: 1.12, w: 1.9, h: 0.46, fontSize: 26, bold: true, color, fontFace: TIPO })
    resumen.addText(titulo, { x: x + 0.12, y: 1.6, w: 1.9, h: 0.18, fontSize: 9, bold: true, color: '1F2937', fontFace: TIPO })
    resumen.addText(pieT, { x: x + 0.12, y: 1.8, w: 1.9, h: 0.22, fontSize: 7.5, color: GRIS, fontFace: TIPO })
  })

  // Gráfico: qué espera cada asunto de gerencia
  const niveles = (Object.keys(NIVELES) as (keyof typeof NIVELES)[])
  resumen.addChart(pptx.ChartType.bar, [{
    name: 'Asuntos abiertos',
    labels: niveles.map(n => NIVELES[n].corto),
    values: niveles.map(n => vivos.filter(a => a.nivel === n).length),
  }], {
    x: 0.41, y: 2.3, w: 4.5, h: 2.5,
    barDir: 'col', chartColors: niveles.map(n => COLOR_NIVEL[n]),
    showValue: true, dataLabelFontSize: 10, dataLabelColor: '1F2937', dataLabelFontFace: TIPO,
    showLegend: false, catAxisLabelFontSize: 9, catAxisLabelFontFace: TIPO, valAxisHidden: true,
    title: 'Qué espera cada asunto de Gerencia', showTitle: true, titleFontSize: 11,
    titleColor: VERDE, titleFontFace: TIPO,
  })

  // Los que más llevan esperando
  const espera = porDecidir
    .filter(a => (a.dias_esperando ?? 0) > 0)
    .sort((a, b) => (b.dias_esperando ?? 0) - (a.dias_esperando ?? 0))
    .slice(0, 6)
  if (espera.length) {
    resumen.addChart(pptx.ChartType.bar, [{
      name: 'Días esperando',
      labels: espera.map(a => (a.codigo ?? '') + ' ' + a.titulo.slice(0, 26)),
      values: espera.map(a => a.dias_esperando ?? 0),
    }], {
      x: 5.05, y: 2.3, w: 4.55, h: 2.5,
      barDir: 'bar', chartColors: [ROJO],
      showValue: true, dataLabelFontSize: 9, dataLabelPosition: 'outEnd', dataLabelColor: '1F2937',
      dataLabelFontFace: TIPO,
      showLegend: false, catAxisLabelFontSize: 8, catAxisLabelFontFace: TIPO, valAxisHidden: true,
      title: 'Días esperando una decisión', showTitle: true, titleFontSize: 11,
      titleColor: VERDE, titleFontFace: TIPO,
    })
  }

  /* ── 3. Lo que Gerencia debe atender primero ──
   *
   * Veintidós temas no se atienden en un comité. Esta lámina responde «¿por
   * dónde empiezo?» y deja escrito el porqué de cada puesto, para que el
   * orden se pueda discutir en la reunión en vez de aceptarse a ciegas.
   */
  const top5 = topGerencial(asuntos, 5)
  if (top5.length) {
    const t = lamina(3)
    t.addText('LO QUE GERENCIA DEBE ATENDER PRIMERO',
      { x: 0.41, y: 0.3, w: 9, h: 0.35, fontSize: 18, bold: true, color: VERDE, fontFace: TIPO })
    t.addText(`Los cinco más urgentes de los ${vivos.length} asuntos abiertos`,
      { x: 0.41, y: 0.68, w: 9, h: 0.25, fontSize: 11, color: GRIS, fontFace: TIPO })

    top5.forEach(({ asunto: a, porque }, i) => {
      const y = 1.05 + i * 0.78
      const color = COLOR_NIVEL[a.nivel]
      t.addShape(pptx.ShapeType.roundRect, {
        x: 0.41, y, w: 9.18, h: 0.68,
        fill: { color: i === 0 ? 'FEF2F2' : 'F8FAF9' },
        line: { color: i === 0 ? ROJO : 'DDE4E0', width: i === 0 ? 1 : 0.5 }, rectRadius: 0.06,
      })
      t.addText(String(i + 1), {
        x: 0.52, y: y + 0.17, w: 0.34, h: 0.34, fontSize: 14, bold: true,
        color: i === 0 ? BLANCO : GRIS, fill: { color: i === 0 ? ROJO : 'E8EDEA' },
        align: 'center', valign: 'middle', fontFace: TIPO,
      })
      t.addText([
        { text: `${a.codigo}  `, options: { fontSize: 10, bold: true, color: GRIS, fontFace: TIPO } },
        { text: a.titulo, options: { fontSize: 11.5, bold: true, color: VERDE, fontFace: TIPO } },
      ], { x: 0.96, y: y + 0.07, w: 6.6, h: 0.26, fontFace: TIPO })
      t.addText(`Porque ${porque.join(', ')}.`,
        { x: 0.96, y: y + 0.33, w: 6.6, h: 0.3, fontSize: 9, color: '374151', fontFace: TIPO })
      t.addText(`${NIVELES[a.nivel].corto.toUpperCase()}
${a.responsable || 'Sin responsable'}`,
        { x: 7.7, y: y + 0.1, w: 1.8, h: 0.5, fontSize: 8.5, bold: true, color,
          align: 'right', valign: 'middle', fontFace: TIPO })
    })
  }

  // ── 4. Una lámina por asunto, en el orden en que se presentan ──
  /*
   * Quién se lleva lámina propia.
   *
   * Los abiertos, siempre. Y lo cerrado en los últimos siete días, porque que
   * algo se resolvió es la noticia de la semana y es el logro del área. Lo
   * cerrado hace más tiempo no desaparece: se va a la lámina de resueltos,
   * como constancia, sin quitarle el lugar a lo que sigue abierto.
   */
  const paraPresentar = [...asuntos].sort(ordenPorCodigo)
    .filter(a => a.estado !== 'cerrado' || cerradoReciente(a))

  paraPresentar.forEach((a, i) => {
    const s = lamina(i + (top5.length ? 4 : 3))
    const nivel = NIVELES[a.nivel]
    const color = COLOR_NIVEL[a.nivel]

    const reciencerrado = cerradoReciente(a)
    s.addText(reciencerrado
      ? `${a.codigo ?? ''} · RESUELTO ESTA SEMANA`
      : `${a.codigo ?? ''} · ${nivel.label.toUpperCase()}`,
      { x: 0.41, y: 0.28, w: 9.2, h: 0.25, fontSize: 10, bold: true,
        color: reciencerrado ? VERDE_CLARO : color, charSpacing: 1, fontFace: TIPO })
    s.addText(a.titulo,
      { x: 0.41, y: 0.55, w: 9.2, h: 0.5, fontSize: 17, bold: true, color: VERDE, fontFace: TIPO })

    // La cinta de estado: prioridad, estado y responsable.
    const cintas = [
      [PRIORIDADES_ASUNTO[a.prioridad].label.toUpperCase(), PRIORIDADES_ASUNTO[a.prioridad].color.replace('#', '')],
      [ESTADOS_ASUNTO[a.estado].label, ESTADOS_ASUNTO[a.estado].color.replace('#', '')],
      [a.responsable || 'SIN RESPONSABLE', GRIS],
    ] as [string, string][]
    cintas.forEach(([texto, c], k) => {
      s.addText(texto, {
        x: 0.41 + k * 2.4, y: 1.12, w: 2.3, h: 0.28, fontSize: 8.5, bold: true, color: c,
        fill: { color: 'F4F7F5' }, align: 'center', valign: 'middle', fontFace: TIPO,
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

    /*
     * Qué se movió, con nombre y apellido.
     *
     * «3 registros: 1 cerrado y 2 abiertos» no dice cuál se cerró ni con qué.
     * En el comité la pregunta que sigue es siempre esa, y si la respuesta hay
     * que buscarla en otra pantalla, el informe no sirvió de nada.
     */
    for (const m of movimientosDe(a, 30).slice(0, 3)) {
      hechos.push(`${m.numero} ${m.cerrado ? 'se cerró' : 'se movió'} el ${dia(m.fecha)}`
        + (m.que ? `: ${m.que.slice(0, 110)}` : '.'))
    }
    hechos.push(`Abierto hace ${a.dias_abierto ?? 0} días. Último movimiento: ${dia(a.ultimo_movimiento_real)}.`)
    if (a.registros_vencidos) {
      hechos.push(`${plural(a.registros_vencidos, 'acción pasada', 'acciones pasadas')} de su fecha comprometida.`)
    }

    /*
     * Los bloques de la izquierda se reparten el espacio que hay, medido.
     *
     * La situación y la gestión de SST son textos escritos a mano: unas veces
     * son dos renglones y otras son diez. Se calcula lo que ocupa cada uno y,
     * si entre los tres no caben, se baja la letra hasta que quepan. Más vale
     * leerlo un punto más pequeño que leerlo encima de lo de abajo.
     */
    const ANCHO = 5.5
    const ARRIBA = 1.55
    const ABAJO = 4.6                   // hasta donde llega antes del pie
    const ALTO_TITULO = 0.24
    const SEPARACION = 0.12

    const bloques: { titulo: string; texto?: string; vinetas?: string[] }[] = []
    if (a.situacion) bloques.push({ titulo: 'SITUACIÓN', texto: a.situacion })
    if (a.gestion_sst) bloques.push({ titulo: 'LO QUE HA HECHO SST', texto: a.gestion_sst })
    bloques.push({ titulo: 'LO QUE SE HA MOVIDO', vinetas: hechos })

    let tamano = 10.5
    let altos: number[] = []
    for (;;) {
      altos = bloques.map(b => altoDe(
        b.texto ?? (b.vinetas ?? []).join('\n'), ANCHO - (b.vinetas ? 0.25 : 0), tamano))
      const total = altos.reduce((t, h) => t + h, 0)
        + bloques.length * (ALTO_TITULO + SEPARACION)
      if (total <= ABAJO - ARRIBA || tamano <= 7) break
      tamano -= 0.5
    }

    let y = ARRIBA
    bloques.forEach((b, k) => {
      s.addText(b.titulo, {
        x: 0.41, y, w: ANCHO, h: ALTO_TITULO,
        fontSize: 9, bold: true, color: GRIS, charSpacing: 1, fontFace: TIPO,
      })
      const cuerpo = y + ALTO_TITULO
      if (b.vinetas) {
        s.addText(b.vinetas.map(h => ({ text: h, options: { bullet: true, fontSize: tamano, color: '374151' } })),
          { x: 0.41, y: cuerpo, w: ANCHO, h: altos[k], valign: 'top', fontFace: TIPO })
      } else {
        s.addText(b.texto!, {
          x: 0.41, y: cuerpo, w: ANCHO, h: altos[k],
          fontSize: tamano, color: '1F2937', valign: 'top', fontFace: TIPO,
        })
      }
      y = cuerpo + altos[k] + SEPARACION
    })

    // Lo que se le pide a gerencia, al lado y destacado. El recuadro también
    // se estira según lo que diga, sin pasarse de donde empieza el logo.
    // En lo que se acaba de cerrar, el recuadro no pide nada: cuenta cómo
    // quedó. Mantener ahí «requiere decisión» sobre un asunto resuelto es la
    // clase de descuido que le hace perder credibilidad al informe entero.
    const pedido = reciencerrado
      ? `Resuelto${cerradoHace(a) !== null ? ` hace ${cerradoHace(a)} días` : ''}.`
        + ` ${a.total_registros} ${a.total_registros === 1 ? 'registro' : 'registros'} de la Matriz,`
        + ` ${a.total_registros - a.registros_abiertos} cerrados.`
      : (a.decision_requerida || 'Sin requerimiento registrado.')
    const tamanoPedido = altoDe(pedido, 3.2, 10.5) > 2.0 ? 9 : 10.5
    const altoPedido = Math.min(2.6, Math.max(1.3, altoDe(pedido, 3.2, tamanoPedido) + 0.5))
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.1, y: 1.55, w: 3.5, h: altoPedido,
      fill: { color: reciencerrado ? 'ECFDF5' : 'FEF2F2' },
      line: { color: reciencerrado ? VERDE_CLARO : color, width: 1 }, rectRadius: 0.08,
    })
    s.addText(reciencerrado ? 'RESUELTO' : nivel.label.toUpperCase(),
      { x: 6.25, y: 1.63, w: 3.2, h: 0.22, fontSize: 9, bold: true,
        color: reciencerrado ? VERDE_CLARO : color, charSpacing: 1, fontFace: TIPO })
    s.addText(pedido, {
      x: 6.25, y: 1.87, w: 3.2, h: altoPedido - 0.4,
      fontSize: tamanoPedido, color: '1F2937', valign: 'top', fontFace: TIPO,
    })

    const alertas = alertasDe(a)
    if (alertas.length) {
      s.addText(alertas.map(x => x.label).join('   ·   '), {
        x: 6.1, y: 1.65 + altoPedido, w: 3.5, h: 0.5,
        fontSize: 8.5, bold: true, color: ROJO, align: 'center', valign: 'top', fontFace: TIPO,
      })
    }
  })

  /* ── Lo resuelto en el año ──
   *
   * No lleva una lámina por asunto: es constancia de lo trabajado, y lo que
   * gerencia necesita de cada uno es el título, quién lo sacó adelante,
   * cuándo se cerró y cómo quedó.
   *
   * Nada se corta. Un texto cortado con puntos suspensivos obliga a abrir la
   * plataforma para saber cómo terminó la frase, que es justo lo que esta
   * lámina venía a evitar. Se mide lo que ocupa cada fila y, cuando no cabe
   * más, sigue en la lámina siguiente.
   */
  const resueltos = historicoResuelto(asuntos)
  if (resueltos.length) {
    const ANCHOS = [0.72, 2.3, 1.2, 1.0, 3.96]
    const ARRIBA = 1.05
    const ABAJO = 4.55

    // Cómo quedó: la situación actual es la que cierra el tema. Si no está,
    // sirve lo que hizo SST, y si tampoco, al menos los registros.
    const comoQuedo = (a: typeof resueltos[number]) => {
      const t = (a.situacion || a.gestion_sst || '').replace(/\s+/g, ' ').trim()
      return t || `${a.total_registros} ${a.total_registros === 1 ? 'registro' : 'registros'} de la Matriz, cerrados.`
    }

    const encabezado = ['N.º', 'ASUNTO', 'RESPONSABLE', 'CERRADO EL', 'CÓMO QUEDÓ'].map(t => ({
      text: t, options: { bold: true, color: BLANCO, fill: { color: VERDE } },
    }))

    const todas = resueltos.map(a => {
      const texto = comoQuedo(a)
      // El alto lo manda la columna más exigente de la fila.
      const alto = Math.max(
        0.36,
        altoDe(texto, ANCHOS[4] - 0.2, 8) + 0.14,
        altoDe(a.titulo, ANCHOS[1] - 0.2, 8) + 0.14,
      )
      return {
        alto,
        celdas: [a.codigo ?? '', a.titulo, a.responsable ?? '—',
          dia(a.fecha_cierre ?? a.ultimo_movimiento_real), texto],
      }
    })

    // Se reparten en tantas láminas como hagan falta.
    const porLamina: (typeof todas)[] = []
    let actual: typeof todas = []
    let alto = 0.38                      // el encabezado de la tabla
    for (const fila of todas) {
      if (actual.length && ARRIBA + alto + fila.alto > ABAJO) {
        porLamina.push(actual); actual = []; alto = 0.38
      }
      actual.push(fila); alto += fila.alto
    }
    if (actual.length) porLamina.push(actual)

    porLamina.forEach((grupo, k) => {
      const h = lamina(paraPresentar.length + (top5.length ? 4 : 3) + k)
      h.addText('LO RESUELTO EN EL AÑO',
        { x: 0.41, y: 0.3, w: 9, h: 0.35, fontSize: 18, bold: true, color: VERDE, fontFace: TIPO })
      h.addText(`${resueltos.length} ${resueltos.length === 1 ? 'asunto cerrado' : 'asuntos cerrados'}`
        + ` en ${new Date().getFullYear()}, sin contar los de esta semana`
        + (porLamina.length > 1 ? ` · ${k + 1} de ${porLamina.length}` : ''),
        { x: 0.41, y: 0.68, w: 9, h: 0.25, fontSize: 11, color: GRIS, fontFace: TIPO })

      h.addTable([encabezado, ...grupo.map(f => f.celdas)], {
        x: 0.41, y: ARRIBA, w: 9.18, colW: ANCHOS,
        rowH: [0.38, ...grupo.map(f => f.alto)],
        fontSize: 8, fontFace: TIPO, border: { type: 'solid', color: 'DDE4E0', pt: 0.5 },
        valign: 'top', autoPage: false,
      })
    })
  }

  // ── 5. Cierre, como la plantilla ──
  const cierre = pptx.addSlide()
  cierre.background = { color: VERDE }
  if (marcaAgua) cierre.addImage({ data: marcaAgua, x: 4.51, y: -1.28, w: 5.67, h: 4.97 })
  cierre.addText('GRACIAS',
    { x: 0.41, y: 2.2, w: 6, h: 0.9, fontSize: 40, bold: true, color: BLANCO, fontFace: TIPO })
  cierre.addText('Seguridad y Salud en el Trabajo · AgroVenture Capital',
    { x: 0.41, y: 3.1, w: 6, h: 0.3, fontSize: 12, color: BLANCO, fontFace: TIPO })
  if (logoBlanco) cierre.addImage({ data: logoBlanco, x: 6.63, y: 4.74, w: 2.83, h: 0.55 })

  await pptx.writeFile({ fileName: `Avance_de_gestion_SST_${new Date().toISOString().slice(0, 10)}.pptx` })
}
