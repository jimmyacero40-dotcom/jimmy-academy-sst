/**
 * El formato AVC-FR20 de inspección a extintores, tal cual.
 *
 * No es «un PDF con los datos»: es la misma hoja. El encabezado legal con el
 * logo, la versión y el código; la fila de fecha, lugar, hora y periodicidad
 * con su X donde va; las dos bandas de criterios —condiciones físicas y
 * condiciones de instalación— con el nombre girado en vertical porque son
 * columnas angostas; una fila por extintor; las observaciones y la firma.
 *
 * Sirve para cualquier formato, no solo el FR20: los grupos y los criterios
 * salen del formato guardado. Si mañana se agrega el de camillas, este
 * archivo no se toca.
 *
 * Va en horizontal, como la hoja de cálculo, y se pasa de página cuando se
 * acaban las filas, repitiendo todos los encabezados.
 */

import {
  criteriosDe, contar, contarTodo, PERIODICIDADES_FORMATO,
  type Formato, type Inspeccion, type ItemInspeccion,
} from '@/lib/inspecciones'
import { tipoDe } from '@/lib/recursos'

const C = {
  verde: [31, 61, 42] as [number, number, number],
  verdeSuave: [232, 242, 232] as [number, number, number],
  gris: [242, 242, 242] as [number, number, number],
  grisTexto: [120, 126, 132] as [number, number, number],
  oscuro: [20, 26, 33] as [number, number, number],
  blanco: [255, 255, 255] as [number, number, number],
  borde: [60, 60, 60] as [number, number, number],
  rojo: [192, 0, 0] as [number, number, number],
  verdeOk: [16, 120, 80] as [number, number, number],
}

// Carta en horizontal, como la hoja.
const W = 279.4, H = 215.9
const ML = 8, MR = 8, CW = W - ML - MR

/** Lo que mide cada parte de una fila de extintor. */
const ALTO_FILA = 7.5
/** El alto de la banda donde van los nombres de los criterios, girados. */
const ALTO_CRITERIOS = 34

/** La imagen como data URL, que es lo que jsPDF sabe meter. */
async function comoDato(src: string | null): Promise<string | null> {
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
    '→': '->', '✓': 'OK', '≥': '>=', '≤': '<=', '×': 'x',
  }
  return String(s ?? '').replace(/[₀-₉⁰⁴-⁹→✓≥≤×]/g, ch => cambios[ch] ?? ch)
}

