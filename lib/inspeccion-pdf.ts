/**
 * El formato AVC-FR20 de inspección a extintores, tal cual.
 *
 * No es «un PDF parecido»: es la misma cuadrícula. Los anchos de columna en
 * caracteres y los altos de fila en puntos salieron del propio Excel, y aquí
 * se escalan para que toda la hoja —las 13 filas de extintores, el dibujo, las
 * observaciones y la firma— quepa en una página carta horizontal. Escalar en
 * vez de reacomodar es lo que hace que el impreso y el de la plataforma se
 * puedan poner uno al lado del otro.
 *
 * Si entran más de 13 extintores se abre otra hoja completa, con su encabezado
 * otra vez, igual que cuando se acaban los renglones del formato en papel.
 *
 * Los colores también salieron del Excel celda por celda: el verde #1B3D29 de
 * las bandas de rótulo y el crema #EFE693 del encabezado de la tabla.
 *
 * Sirve para cualquier formato de la casa, no solo el FR20: el esqueleto de la
 * hoja es el mismo en todos, y lo que cambia —las columnas de identificación,
 * los grupos de criterios, el dibujo del pie— sale del formato guardado.
 */

import {
  criteriosDe, contar, contarTodo, lugarDe, sinUsar, PERIODICIDADES_FORMATO,
  type Formato, type Inspeccion, type ItemInspeccion, type ColumnaElemento,
} from '@/lib/inspecciones'

/** De «#1B3D29» a lo que jsPDF entiende. */
const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const C = {
  verde: rgb('#1B3D29'),
  crema: rgb('#EFE693'),
  rojo: rgb('#FF0000'),
  blanco: [255, 255, 255] as [number, number, number],
  negro: [0, 0, 0] as [number, number, number],
  oscuro: [20, 26, 33] as [number, number, number],
  gris: [110, 116, 122] as [number, number, number],
  verdeOk: [16, 120, 80] as [number, number, number],
  ambar: [190, 130, 0] as [number, number, number],
}

// Carta horizontal y un margen chico: la hoja de cálculo es ancha.
const W = 279.4, H = 215.9, M = 5.5

/** El grueso de los bordes, como en la hoja: unos van finos y otros gruesos. */
const FINO = 0.17, GRUESO = 0.5

/**
 * El alto de cada fila del Excel, en puntos.
 *
 * Son los del archivo, no inventados. Se escalan todos por igual para que la
 * hoja entera entre en la página sin que se desarme la proporción.
 */
const FILAS = {
  titulo: 61, rotuloDoc: 38, valorDoc: 29,
  respiro: 11,
  datos1: 44, datos2: 44,
  indicaciones: 21, bandas: 21, criterios: 120,
  elemento: 46,
  respiro2: 4,
  observaciones: 230,
  blanco: 98,
  antesFirma: 15,
  firma: 30,
}

/**
 * Los altos de la hoja transpuesta, en puntos, del Excel del AVC-FR42.
 *
 * Las filas de arriba son las mismas de siempre —título, control del
 * documento, fecha y periodicidad, indicaciones—. Lo que cambia es de la
 * cabecera de la tabla para abajo: cada botiquín tiene su propia cabecera
 * con el lugar donde está, y los criterios bajan por la izquierda.
 */
const FILAS_T = {
  titulo: 54, rotuloDoc: 23, valorDoc: 23, respiro: 9,
  datos1: 34, datos2: 37, indicaciones: 30,
  // La cabecera de cada elemento: su número, dónde está y el valor.
  elementoTitulo: 15, lugarRotulo: 15, lugarValor: 27,
  // Y la de las marcas: CALIFICACIÓN sobre CUMPLE / NO CUMPLE / N.A.
  calificacion: 15, marcas: 27,
  // El alto de un renglón de criterio. Los de ubicación son más altos
  // porque las preguntas son largas; los del contenido caben en uno.
  criterioAlto: 47, criterioBajo: 30,
  // El rótulo «ELEMENTO» que encabeza el bloque del contenido.
  grupoCabecera: 29,
  observaciones: 196, firma: 44,
}

/**
 * Los anchos de la hoja transpuesta, en caracteres del Excel.
 *
 * A es el rótulo del grupo, girado; B el número; C y D el texto del aspecto.
 * Lo que queda se reparte entre los elementos, y dentro de cada uno van las
 * tres casillas de calificación y la de observaciones.
 */
const COLS_T = { rotulo: 5.1, numero: 9.8, aspecto: 31.6, porElemento: 44.67 }

/** Cuántos extintores caben en una hoja, como renglones hay en el papel. */
/** Los renglones que trae la hoja cuando el formato no lo dice. */
const POR_HOJA_POR_DEFECTO = 13

/**
 * Lo que las fuentes de serie del PDF saben dibujar.
 *
 * jsPDF usa helvetica con la tabla de Windows, que no tiene subíndices: el
 * «₂» de CO₂ salía como una coma —«C O,»— en la hoja impresa. En pantalla se
 * sigue viendo CO₂, que es como se escribe; esto es solo para el papel.
 */
function soloLoQueDibuja(s: string): string {
  const cambios: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '⁰': '0', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '→': '->', '✓': 'OK', '≥': '>=', '≤': '<=', '×': 'x', '›': '-',
  }
  return String(s ?? '').replace(/[₀-₉⁰⁴-⁹→✓≥≤×›]/g, ch => cambios[ch] ?? ch)
}

