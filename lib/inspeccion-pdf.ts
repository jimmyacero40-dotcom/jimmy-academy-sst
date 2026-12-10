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
  criteriosDe, contar, contarTodo, lugarDe, PERIODICIDADES_FORMATO,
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

  const totalChars = colsIdent.reduce((s, c) => s + anchoCol(c), 0)
    + criterios.length * ANCHO_CRITERIO
  const totalPt = FILAS.titulo + FILAS.rotuloDoc + FILAS.valorDoc + FILAS.respiro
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
  const DER = xIdentFin + criterios.length * anchoCriterio
  const xCriterio = (i: number) => xIdentFin + i * anchoCriterio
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

    const wLogo = bordeX[1] - M
    celda(M, y, wLogo, hLogo, fotoLogo ? '' : empresa,
      { bold: true, size: 7, grueso: { top: true, left: true, bottom: true } })
    imagen(fotoLogo, medLogo, M + 2, y + 2, wLogo - 4, hLogo - 4)

    celda(bordeX[1], y, DER - bordeX[1], hTit,
      (formato.nombre ?? 'Inspección').toUpperCase(),
      { bold: true, size: 12, grueso: { top: true, right: true } })

    // Los cinco rótulos del control del documento, con los cortes de la hoja.
    const cortes = [bordeX[1], cx(63.1), cx(103.6), cx(153.0), cx(228.4), DER]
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
  const pie = (yDesde: number, ultima: boolean) => {
    const hObs = pt(FILAS.observaciones)
    let y = yDesde + pt(FILAS.respiro2)

    // El dibujo va en su casilla, chiquito, como en el formato: es parte de
    // la hoja, y es lo que mira el que inspecciona cuando no sabe si eso que
    // está viendo es el anillo o el precinto.
    const xObs = cx(63.1)
    celda(M, y, xObs - M, hObs, '', { grueso: { top: true, left: true, bottom: true } })
    imagen(fotoPie, medPie, M + 1.5, y + 1.5, xObs - M - 3, hObs - 3)

    celda(xObs, y, DER - xObs, hObs, '',
      { grueso: { top: true, right: true, bottom: true } })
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
        + ` - ${items.length} elemento(s) - C ${cuenta.c} - NC ${cuenta.nc}`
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

    // ── La firma, donde la pone el formato: de la columna E a la S ────
    y += hObs + pt(FILAS.blanco) + pt(FILAS.antesFirma)
    const x0 = cx(103.6), x1 = cx(228.4)
    if (fotoFirma) {
      // La rúbrica usa el blanco que el formato deja encima de la raya. Con
      // el alto de la fila de la firma salía del tamaño de una uña.
      const alto = Math.min(13, pt(FILAS.blanco + FILAS.antesFirma) * 0.8)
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

  // ── Las hojas ───────────────────────────────────────────────────────
  const hojas = Math.max(1, Math.ceil(items.length / POR_HOJA))
  const hFila = pt(FILAS.elemento)

  for (let hoja = 0; hoja < hojas; hoja++) {
    if (hoja > 0) doc.addPage()
    let y = encabezado()

    // Los trece renglones: los que sobran salen en blanco, como en el papel.
    const deLaHoja = items.slice(hoja * POR_HOJA, (hoja + 1) * POR_HOJA)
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