const ddmmaaaa = (iso: string | null | undefined) => {
  if (!iso) return ''
  const [a, m, d] = String(iso).slice(0, 10).split('-')
  return d && m && a ? `${d}/${m}/${a}` : String(iso)
}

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
  const fotoLogo = await comoDato(logo ?? null)
  const fotoFirma = await comoDato(inspeccion.firma ?? null)

  const texto = (
    s: string, x: number, y: number, tam: number, color: [number, number, number],
    negrilla = false, alinear: 'left' | 'center' | 'right' = 'left',
  ) => {
    doc.setFontSize(tam)
    doc.setFont('helvetica', negrilla ? 'bold' : 'normal')
    doc.setTextColor(...color)
    doc.text(soloLoQueDibuja(s), x, y, { align: alinear })
  }

  /** Una celda: borde siempre, el texto centrado y recortado si no cabe. */
  const celda = (
    x: number, y: number, w: number, h: number, s: string,
    o?: {
      bold?: boolean; size?: number; fondo?: [number, number, number]
      color?: [number, number, number]
      alinear?: 'left' | 'center' | 'right'
    },
  ) => {
    if (o?.fondo) {
      doc.setFillColor(...o.fondo)
      doc.rect(x, y, w, h, 'F')
    }
    doc.setDrawColor(...C.borde)
    doc.setLineWidth(0.2)
    doc.rect(x, y, w, h, 'S')
    if (!s) return
    const tam = o?.size ?? 6.5
    doc.setFontSize(tam)
    doc.setFont('helvetica', o?.bold ? 'bold' : 'normal')
    doc.setTextColor(...(o?.color ?? C.oscuro))
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), w - 2)
    const alto = lineas.length * tam * 0.37
    const al = o?.alinear ?? 'center'
    const px = al === 'left' ? x + 1.2 : al === 'right' ? x + w - 1.2 : x + w / 2
    doc.text(lineas, px, y + h / 2 - alto / 2 + tam * 0.33, { align: al, baseline: 'alphabetic' })
  }

  /** El nombre de un criterio, girado 90° porque la columna es angosta. */
  const celdaGirada = (
    x: number, y: number, w: number, h: number, s: string,
    fondo?: [number, number, number],
  ) => {
    if (fondo) { doc.setFillColor(...fondo); doc.rect(x, y, w, h, 'F') }
    doc.setDrawColor(...C.borde)
    doc.setLineWidth(0.2)
    doc.rect(x, y, w, h, 'S')
    doc.setFontSize(5.6)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...C.oscuro)
    // Dos renglones como máximo, para que quepa en el alto de la banda.
    const lineas = doc.splitTextToSize(soloLoQueDibuja(s), h - 3).slice(0, 2)
    lineas.forEach((l: string, i: number) => {
      doc.text(l, x + w / 2 + (i - (lineas.length - 1) / 2) * 2.2, y + h - 1.5,
        { angle: 90, baseline: 'alphabetic' })
    })
  }

  // ── Anchos de las columnas ──────────────────────────────────────────
  // Lo que no se gasta en identificación es para los criterios, repartido
  // en partes iguales: así el formato se adapta a uno de 17 criterios y a
  // uno de 6 sin dejar media hoja en blanco.
  const def = tipoDe(formato.tipo_recurso ?? 'extintor')
  const camposInfo = (formato.campos_elemento ?? [])
    .map(clave => def.campos.find(c => c.clave === clave))
    .filter(Boolean) as { clave: string; etiqueta: string; unidad?: string }[]

  const anchoCodigo = 22
  const anchoUbic = 34
  const anchoInfo = 19
  const anchoIdent = anchoCodigo + anchoUbic + camposInfo.length * anchoInfo
  const anchoCrit = Math.max(5, (CW - anchoIdent) / Math.max(1, criterios.length))

  const xDeCriterio = (i: number) => ML + anchoIdent + i * anchoCrit

  // ── El encabezado, que se repite en cada hoja ───────────────────────
  const encabezado = (hoja: number, hojas: number): number => {
    let y = 10
    const logoW = 38, altoT = 7

    // Recuadro del logo
    doc.setDrawColor(...C.borde); doc.setLineWidth(0.2)
    doc.rect(ML, y, logoW, altoT * 3, 'S')
    if (fotoLogo) {
      try {
        doc.addImage(fotoLogo, /^data:image\/png/i.test(fotoLogo) ? 'PNG' : 'JPEG',
          ML + 3, y + 2, logoW - 6, altoT * 3 - 4)
      } catch { /* sin logo sale igual */ }
    } else {
      celda(ML, y, logoW, altoT * 3, empresa, { bold: true, size: 7 })
    }

    // El título, de lado a lado
    celda(ML + logoW, y, CW - logoW, altoT,
      (formato.nombre ?? 'Inspección').toUpperCase(),
      { bold: true, size: 11, fondo: C.verdeSuave })

    // Versión · Código · Área · Fecha responsable · Fecha de revisión
    const libre = CW - logoW
    const rotulos: [string, string][] = [
      ['Versión', formato.version ?? '1'],
      ['Código', formato.codigo ?? ''],
      ['Área', 'SST'],
      ['Fecha responsable', ddmmaaaa(inspeccion.fecha)],
      ['Fecha de revisión', ''],
    ]
    const w = libre / rotulos.length
    rotulos.forEach(([r, v], i) => {
      const x = ML + logoW + i * w
      celda(x, y + altoT, w, altoT, r, { bold: true, size: 6.5, fondo: C.gris })
      celda(x, y + altoT * 2, w, altoT, v, { size: 7 })
    })
    y += altoT * 3

    // ── Fecha, lugar, hora, responsables, periodicidad ───────────────
    const anchoPer = 62
    const util = CW - anchoPer
    const par = (
      x: number, yy: number, w: number, rotulo: string, valor: string,
    ) => {
      const wr = w * 0.42
      celda(x, yy, wr, altoT, rotulo, { bold: true, size: 6.2, fondo: C.gris, alinear: 'left' })
      celda(x + wr, yy, w - wr, altoT, valor, { size: 7, alinear: 'left' })
    }

    const lugar = [inspeccion.finca_nombre, inspeccion.sitio_nombre]
      .filter(Boolean).join(' › ')
    const tres = util / 3
    par(ML, y, tres, 'Fecha de la inspección', ddmmaaaa(inspeccion.fecha))
    par(ML + tres, y, tres, 'Lugar', lugar)
    par(ML + tres * 2, y, tres, 'Hora inspección', inspeccion.hora ?? '')
    par(ML, y + altoT, tres, 'Responsable de la inspección', inspeccion.responsable_nombre ?? '')
    par(ML + tres, y + altoT, tres, 'Cargo', inspeccion.responsable_cargo ?? '')
    par(ML + tres * 2, y + altoT, tres, 'Responsable del lugar', inspeccion.responsable_lugar ?? '')

    // La periodicidad, con la X donde va, como en el Excel.
    celda(ML + util, y, anchoPer, altoT * 0.9, 'PERIODICIDAD DE INSPECCIÓN',
      { bold: true, size: 6.2, fondo: C.gris })
    const ops = PERIODICIDADES_FORMATO
    const wo = anchoPer / ops.length
    ops.forEach((o, i) => {
      const x = ML + util + i * wo
      celda(x, y + altoT * 0.9, wo, altoT * 0.65, o.nombre.toUpperCase(), { size: 5.4 })
      celda(x, y + altoT * 1.55, wo, altoT * 0.45,
        inspeccion.periodicidad === o.id ? 'X' : '',
        { bold: true, size: 7 })
    })
    y += altoT * 2

    // ── Indicaciones ─────────────────────────────────────────────────
    if (formato.indicaciones) {
      celda(ML, y, CW, 5.2, 'Indicaciones: ' + formato.indicaciones,
        { size: 6, alinear: 'left', fondo: C.verdeSuave })
      y += 5.2
    }

    // ── Los encabezados de la tabla ──────────────────────────────────
    const yIdent = y
    const altoIdent = ALTO_CRITERIOS + 6
    celda(ML, yIdent, anchoCodigo, altoIdent,
      `Identificación ${def.articulo === 'la' ? 'de la' : 'del'} ${def.nombre.toLowerCase()}`,
      { bold: true, size: 6, fondo: C.gris })
    celda(ML + anchoCodigo, yIdent, anchoUbic, altoIdent, 'Ubicación',
      { bold: true, size: 6, fondo: C.gris })
    camposInfo.forEach((c, i) => {
      celda(ML + anchoCodigo + anchoUbic + i * anchoInfo, yIdent, anchoInfo, altoIdent,
        c.etiqueta + (c.unidad ? ` (${c.unidad})` : ''),
        { bold: true, size: 5.6, fondo: C.gris })
    })

    // Las bandas de los grupos, y debajo los criterios girados.
    let indice = 0
    for (const g of formato.grupos ?? []) {
      const n = g.criterios.length
      if (!n) continue
      const x = xDeCriterio(indice)
      celda(x, yIdent, anchoCrit * n, 6, g.titulo.toUpperCase(),
        { bold: true, size: 6, fondo: C.verdeSuave })
      g.criterios.forEach((cr, k) => {
        celdaGirada(xDeCriterio(indice + k), yIdent + 6, anchoCrit, ALTO_CRITERIOS,
          cr.titulo, C.blanco)
      })
      indice += n
    }
    y = yIdent + altoIdent

    if (hojas > 1) {
      texto(`Hoja ${hoja} de ${hojas}`, W - MR, 7, 6, C.grisTexto, false, 'right')
    }
    texto(inspeccion.consecutivo ?? '', ML, 7, 6.5, C.grisTexto, true)
    return y
  }

  // ── Cuántas filas caben por hoja ────────────────────────────────────
  const yPrimera = 10 + 7 * 5 + (formato.indicaciones ? 5.2 : 0) + ALTO_CRITERIOS + 6
  const alturaPie = 30
  const porHoja = Math.max(1, Math.floor((H - yPrimera - alturaPie) / ALTO_FILA))
  const hojas = Math.max(1, Math.ceil(items.length / porHoja))

  const filaDeElemento = (it: ItemInspeccion, y: number) => {
    celda(ML, y, anchoCodigo, ALTO_FILA, it.codigo ?? '', { size: 6.5, bold: true })
    celda(ML + anchoCodigo, y, anchoUbic, ALTO_FILA,
      [it.sitio_nombre, it.ubicacion].filter(Boolean).join(' · '),
      { size: 5.8, alinear: 'left' })
    camposInfo.forEach((c, i) => {
      const v = (it.datos ?? {})[c.clave]
      celda(ML + anchoCodigo + anchoUbic + i * anchoInfo, y, anchoInfo, ALTO_FILA,
        v === undefined || v === null ? '' : String(v), { size: 5.8 })
    })
    criterios.forEach((cr, i) => {
      const m = it.respuestas?.[cr.id]
      celda(xDeCriterio(i), y, anchoCrit, ALTO_FILA, m ?? '', {
        bold: true, size: 6.5,
        color: m === 'NC' ? C.rojo : m === 'C' ? C.verdeOk : C.grisTexto,
      })
    })
  }

  for (let hoja = 0; hoja < hojas; hoja++) {
    if (hoja > 0) doc.addPage()
    let y = encabezado(hoja + 1, hojas)

    const delHoja = items.slice(hoja * porHoja, (hoja + 1) * porHoja)
    for (const it of delHoja) {
      filaDeElemento(it, y)
      y += ALTO_FILA
    }

    // ── El pie, solo en la última hoja ────────────────────────────────
    if (hoja === hojas - 1) {
      y += 2

      // Los hallazgos: lo que se encontró en cada NC. Es lo que de verdad se
      // lee después, así que no va en letra de nota al pie.
      const conHallazgo = items.filter(i => String(i.hallazgo ?? '').trim())
      const cuentaTotal = contarTodo(items, criterios)

      celda(ML, y, CW * 0.72, 5.5, 'OBSERVACIONES ADICIONALES',
        { bold: true, size: 6.2, fondo: C.gris, alinear: 'left' })
      celda(ML + CW * 0.72, y, CW * 0.28, 5.5, 'RESULTADO',
        { bold: true, size: 6.2, fondo: C.gris })
      y += 5.5

      const lineas: string[] = []
      for (const it of conHallazgo) {
        const p = contar(it.respuestas, criterios)
        lineas.push(`${it.codigo ?? ''}: ${it.hallazgo}`
          + (p.nc ? ` (${p.nc} criterio${p.nc > 1 ? 's' : ''} en NC)` : ''))
      }
      if (String(inspeccion.observaciones ?? '').trim()) {
        lineas.push(String(inspeccion.observaciones).trim())
      }
      const altoObs = 18
      celda(ML, y, CW * 0.72, altoObs,
        lineas.length ? lineas.join('\n') : 'Sin hallazgos.',
        { size: 6, alinear: 'left' })

      // El resultado: cumplimiento, y de qué está hecho.
      const xr = ML + CW * 0.72, wr = CW * 0.28
      celda(xr, y, wr, altoObs, '', {})
      const pct = cuentaTotal.cumplimiento
      texto(pct === null ? '—' : `${pct}%`, xr + wr / 2, y + 7.5, 15,
        pct === null ? C.grisTexto : pct >= 90 ? C.verdeOk : pct >= 70
          ? [200, 140, 0] : C.rojo, true, 'center')
      texto('cumplimiento', xr + wr / 2, y + 10.8, 5.5, C.grisTexto, false, 'center')
      texto(`${items.length} elemento(s) · C ${cuentaTotal.c} · NC ${cuentaTotal.nc}`
        + ` · NA ${cuentaTotal.na}`,
        xr + wr / 2, y + 15, 5.5, C.oscuro, false, 'center')
      y += altoObs

      // La firma
      const wf = 70
      celda(ML, y, wf, 16, '', {})
      if (fotoFirma) {
        try {
          doc.addImage(fotoFirma, /^data:image\/png/i.test(fotoFirma) ? 'PNG' : 'JPEG',
            ML + 6, y + 1.5, wf - 12, 10)
        } catch { /* sin firma sale igual */ }
      }
      texto('FIRMA DE QUIEN REALIZA LA INSPECCIÓN', ML + wf / 2, y + 14.2, 5.4,
        C.grisTexto, true, 'center')

      celda(ML + wf, y, CW - wf, 16, '', {})
      texto(inspeccion.responsable_nombre ?? '', ML + wf + 3, y + 5, 7.5, C.oscuro, true)
      texto(inspeccion.responsable_cargo ?? '', ML + wf + 3, y + 9, 6.5, C.grisTexto)
      texto(
        inspeccion.estado === 'cerrada'
          ? `Cerrada el ${ddmmaaaa(String(inspeccion.cerrada_at ?? '').slice(0, 10))}`
          : 'BORRADOR — todavía no está cerrada',
        W - MR - 3, y + 5, 6.5,
        inspeccion.estado === 'cerrada' ? C.verdeOk : C.rojo, true, 'right')
      texto(empresa, W - MR - 3, y + 9, 6, C.grisTexto, false, 'right')
    }
  }

  const nombre = `${formato.codigo ?? 'Inspección'} ${inspeccion.consecutivo ?? ''}`
    + `${inspeccion.sitio_nombre ? ' ' + inspeccion.sitio_nombre : ''}.pdf`
  doc.save(nombre.replace(/[\\/:*?"<>|]/g, '-'))
}
