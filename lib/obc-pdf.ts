/**
 * La hoja AVC-FR32 en PDF, dibujada sobre la misma cuadrícula del Excel.
 *
 * La geometría sale de lib/obc-formato.json (anchos, altos, combinaciones,
 * colores y bordes leídos del archivo original). Cada texto fijo se copia tal
 * cual; cada casilla diligenciada se pone en su celda. El logo va en A1:D3 y
 * se acomoda dentro de esa celda sin deformarse.
 */

import formatoJson from '@/lib/obc-formato.json'
import { INTERVENCIONES, PUNTAJE_MAXIMO, nivelDe, type ObservacionOBC } from '@/lib/obc'

type CeldaJSON = {
  r: number; c: number; m: number; v: string; fill: string | null; fc: string; b: number; s: number
  h: string | null; va: string | null; rot: number; w: number; bd: (number | null)[]
}
const F = formatoJson as unknown as {
  columnas: number[]; filas: number[]; combinaciones: number[][]; celdas: CeldaJSON[]
}

const COLOR_NOMBRE: Record<string, string> = {
  verde: '#1B3D29', crema: '#EFE693', rojo: '#FF0000', verdeClaro: '#92D050', amarillo: '#FFFF00',
}

function colorDe(nombre: string): [number, number, number] {
  const hex = COLOR_NOMBRE[nombre] ?? (nombre.startsWith('FF') ? '#' + nombre.slice(2) : '#000000')
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// Anchos de columna en puntos, como los mide Excel: píxeles a 96 ppp.
const pxColumna = (w: number) => Math.trunc(((256 * w + Math.trunc(128 / 7)) / 256) * 7)
const X_IN: number[] = [0]
F.columnas.forEach((w, i) => X_IN.push(X_IN[i] + pxColumna(w) * 0.75))
const Y_IN: number[] = [0]
F.filas.forEach((h, i) => Y_IN.push(Y_IN[i] + h))
const ANCHO_HOJA = X_IN[X_IN.length - 1]

/** La primera página es la hoja hasta el resultado; la segunda, la intervención y las firmas. Igual que el original. */
const PAGINAS = [{ desde: 1, hasta: 54 }, { desde: 55, hasta: 62 }]

const MARGEN = 24
const PAGINA_W = 612
const PAGINA_H = 792

/** Las combinaciones: cada celda superior izquierda y hasta dónde llega su bloque. */
const FIN = new Map<string, [number, number]>()
const INTERIOR = new Set<string>()
for (const [r1, c1, r2, c2] of F.combinaciones) {
  FIN.set(`${r1},${c1}`, [r2, c2])
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) INTERIOR.add(`${r},${c}`)
}
const CELDA = new Map(F.celdas.map(x => [`${x.r},${x.c}`, x] as const))

function bloqueDe(r: number, c: number) {
  const f = FIN.get(`${r},${c}`) ?? [r, c]
  return { r1: r, c1: c, r2: f[0], c2: f[1] }
}

type Caja = { x: number; y: number; w: number; h: number }
type Estilo = { tam: number; negrita: boolean; h: string; va: string; rot: number; wrap: boolean; blanco?: boolean }

function estiloDe(r: number, c: number, sobre: Partial<Estilo> = {}): Estilo {
  const x = CELDA.get(`${r},${c}`)
  return {
    tam: sobre.tam ?? (x?.s || 9),
    negrita: sobre.negrita ?? (x ? x.b === 1 : false),
    h: sobre.h ?? (x?.h || 'left'),
    va: sobre.va ?? (x?.va || 'bottom'),
    rot: sobre.rot ?? (x?.rot || 0),
    wrap: sobre.wrap ?? (x ? x.w === 1 : true),
    blanco: sobre.blanco ?? (x?.fc === 'blanco'),
  }
}

/**
 * Escribe un texto dentro de su caja. Si no cabe, se achica hasta caber; nunca
 * se parte una palabra. Los saltos de línea del texto se respetan.
 */