/** La imagen como data URL, que es lo que jsPDF sabe meter. */
async function comoDato(src: string | null | undefined): Promise<string | null> {
  if (!src) return null
  try {
    if (src.startsWith('data:')) return src
    const r = await fetch(src)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise(ok => {
      const fr = new FileReader()
      fr.onload = () => ok(String(fr.result))
      fr.onerror = () => ok(null as any)
      fr.readAsDataURL(blob)
    })
  } catch { return null }
}

/** Cuánto mide una imagen, para meterla sin deformarla. */
async function medidas(dato: string | null): Promise<{ w: number; h: number } | null> {
  if (!dato) return null
  try {
    return await new Promise(ok => {
      const i = new Image()
      i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight })
      i.onerror = () => ok(null)
      i.src = dato
    })
  } catch { return null }
}

const ddmmaaaa = (iso: string | null | undefined) => {
  if (!iso) return ''
  const [a, m, d] = String(iso).slice(0, 10).split('-')
  return d && m && a ? `${d}/${m}/${a}` : String(iso)
}

const formatoDe = (dato: string) => /^data:image\/png/i.test(dato) ? 'PNG' : 'JPEG'

export async function exportarInspeccion(
  inspeccion: Inspeccion,
  empresa = 'AgroVenture Capital',
  logo?: string | null,
) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })

  const formato = (inspeccion.formato ?? {}) as Formato
  const criterios = criteriosDe({ grupos: formato.grupos ?? [] })
  const items = inspeccion.items ?? []
  const grupos = (formato.grupos ?? []).filter(g => g.criterios.length)
  // Los renglones que trae impresa la hoja de ESTE formato. Lo que sobre va
  // en blanco; lo que no quepa abre hoja nueva con su encabezado.
  const POR_HOJA = Math.max(1, Number(formato.filas_elemento) || POR_HOJA_POR_DEFECTO)

  const [fotoLogo, fotoFirma, fotoPie] = await Promise.all([
    comoDato(logo), comoDato(inspeccion.firma), comoDato(formato.pie_imagen),
  ])
  const [medLogo, medFirma, medPie] = await Promise.all([
    medidas(fotoLogo), medidas(fotoFirma), medidas(fotoPie),
  ])

  // ── La cuadrícula ───────────────────────────────────────────────────
  // Los anchos vienen en caracteres de Excel y los altos en puntos; se
  // escalan para que la hoja entera entre en la página.
  const bandas = (formato.columnas_elemento ?? []).filter(b => b.columnas?.length)
  const colsIdent: ColumnaElemento[] = bandas.flatMap(b => b.columnas)
  const anchoCol = (c: ColumnaElemento) => c.ancho ?? 20
  const ANCHO_CRITERIO = 8.3

  /** La hoja del FR42: los criterios bajan y los elementos van en columnas. */
  const transpuesta = formato.orientacion === 'elementos-en-columnas'

  // Cuántos renglones de criterio lleva la hoja transpuesta, y de qué alto.
  // Los de la primera banda son preguntas largas y van más altos; los del
  // resto —la dotación del botiquín— caben en un renglón bajo.
  const altoDeCriterio = (iGrupo: number) =>
    iGrupo === 0 ? FILAS_T.criterioAlto : FILAS_T.criterioBajo
  // La hoja transpuesta reparte sus bloques en caras: cada cara lleva uno,
  // así que la que manda para el alto es la más larga.
  const ptDeLaCara = (i: number) =>
    (grupos[i]?.criterios.length ?? 0) * altoDeCriterio(i)
    + (i > 0 ? FILAS_T.grupoCabecera : 0)
  const ptCriteriosT = Math.max(1, ...grupos.map((_, i) => ptDeLaCara(i)))

  const totalChars = transpuesta
    ? COLS_T.rotulo + COLS_T.numero + COLS_T.aspecto + POR_HOJA * COLS_T.porElemento
    : colsIdent.reduce((s, c) => s + anchoCol(c), 0) + criterios.length * ANCHO_CRITERIO
  const totalPt = transpuesta
    ? FILAS_T.titulo + FILAS_T.rotuloDoc + FILAS_T.valorDoc + FILAS_T.respiro
      + FILAS_T.datos1 + FILAS_T.datos2 + FILAS_T.indicaciones
      + FILAS_T.elementoTitulo + FILAS_T.lugarRotulo + FILAS_T.lugarValor
      + FILAS_T.calificacion + FILAS_T.marcas
      + ptCriteriosT + FILAS_T.observaciones + FILAS_T.firma
    : FILAS.titulo + FILAS.rotuloDoc + FILAS.valorDoc + FILAS.respiro
    + FILAS.datos1 + FILAS.datos2
    + FILAS.indicaciones + FILAS.bandas + FILAS.criterios
    + POR_HOJA * FILAS.elemento
    + FILAS.respiro2 + FILAS.observaciones + FILAS.blanco
    + FILAS.antesFirma + FILAS.firma

  /** De caracteres de Excel a milímetros. */
  const ex = (chars: number) => chars * ((W - M * 2) / totalChars)
  /** De puntos de Excel a milímetros. */
  const pt = (puntos: number) => puntos * ((H - M * 2) / totalPt)

  // Los bordes de columna, acumulados, en milímetros.
  const bordeX: number[] = [M]
  for (const c of colsIdent) bordeX.push(bordeX[bordeX.length - 1] + ex(anchoCol(c)))
  const xIdentFin = bordeX[bordeX.length - 1]
  const anchoCriterio = ex(ANCHO_CRITERIO)
  const DER = transpuesta ? W - M : xIdentFin + criterios.length * anchoCriterio
  const xCriterio = (i: number) => xIdentFin + i * anchoCriterio

  // ── Los cortes de la hoja transpuesta ──
  const xRotuloT = M + ex(COLS_T.rotulo)
  const xNumeroT = xRotuloT + ex(COLS_T.numero)
  const xAspectoT = xNumeroT + ex(COLS_T.aspecto)
  const anchoElemT = ex(COLS_T.porElemento)
  /** Dónde empieza la columna del elemento n de la hoja. */
  const xElemT = (n: number) => xAspectoT + n * anchoElemT
  // Dentro de un elemento: tres casillas de calificación y la de
  // observaciones, como en el Excel.
  const anchoMarcaT = anchoElemT * 0.2
  const xObsT = (n: number) => xElemT(n) + anchoMarcaT * 3
  /**
   * Los cortes del bloque de insumos dentro de la columna de un elemento:
   * cantidad, fecha de vencimiento y las dos casillas del estado. Son los
   * del Excel: E, F:G, H e I de cada botiquín.
   */
  const cortesInv = (n: number): [number, number, number, number] => {
    const x = xElemT(n), w = anchoElemT
    return [x, x + w * 0.2, x + w * 0.6, x + w * 0.8]
  }
  /**
   * Un corte del encabezado, como fracción del ancho de la hoja.
   *
   * Las fracciones salieron de dividir los cortes del Excel —63.1, 103.6,
   * 319.7…— por el ancho total de esa hoja, 319.7 caracteres. Así la
   * proporción es la del formato y el último corte cae exactamente en el
   * borde derecho, sin importar qué anchos traiga el formato guardado.
   */
  const fx = (fraccion: number) => M + (W - M * 2) * fraccion
  /** De caracteres de Excel a una posición absoluta, por proporción. */
  const cx = (chars: number) => fx(chars / 319.7)

  // ── Pintar ──────────────────────────────────────────────────────────
  type Opc = {
    bold?: boolean; size?: number
    fondo?: [number, number, number]
    color?: [number, number, number]
    alinear?: 'left' | 'center' | 'right'
    grueso?: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean }
    sinBorde?: boolean
  }

  const celda = (x: number, y: number, w: number, h: number, s: string, o: Opc = {}) => {
    if (o.fondo) { doc.setFillColor(...o.fondo); doc.rect(x, y, w, h, 'F') }
    if (!o.sinBorde) {
      doc.setDrawColor(...C.negro)
      // Primero los cuatro lados finos, y encima los que van gruesos.
      doc.setLineWidth(FINO); doc.rect(x, y, w, h, 'S')
      const g = o.grueso
      if (g) {
        doc.setLineWidth(GRUESO)
        if (g.top) doc.line(x, y, x + w, y)
        if (g.bottom) doc.line(x, y + h, x + w, y + h)
        if (g.left) doc.line(x, y, x, y + h)
        if (g.right) doc.line(x + w, y, x + w, y + h)
      }
    }
    if (!s) return
    const tam = o.size ?? 6.5
    doc.setFontSize(tam)
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
    doc.setTextColor(...(o.color ?? C.oscuro))
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), w - 2)
    const alto = lineas.length * tam * 0.36
    const al = o.alinear ?? 'center'
    const px = al === 'left' ? x + 1.3 : al === 'right' ? x + w - 1.3 : x + w / 2
    doc.text(lineas, px, y + h / 2 - alto / 2 + tam * 0.33, { align: al })
  }

  /** Un rótulo verde con su letra blanca, centrado, como los de la hoja. */
  const rotulo = (x: number, y: number, w: number, h: number, s: string, o: Opc = {}) =>
    celda(x, y, w, h, s, {
      bold: true, size: 5.8, fondo: C.verde, color: C.blanco, alinear: 'center', ...o,
    })

  /** El nombre de un criterio, girado 90° porque la columna es angosta. */
  const celdaGirada = (x: number, y: number, w: number, h: number, s: string,
                       o: Opc = {}) => {
    doc.setFillColor(...C.crema); doc.rect(x, y, w, h, 'F')
    doc.setDrawColor(...C.negro); doc.setLineWidth(FINO); doc.rect(x, y, w, h, 'S')
    if (o.grueso) {
      doc.setLineWidth(GRUESO)
      if (o.grueso.left) doc.line(x, y, x, y + h)
      if (o.grueso.right) doc.line(x + w, y, x + w, y + h)
      if (o.grueso.bottom) doc.line(x, y + h, x + w, y + h)
    }
    const tam = 5
    doc.setFontSize(tam)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...C.oscuro)
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), h - 2.5).slice(0, 3)
    lineas.forEach((l: string, i: number) => {
      doc.text(l, x + w / 2 + (i - (lineas.length - 1) / 2) * 1.9, y + h - 1.3,
        { angle: 90 })
    })
  }

  /** Una imagen metida en una caja, sin deformarla. */
  const imagen = (
    dato: string | null, med: { w: number; h: number } | null,
    x: number, y: number, w: number, h: number,
  ) => {
    if (!dato) return
    const prop = med ? med.w / med.h : 1
    let dw = w, dh = w / prop
    if (dh > h) { dh = h; dw = h * prop }
    try { doc.addImage(dato, formatoDe(dato), x + (w - dw) / 2, y + (h - dh) / 2, dw, dh) }
    catch { /* si no entra, la casilla queda vacía y la hoja sale igual */ }
  }

  /** El valor de una columna para un elemento: del recurso o de sus datos. */
  const valorDe = (it: ItemInspeccion, clave: string): string => {
    if (clave === 'codigo') return it.codigo ?? ''
    if (clave === 'ubicacion') {
      return [it.sitio_nombre, it.ubicacion].filter(Boolean).join(' - ')
    }
    if (clave === 'vence_at') return ddmmaaaa((it as any).vence_at)
    const v = (it.datos ?? {})[clave]
    if (v === undefined || v === null || v === '') return ''
    return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? ddmmaaaa(String(v)) : String(v)
  }

  // ── El encabezado de la hoja, que se repite en cada página ──────────
  const encabezado = (): number => {
    let y = M
    const hTit = pt(FILAS.titulo), hRot = pt(FILAS.rotuloDoc), hVal = pt(FILAS.valorDoc)
    const hLogo = hTit + hRot + hVal

    // En la hoja transpuesta el logo abarca las tres primeras columnas,
    // como en su Excel; en las otras, la primera de identificación.
    const xLogoFin = transpuesta ? xNumeroT + ex(15.8) : bordeX[1]
    const wLogo = xLogoFin - M
    celda(M, y, wLogo, hLogo, fotoLogo ? '' : empresa,
      { bold: true, size: 7, grueso: { top: true, left: true, bottom: true } })
    imagen(fotoLogo, medLogo, M + 2, y + 2, wLogo - 4, hLogo - 4)

    celda(xLogoFin, y, DER - xLogoFin, hTit,
      (formato.nombre ?? 'Inspección').toUpperCase(),
      { bold: true, size: 12, grueso: { top: true, right: true } })

    // Los cinco rótulos del control del documento, con los cortes de la hoja.
    const cortes = [xLogoFin, cx(63.1), cx(103.6), cx(153.0), cx(228.4), DER]
    const docFilas: [string, string][] = [
      ['Versión', formato.version ?? '1'],
      ['Código', formato.codigo ?? ''],
      ['Área', 'SST'],
      // «Fecha elaboración», no «Fecha responsable»: dice cuándo se elaboró el
      // formato, no nada de quien inspecciona.
      ['Fecha elaboración', ddmmaaaa(formato.fecha_responsable)],
      ['Fecha de Revisión', ddmmaaaa(formato.fecha_revision)],
    ]
    docFilas.forEach(([r, v], i) => {
      const x = cortes[i], w = cortes[i + 1] - x
      const ultima = i === docFilas.length - 1
      celda(x, y + hTit, w, hRot, r, { bold: true, size: 7.5, grueso: { right: ultima } })
      celda(x, y + hTit + hRot, w, hVal, v,
        { size: 7.5, grueso: { bottom: true, right: ultima } })
    })
    y += hLogo + pt(FILAS.respiro)

    // ── Fecha, lugar, hora, responsables y periodicidad ───────────────
    const h1 = pt(FILAS.datos1), h2 = pt(FILAS.datos2)
    const yFila2 = y + h1
    const xPer = cx(253.3)
    const par = (
      c0: number, c1: number, c2: number, y0: number, h: number,
      rot: string, valor: string, izq = false,
    ) => {
      const abajo = y0 === yFila2
      rotulo(cx(c0), y0, cx(c1) - cx(c0), h, rot,
        { grueso: { left: izq, top: !abajo, bottom: abajo } })
      celda(cx(c1), y0, cx(c2) - cx(c1), h, valor,
        { size: 7.5, alinear: 'center', grueso: { top: !abajo, bottom: abajo } })
    }

    par(0, 63.1, 103.6, y, h1, 'FECHA DE LA INSPECCIÓN', ddmmaaaa(inspeccion.fecha), true)
    par(103.6, 127.4, 172.2, y, h1, 'LUGAR', lugarDe(inspeccion))
    par(172.2, 203.5, 253.3, y, h1, 'HORA INSPECCIÓN', inspeccion.hora ?? '')
    par(0, 63.1, 103.6, yFila2, h2, 'RESPONSABLE DE LA INSPECCIÓN',
      inspeccion.responsable_nombre ?? '', true)
    par(103.6, 127.4, 172.2, yFila2, h2, 'CARGO', inspeccion.responsable_cargo ?? '')
    par(172.2, 203.5, 253.3, yFila2, h2, 'RESPONSABLE DEL LUGAR',
      inspeccion.responsable_lugar ?? '')

    // La periodicidad: el rótulo a lo alto de las dos filas y las cuatro
    // opciones con su casilla, la X en rojo donde va.
    rotulo(xPer, y, cx(269.9) - xPer, h1 + h2, 'PERIODICIDAD DE INSPECCIÓN',
      { size: 4.3, grueso: { left: true, top: true, bottom: true } })
    PERIODICIDADES_FORMATO.forEach((o, i) => {
      const fila = i % 2, col = Math.floor(i / 2)
      const c0 = col === 0 ? 269.9 : 294.8
      const c1 = col === 0 ? 286.5 : 311.4
      const c2 = col === 0 ? 294.8 : 319.7
      const yy = fila === 0 ? y : yFila2
      const h = fila === 0 ? h1 : h2
      const bordes = { top: fila === 0, bottom: fila === 1 }
      rotulo(cx(c0), yy, cx(c1) - cx(c0), h, o.nombre.toUpperCase(),
        { size: 5, grueso: bordes })
      celda(cx(c1), yy, cx(c2) - cx(c1), h, inspeccion.periodicidad === o.id ? 'X' : '',
        { bold: true, size: 9, color: C.rojo, grueso: { ...bordes, right: col === 1 } })
    })
    y += h1 + h2

    // La hoja transpuesta arma su propia cabecera de tabla: la de aquí es de
    // criterios en columnas, y dibujarla encima tapaba el cuerpo.
    if (transpuesta) {
      celda(M, y, DER - M, pt(FILAS_T.indicaciones),
        'Indicaciones: ' + (formato.indicaciones ?? ''),
        { size: 5.2, alinear: 'left',
          grueso: { left: true, right: true, top: true, bottom: true } })
      return y + pt(FILAS_T.indicaciones)
    }

    // ── El encabezado de la tabla ─────────────────────────────────────
    const hInd = pt(FILAS.indicaciones), hBan = pt(FILAS.bandas)
    const hCrit = pt(FILAS.criterios)
    const altoEnc = hInd + hBan + hCrit

    let n = 0
    for (const banda of bandas) {
      const x0 = bordeX[n], x1 = bordeX[n + banda.columnas.length]
      if (banda.titulo) {
        celda(x0, y, x1 - x0, hInd + hBan, banda.titulo,
          { bold: true, size: 6.5, fondo: C.crema, grueso: { top: true, left: true } })
        banda.columnas.forEach((col, k) => {
          celda(bordeX[n + k], y + hInd + hBan, bordeX[n + k + 1] - bordeX[n + k], hCrit,
            col.etiqueta.toUpperCase(),
            { bold: true, size: 5.7, fondo: C.crema,
              grueso: { bottom: true, right: k === banda.columnas.length - 1 } })
        })
      } else {
        banda.columnas.forEach((col, k) => {
          celda(bordeX[n + k], y, bordeX[n + k + 1] - bordeX[n + k], altoEnc,
            col.etiqueta.toUpperCase(),
            { bold: true, size: 5.7, fondo: C.crema,
              grueso: { top: true, bottom: true, left: k === 0 } })
        })
      }
      n += banda.columnas.length
    }

    // Las indicaciones van arriba a la derecha, sobre las columnas de los
    // criterios: en la hoja no son una franja aparte.
    celda(xIdentFin, y, DER - xIdentFin, hInd,
      formato.indicaciones ? 'Indicaciones: ' + formato.indicaciones : '',
      { size: 6, grueso: { top: true, left: true, right: true } })

    let indice = 0
    for (const g of grupos) {
      const nCr = g.criterios.length
      rotulo(xCriterio(indice), y + hInd, anchoCriterio * nCr, hBan,
        g.titulo.toUpperCase(),
        { size: 6, grueso: { left: true, right: indice + nCr === criterios.length } })
      g.criterios.forEach((cr, k) => {
        celdaGirada(xCriterio(indice + k), y + hInd + hBan, anchoCriterio, hCrit,
          cr.titulo,
          { grueso: { bottom: true, left: k === 0,
                      right: indice + k === criterios.length - 1 } })
      })
      indice += nCr
    }
    return y + altoEnc
  }

  // ── El pie: el dibujo, las observaciones y la firma ─────────────────
  const pie = (yDesde: number, ultima: boolean, conFirma = true) => {
    let y = yDesde + (transpuesta ? 0 : pt(FILAS.respiro2))

    // La hoja transpuesta mide su pie desde abajo: la firma necesita unos
    // nueve milímetros para la raya, el rótulo y el nombre, y su banda en el
    // Excel es más angosta que eso. Cuadrándola por puntos caía fuera del
    // papel y no se dibujaba. Las observaciones llenan lo que quede.
    const ALTO_FIRMA = conFirma ? 9.5 : 0
    const hObs = transpuesta
      ? Math.max(12, H - M - ALTO_FIRMA - y)
      : pt(FILAS.observaciones)

    // El dibujo va en su casilla, chiquito, como en el formato: es parte de
    // la hoja, y es lo que mira el que inspecciona cuando no sabe si eso que
    // está viendo es el anillo o el precinto.
    const xObs = fotoPie ? cx(63.1) : M
    if (fotoPie) {
      celda(M, y, xObs - M, hObs, '', { grueso: { top: true, left: true, bottom: true } })
      imagen(fotoPie, medPie, M + 1.5, y + 1.5, xObs - M - 3, hObs - 3)
    }

    celda(xObs, y, DER - xObs, hObs, '',
      { grueso: { top: true, right: true, bottom: true, left: !fotoPie } })
    celda(xObs, y, DER - xObs, 4.6, 'Observaciones adicionales',
      { bold: true, size: 7, alinear: 'left', sinBorde: true })

    if (ultima) {
      const cuenta = contarTodo(items, criterios)
      const pct = cuenta.cumplimiento
      const lineas: string[] = []
      for (const it of items) {
        const h = String(it.hallazgo ?? '').trim()
        if (!h) continue
        const p = contar(it.respuestas, criterios)
        lineas.push(`${it.codigo ?? ''}: ${h}`
          + (p.nc ? ` (${p.nc} criterio${p.nc > 1 ? 's' : ''} en NC)` : ''))
      }
      if (String(inspeccion.observaciones ?? '').trim()) {
        lineas.push(String(inspeccion.observaciones).trim())
      }

      // El resultado no está en el formato en papel, así que va dentro de las
      // observaciones: mide la inspección sin alterarle la hoja.
      doc.setFontSize(7); doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(pct === null ? C.gris
        : pct >= 90 ? C.verdeOk : pct >= 70 ? C.ambar : C.rojo))
      doc.text(soloLoQueDibuja(
        `RESULTADO: ${pct === null ? 'sin calificar' : pct + '% de cumplimiento'}`
        + ` - ${items.filter(x => !sinUsar(x, criterios)).length} elemento(s) - C ${cuenta.c} - NC ${cuenta.nc}`
        + ` - NA ${cuenta.na} (el NA no entra en la cuenta)`),
        xObs + 1.5, y + 8.4)

      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.oscuro)
      doc.text(
        doc.splitTextToSize(
          soloLoQueDibuja(lineas.length ? lineas.join('\n') : 'Sin hallazgos.'),
          DER - xObs - 3).slice(0, 6),
        xObs + 1.5, y + 12.4)

      doc.setFontSize(5.8); doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(inspeccion.estado === 'cerrada' ? C.verdeOk : C.rojo))
      doc.text(soloLoQueDibuja(
        `${inspeccion.consecutivo ?? ''} - `
        + (inspeccion.estado === 'cerrada'
          ? `Cerrada el ${ddmmaaaa(String(inspeccion.cerrada_at ?? '').slice(0, 10))}`
          : 'BORRADOR, todavía no está cerrada')),
        DER - 1.5, y + hObs - 1.8, { align: 'right' })
    }

    if (!conFirma) return

    // ── La firma, donde la pone el formato: de la columna E a la S ────
    // El blanco entre las observaciones y la raya de la firma. En la hoja
    // transpuesta ese espacio es la fila de la firma y nada más.
    const hAntesFirma = transpuesta
      ? ALTO_FIRMA * 0.42
      : pt(FILAS.blanco) + pt(FILAS.antesFirma)
    y += hObs + hAntesFirma
    const x0 = cx(103.6), x1 = cx(228.4)
    if (fotoFirma) {
      // La rúbrica usa el blanco que el formato deja encima de la raya. Con
      // el alto de la fila de la firma salía del tamaño de una uña.
      const alto = Math.min(13, hAntesFirma * 0.8)
      imagen(fotoFirma, medFirma, x0, y - alto - 0.8, x1 - x0, alto)
    }
    doc.setDrawColor(...C.negro); doc.setLineWidth(0.5)
    doc.line(x0, y, x1, y)
    doc.setFontSize(9.5); doc.setFont('helvetica', 'bold')
    doc.setTextColor(...C.negro)
    doc.text('FIRMA DE QUIEN REALIZA LA INSPECCIÓN', (x0 + x1) / 2, y + 4.4,
      { align: 'center' })
    // Quien firma puede no ser quien recorrió: si se escogió una rúbrica, el
    // nombre que va debajo de la raya es el de esa rúbrica.
    const quienFirma = inspeccion.firma_nombre ?? inspeccion.responsable_nombre
    const cargoFirma = inspeccion.firma_nombre
      ? inspeccion.firma_cargo
      : inspeccion.responsable_cargo
    if (quienFirma) {
      doc.setFontSize(6.8); doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.gris)
      doc.text(soloLoQueDibuja([quienFirma, cargoFirma].filter(Boolean).join(' - ')),
        (x0 + x1) / 2, y + 8, { align: 'center' })
    }
  }

  /**
   * El cuerpo de la hoja transpuesta.
   *
   * Cada elemento —un botiquín— tiene su propia columna, con el lugar donde
   * está arriba y, debajo, las tres casillas de calificación y la de
   * observaciones. Los criterios bajan por la izquierda, numerados, con el
   * rótulo del grupo girado en el borde.
   *
   * La observación de cada criterio va en blanco a propósito: en la hoja se
   * escribe a mano al lado de lo que no cumplió. Lo que quien inspecciona
   * escribió en la plataforma sale completo en las observaciones del pie.
   */
  /**
   * El cuerpo de la hoja transpuesta, una cara a la vez.
   *
   * El formato de botiquines trae dos bloques que no caben cómodos en la
   * misma cara: los aspectos de ubicación y el contenido. Van en caras
   * aparte —la A y la B— para que la hoja se lea y se escriba, que es de lo
   * que sirve un formato en papel.
   */
  /**
   * Cerrar con una línea un espacio que no se usó.
   *
   * Es lo mismo que se hace en el registro de asistencia y lo mismo que se
   * hace en papel: si la hoja trae tres espacios de botiquín y solo se
   * inspeccionaron dos, el tercero se raya para que nadie lo llene después.
   * Solo se cierra cuando la inspección ya se cerró: mientras es borrador el
   * espacio sigue sirviendo.
   */
  const sellar = (x: number, y: number, w: number, h: number) => {
    if (inspeccion.estado !== 'cerrada') return
    doc.setDrawColor(70, 70, 70); doc.setLineWidth(0.5)
    doc.line(x, y, x + w, y + h)
    doc.line(x, y + h, x + w, y)
  }

  /** Si este espacio de la hoja quedó sin usar. */
  const noSeUso = (it: ItemInspeccion | undefined) =>
    !it || sinUsar(it, criterios)

  const cuerpoTranspuesto = (
    yDesde: number, deLaHoja: ItemInspeccion[], cara: number,
  ): number => {
    const g = grupos[cara]
    const deInventario = g?.respuesta === 'inventario'
    const hTit = pt(FILAS_T.elementoTitulo), hRot = pt(FILAS_T.lugarRotulo)
    const hVal = pt(FILAS_T.lugarValor), hCal = pt(FILAS_T.calificacion)
    const hMar = pt(FILAS_T.marcas)
    const altoCabecera = hTit + hRot + hVal + (deInventario ? 0 : hCal + hMar)
    const wObs = anchoElemT - anchoMarcaT * 3
    const comoLlamarlos = (formato.tipo_recurso ?? 'elemento').toUpperCase()

    let y = yDesde

    // Las dos columnas fijas de la izquierda, que valen para toda la tabla.
    celda(xRotuloT, y, xNumeroT - xRotuloT, altoCabecera, 'N°',
      { bold: true, size: 6, fondo: C.crema, grueso: { top: true } })
    celda(xNumeroT, y, xAspectoT - xNumeroT, altoCabecera, 'ASPECTO A EVALUAR',
      { bold: true, size: 7, fondo: C.crema, grueso: { top: true, right: true } })

    // La cabecera de cada elemento.
    for (let n = 0; n < POR_HOJA; n++) {
      const it = deLaHoja[n]
      const x = xElemT(n), w = anchoElemT
      const ultimo = n === POR_HOJA - 1
      rotulo(x, y, w, hTit, `${comoLlamarlos} N°${n + 1}`,
        { size: 6.5, grueso: { top: true, left: true, right: ultimo } })
      rotulo(x, y + hTit, w, hRot, 'LUGAR DE UBICACIÓN',
        { size: 5.5, grueso: { left: true, right: ultimo } })
      celda(x, y + hTit + hRot, w, hVal, it ? valorDe(it, 'ubicacion') : '',
        { size: 6, grueso: { left: true, right: ultimo } })

      if (!deInventario) {
        const yCal = y + hTit + hRot + hVal
        celda(x, yCal, anchoMarcaT * 3, hCal, 'CALIFICACIÓN',
          { bold: true, size: 5.5, fondo: C.crema, grueso: { left: true } })
        celda(xObsT(n), yCal, wObs, hCal, 'OBSERVACIONES',
          { bold: true, size: 5.5, fondo: C.crema, grueso: { right: ultimo } })
        ;['CUMPLE', 'NO CUMPLE', 'N.A.'].forEach((t, k) => {
          celda(x + k * anchoMarcaT, yCal + hCal, anchoMarcaT, hMar, t,
            { bold: true, size: 4.6, fondo: C.crema, grueso: { left: k === 0 } })
        })
        celda(xObsT(n), yCal + hCal, wObs, hMar, '',
          { fondo: C.crema, grueso: { right: ultimo } })
      }
    }
    const yTablaDesde = y + hTit + hRot
    y += altoCabecera

    // El bloque de esta cara. El rótulo girado abarca también la cabecera
    // de la tabla, como en el Excel.
    ;[g].filter(Boolean).forEach(g => {
      const yRotulo = yDesde

      if (deInventario) {
        // El bloque del contenido lleva su propio encabezado, y cuando es de
        // inventario sus columnas son otras: cuántos hay, cuándo se vencen y
        // si están buenos o malos.
        const hCab = pt(FILAS_T.grupoCabecera)
        const hMitad = hCab / 2
        celda(xRotuloT, y, xAspectoT - xRotuloT, hCab, 'ELEMENTO',
          { bold: true, size: 6.5, fondo: C.crema, grueso: { right: true } })
        for (let n = 0; n < POR_HOJA; n++) {
          const ultimo = n === POR_HOJA - 1
          if (!deInventario) {
            celda(xElemT(n), y, anchoElemT, hCab, '',
              { fondo: C.crema, grueso: { left: true, right: ultimo } })
            continue
          }
          const [xCant, xVence, xBueno, xMalo] = cortesInv(n)
          celda(xCant, y, xVence - xCant, hCab, 'CANTIDAD',
            { bold: true, size: 5, fondo: C.crema, grueso: { left: true } })
          celda(xVence, y, xBueno - xVence, hCab, 'FECHA DE VENCIMIENTO',
            { bold: true, size: 5, fondo: C.crema })
          celda(xBueno, y, xElemT(n) + anchoElemT - xBueno, hMitad, 'ESTADO',
            { bold: true, size: 5, fondo: C.crema, grueso: { right: ultimo } })
          celda(xBueno, y + hMitad, xMalo - xBueno, hMitad, 'BUENO',
            { bold: true, size: 4.6, fondo: C.crema })
          celda(xMalo, y + hMitad, xElemT(n) + anchoElemT - xMalo, hMitad, 'MALO',
            { bold: true, size: 4.6, fondo: C.crema, grueso: { right: ultimo } })
        }
        y += hCab
      }

      const h = pt(altoDeCriterio(cara))
      g.criterios.forEach((cr, i) => {
        const ultimaFila = i === g.criterios.length - 1
        celda(xRotuloT, y, xNumeroT - xRotuloT, h, String(i + 1),
          { size: 5.5, grueso: { bottom: ultimaFila } })
        celda(xNumeroT, y, xAspectoT - xNumeroT, h, cr.titulo,
          { size: 5.6, alinear: 'left', grueso: { right: true, bottom: ultimaFila } })

        for (let n = 0; n < POR_HOJA; n++) {
          const ultimo = n === POR_HOJA - 1

          if (deInventario) {
            const r = deLaHoja[n]?.inventario?.[cr.id]
            const [xCant, xVence, xBueno, xMalo] = cortesInv(n)
            celda(xCant, y, xVence - xCant, h,
              r?.cantidad === undefined || r?.cantidad === null ? '' : String(r.cantidad),
              { size: 6.5, grueso: { left: true, bottom: ultimaFila } })
            celda(xVence, y, xBueno - xVence, h, ddmmaaaa(r?.vence),
              { size: 6, grueso: { bottom: ultimaFila } })
            celda(xBueno, y, xMalo - xBueno, h, r?.estado === 'bueno' ? 'X' : '',
              { bold: true, size: 8, color: C.verdeOk, grueso: { bottom: ultimaFila } })
            celda(xMalo, y, xElemT(n) + anchoElemT - xMalo, h, r?.estado === 'malo' ? 'X' : '',
              { bold: true, size: 8, color: C.rojo,
                grueso: { right: ultimo, bottom: ultimaFila } })
            continue
          }

          const m = deLaHoja[n]?.respuestas?.[cr.id]
          ;(['C', 'NC', 'NA'] as const).forEach((marca, k) => {
            celda(xElemT(n) + k * anchoMarcaT, y, anchoMarcaT, h, m === marca ? 'X' : '', {
              bold: true, size: 8, color: C.rojo,
              grueso: { left: k === 0, bottom: ultimaFila },
            })
          })
          celda(xObsT(n), y, wObs, h, '', {
            grueso: { right: ultimo, bottom: ultimaFila },
          })
        }
        y += h
      })

      celdaGirada(M, yRotulo, xRotuloT - M, y - yRotulo, g.titulo.toUpperCase(),
        { grueso: { left: true, bottom: true } })
    })

    // Los espacios de botiquín que no se usaron quedan cerrados, desde el
    // renglón del lugar hasta el último criterio.
    for (let n = 0; n < POR_HOJA; n++) {
      if (noSeUso(deLaHoja[n])) {
        sellar(xElemT(n), yTablaDesde, anchoElemT, y - yTablaDesde)
      }
    }

    return y
  }

  // ── Las hojas ───────────────────────────────────────────────────────
  const tandas = Math.max(1, Math.ceil(items.length / POR_HOJA))
  // La hoja transpuesta lleva cada bloque en su propia cara, así que de cada
  // tanda de elementos salen tantas caras como bloques tenga el formato.
  const caras = transpuesta ? Math.max(1, grupos.length) : 1
  const hojas = tandas * caras
  const hFila = pt(FILAS.elemento)

  for (let hoja = 0; hoja < hojas; hoja++) {
    if (hoja > 0) doc.addPage()
    let y = encabezado()

    const tanda = Math.floor(hoja / caras)
    const cara = hoja % caras

    // Los trece renglones: los que sobran salen en blanco, como en el papel.
    const deLaHoja = items.slice(tanda * POR_HOJA, (tanda + 1) * POR_HOJA)

    if (transpuesta) {
      y = cuerpoTranspuesto(y, deLaHoja, cara)
      // Las observaciones y la firma cierran la tanda: van en su última cara.
      pie(y, hoja === hojas - 1, cara === caras - 1)
      if (hojas > 1) {
        doc.setFontSize(6); doc.setFont('helvetica', 'normal')
        doc.setTextColor(...C.gris)
        doc.text(`Hoja ${hoja + 1} de ${hojas}` + (caras > 1
          ? ` · cara ${String.fromCharCode(65 + cara)}` : ''),
          DER, M - 1.2, { align: 'right' })
      }
      continue
    }

    const yFilasDesde = y

    for (let f = 0; f < POR_HOJA; f++) {
      const it = deLaHoja[f]
      const ultimo = f === POR_HOJA - 1
      colsIdent.forEach((col, k) => {
        celda(bordeX[k], y, bordeX[k + 1] - bordeX[k], hFila,
          it ? valorDe(it, col.clave) : '', {
            size: col.clave === 'codigo' ? 7 : 6.2,
            bold: col.clave === 'codigo',
            alinear: col.clave === 'ubicacion' ? 'left' : 'center',
            grueso: { left: k === 0, bottom: ultimo },
          })
      })
      criterios.forEach((cr, i) => {
        const m = it?.respuestas?.[cr.id]
        celda(xCriterio(i), y, anchoCriterio, hFila, m ?? '', {
          bold: true, size: 7,
          color: m === 'NC' ? C.rojo : m === 'C' ? C.verdeOk : C.gris,
          grueso: { bottom: ultimo, left: i === 0, right: i === criterios.length - 1 },
        })
      })
      y += hFila
    }

    // Los renglones que no se usaron quedan cerrados con una línea, como se
    // raya en papel para que nadie los llene después.
    for (let f = 0; f < POR_HOJA; f++) {
      if (noSeUso(deLaHoja[f])) {
        sellar(M, yFilasDesde + f * hFila, DER - M, hFila)
      }
    }

    pie(y, hoja === hojas - 1)

    if (hojas > 1) {
      doc.setFontSize(6); doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.gris)
      doc.text(`Hoja ${hoja + 1} de ${hojas}`, DER, M - 1.2, { align: 'right' })
    }
  }

  const nombre = `${formato.codigo ?? 'Inspección'} ${inspeccion.consecutivo ?? ''}.pdf`
  doc.save(nombre.replace(/[\\/:*?"<>|]/g, '-'))
}