function escribir(doc: any, texto: string, caja: Caja, e: Estilo, S: number) {
  const limpio = texto.replace(/\r/g, '')
  if (!limpio.trim()) return
  const pad = 2 * S
  const rot = e.rot === 90
  const anchoMax = (rot ? caja.h : caja.w) - 2 * pad
  const altoMax = (rot ? caja.w : caja.h) - 2 * pad
  const parrafos = limpio.split('\n')
  const palabras = limpio.split(/\s+/).filter(Boolean)

  let tam = e.tam * S
  let partes: string[] = []
  for (;;) {
    doc.setFont('helvetica', e.negrita ? 'bold' : 'normal')
    doc.setFontSize(tam)
    const masLarga = Math.max(0, ...palabras.map(p => doc.getTextWidth(p)))
    partes = e.wrap ? parrafos.flatMap(p => doc.splitTextToSize(p, anchoMax) as string[]) : parrafos
    const anchos = partes.map(p => doc.getTextWidth(p))
    const cabe = masLarga <= anchoMax
      && (e.wrap || Math.max(...anchos) <= anchoMax)
      && partes.length * tam * 1.15 <= altoMax
    if (cabe || tam <= 3.5 * S) break
    tam -= 0.25 * S
  }
  doc.setFont('helvetica', e.negrita ? 'bold' : 'normal')
  doc.setFontSize(tam)
  const lh = tam * 1.15
  const bloque = partes.length * lh

  if (rot) {
    // Texto que se lee de abajo hacia arriba: las líneas avanzan hacia la derecha.
    const x0 = caja.x + (caja.w - bloque) / 2 + tam * 0.75
    partes.forEach((p, i) => {
      const tw = doc.getTextWidth(p)
      let y: number
      if (e.h === 'center') y = caja.y + caja.h / 2 + tw / 2
      else if (e.h === 'right') y = caja.y + pad + tw
      else y = caja.y + caja.h - pad
      doc.text(p, x0 + i * lh, y, { angle: 90 })
    })
    return
  }

  const top = e.va === 'top' ? caja.y + pad
    : e.va === 'bottom' ? caja.y + caja.h - pad - bloque
      : caja.y + (caja.h - bloque) / 2
  partes.forEach((p, i) => {
    const yb = top + tam * 0.9 + i * lh
    if (e.h === 'center') doc.text(p, caja.x + caja.w / 2, yb, { align: 'center' })
    else if (e.h === 'right') doc.text(p, caja.x + caja.w - pad, yb, { align: 'right' })
    else doc.text(p, caja.x + pad, yb, { align: 'left' })
  })
}

function marcarX(doc: any, caja: Caja) {
  const tam = Math.min(caja.w, caja.h) * 0.55
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(tam)
  doc.text('X', caja.x + caja.w / 2, caja.y + caja.h / 2 + tam * 0.35, { align: 'center' })
}

function medirImagen(src: string): Promise<{ w: number; h: number }> {
  return new Promise((ok, mal) => {
    const im = new Image()
    im.onload = () => ok({ w: im.naturalWidth, h: im.naturalHeight })
    im.onerror = () => mal(new Error('No se pudo leer una imagen de la hoja'))
    im.src = src
  })
}

/** Pone la imagen dentro de la caja, entera y sin deformarse. */
async function imagenContenida(doc: any, src: string, caja: Caja, S: number) {
  const d = await medirImagen(src)
  const pad = 3 * S
  const k = Math.min((caja.w - 2 * pad) / d.w, (caja.h - 2 * pad) / d.h)
  const w = d.w * k
  const h = d.h * k
  const formato = src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg') ? 'JPEG' : 'PNG'
  doc.addImage(src, formato, caja.x + (caja.w - w) / 2, caja.y + (caja.h - h) / 2, w, h)
}

async function leerComoDataUrl(ruta: string): Promise<string | null> {
  try {
    const r = await fetch(ruta)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise<string>((ok, mal) => {
      const fr = new FileReader()
      fr.onload = () => ok(String(fr.result))
      fr.onerror = () => mal(new Error('No se pudo leer el logo'))
      fr.readAsDataURL(blob)
    })
  } catch {
    // Sin logo la hoja sale igual: el dato vale más que el adorno.
    return null
  }
}

function fechaLarga(f: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : f
}

/** Dibuja la hoja completa en el documento que se le pase. */
export async function dibujarOBC(doc: any, o: ObservacionOBC, logo: string | null) {
  const alturaMayor = Math.max(...PAGINAS.map(p => Y_IN[p.hasta] - Y_IN[p.desde - 1]))
  const S = Math.min((PAGINA_W - 2 * MARGEN) / ANCHO_HOJA, (PAGINA_H - 2 * MARGEN) / alturaMayor)
  const x0 = MARGEN + ((PAGINA_W - 2 * MARGEN) - ANCHO_HOJA * S) / 2

  const caja = (r1: number, c1: number, r2: number, c2: number, p: { desde: number }): Caja => ({
    x: x0 + X_IN[c1 - 1] * S,
    y: MARGEN + (Y_IN[r1 - 1] - Y_IN[p.desde - 1]) * S,
    w: (X_IN[c2] - X_IN[c1 - 1]) * S,
    h: (Y_IN[r2] - Y_IN[r1 - 1]) * S,
  })
  const cajaDe = (r: number, c: number, p: { desde: number }) => {
    const b = bloqueDe(r, c)
    return caja(b.r1, b.c1, b.r2, b.c2, p)
  }

  for (let i = 0; i < PAGINAS.length; i++) {
    const p = PAGINAS[i]
    if (i > 0) doc.addPage()
    const enPagina = (r: number) => r >= p.desde && r <= p.hasta
    const pintarTexto = (e: Estilo) => {
      doc.setTextColor(e.blanco ? 255 : 0, e.blanco ? 255 : 0, e.blanco ? 255 : 0)
    }

    // 1. Fondos de las celdas fijas.
    for (const x of F.celdas) {
      if (x.m || !enPagina(x.r) || !x.fill) continue
      const k = cajaDe(x.r, x.c, p)
      const [R, G, B] = colorDe(x.fill)
      doc.setFillColor(R, G, B)
      doc.rect(k.x, k.y, k.w, k.h, 'F')
    }

    // 2. Textos fijos de la hoja, tal como salen del Excel.
    for (const x of F.celdas) {
      if (x.m || !enPagina(x.r) || !x.v) continue
      const e = estiloDe(x.r, x.c)
      pintarTexto(e)
      escribir(doc, x.v, cajaDe(x.r, x.c, p), e, S)
      doc.setTextColor(0, 0, 0)
    }

    // 3. Bordes: cada lado de cada bloque con el borde de sus celdas de contorno.
    for (const [r1, c1, r2, c2] of F.combinaciones.concat(
      F.celdas.filter(x => !x.m && !FIN.has(`${x.r},${x.c}`)).map(x => [x.r, x.c, x.r, x.c]),
    )) {
      if (!enPagina(r1)) continue
      const b = (r: number, c: number) => CELDA.get(`${r},${c}`)?.bd ?? [null, null, null, null]
      const trazo = (ancho: number | null, x1: number, y1: number, x2: number, y2: number) => {
        if (!ancho) return
        doc.setLineWidth(ancho * S)
        doc.setDrawColor(0, 0, 0)
        doc.line(x1, y1, x2, y2)
      }
      const arriba = (c: number) => caja(r1, c, r1, c, p)
      for (let c = c1; c <= c2; c++) {
        const k = arriba(c)
        trazo(b(r1, c)[0], k.x, k.y, k.x + k.w, k.y)
        const kb = caja(r2, c, r2, c, p)
        trazo(b(r2, c)[2], kb.x, kb.y + kb.h, kb.x + kb.w, kb.y + kb.h)
      }
      for (let r = r1; r <= r2; r++) {
        const kl = caja(r, c1, r, c1, p)
        trazo(b(r, c1)[3], kl.x, kl.y, kl.x, kl.y + kl.h)
        const kr = caja(r, c2, r, c2, p)
        trazo(b(r, c2)[1], kr.x + kr.w, kr.y, kr.x + kr.w, kr.y + kr.h)
      }
    }

    // 4. Lo diligenciado: en negro, dentro de su casilla.
    if (p.desde === 1) {
      const logoCaja = cajaDe(1, 1, p)
      if (logo) await imagenContenida(doc, logo, logoCaja, S)

      escribir(doc, o.consecutivo, cajaDe(5, 17, p), estiloDe(5, 17, { negrita: true }), S)

      const tipo = o.tipo_actividad
      const filaTipo: Record<string, number> = { operativa: 6, administrativa: 7, mantenimiento: 8 }
      if (tipo && filaTipo[tipo]) marcarX(doc, cajaDe(filaTipo[tipo], 19, p))
      if (tipo === 'otra' && o.otra_actividad) escribir(doc, o.otra_actividad, cajaDe(9, 17, p), estiloDe(9, 17), S)

      escribir(doc, o.descripcion_actividad, cajaDe(7, 2, p), estiloDe(7, 2, { h: 'left', va: 'top' }), S)
      escribir(doc, o.observado_nombre, cajaDe(10, 5, p), estiloDe(10, 5), S)
      escribir(doc, o.observado_cargo ?? '', cajaDe(10, 16, p), estiloDe(10, 16), S)

      escribir(doc, fechaLarga(o.fecha), cajaDe(12, 5, p), estiloDe(12, 5), S)
      escribir(doc, o.hora ?? '', cajaDe(12, 14, p), estiloDe(12, 14), S)
      escribir(doc, o.area_proceso ?? '', cajaDe(13, 5, p), estiloDe(13, 5), S)
      escribir(doc, o.lugar_exacto ?? '', cajaDe(13, 14, p), estiloDe(13, 14), S)
      escribir(doc, o.observador_nombre, cajaDe(14, 5, p), estiloDe(14, 5), S)
      escribir(doc, o.observador_cargo ?? '', cajaDe(14, 14, p), estiloDe(14, 14), S)

      // Las seis categorías: una X en la columna de su puntaje y lo observado a la derecha.
      for (let i = 0; i < 6; i++) {
        const fila = 22 + 5 * i
        const puntaje = o.puntajes[i]
        if (puntaje !== undefined && puntaje !== null) marcarX(doc, cajaDe(fila, 10 + puntaje, p))
        const obs = o.observaciones[i]
        if (obs) escribir(doc, obs, cajaDe(fila, 13, p), estiloDe(fila, 13, { h: 'left', va: 'top' }), S)
      }

      if (o.total !== null) {
        const nivel = nivelDe(o.total)
        escribir(doc, `${o.total} de ${PUNTAJE_MAXIMO}\n${nivel.nombre}`, cajaDe(53, 2, p),
          estiloDe(53, 2, { negrita: true, h: 'center', va: 'middle', tam: 11 }), S)
      }
    }

    if (p.desde === 55) {
      // Intervención: una X por cada opción marcada, en su renglón (56 a 60).
      INTERVENCIONES.forEach((it, i) => {
        if (o.intervenciones.includes(it.id)) marcarX(doc, cajaDe(56 + i, 5, p))
      })
      escribir(doc, o.mensaje_clave ?? '', cajaDe(57, 6, p), estiloDe(57, 6, { h: 'left', va: 'top' }), S)
      escribir(doc, o.respuesta_compromiso ?? '', cajaDe(57, 13, p), estiloDe(57, 13, { h: 'left', va: 'top' }), S)

      if (o.firma_observador) await imagenContenida(doc, o.firma_observador, cajaDe(62, 6, p), S)
      if (o.firma_observado) await imagenContenida(doc, o.firma_observado, cajaDe(62, 15, p), S)
    }
  }
}

/** Descarga la hoja como PDF. Solo en el navegador. */
export async function exportarOBCPDF(o: ObservacionOBC) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' })
  const logo = await leerComoDataUrl('/images/avc-obc.jpg')
  await dibujarOBC(doc, o, logo)
  doc.save(`OBC ${o.consecutivo}.pdf`)
}
