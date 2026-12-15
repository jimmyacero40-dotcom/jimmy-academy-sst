/**
 * El motor de los informes en PDF: va poniendo cada cosa donde cabe.
 *
 * Los informes antes se dibujaban a mano, con coordenadas fijas y saltos de
 * página sueltos. Eso dejaba hojas en blanco (un salto que se hacía antes de
 * dibujar nada), renglones que se salían del borde y tablas que partían una
 * fila por la mitad. Aquí cada bloque pide su espacio antes de dibujarse: si
 * no cabe, pasa a una hoja nueva con el mismo encabezado. Y al final se
 * quitan las hojas que hayan quedado sin contenido.
 *
 * Todas las medidas van en milímetros, en hoja A4 vertical.
 */

export type RGB = [number, number, number]

export const PAL = {
  navy:  [15, 36, 86]    as RGB,
  blue:  [37, 99, 235]   as RGB,
  teal:  [20, 184, 166]  as RGB,
  white: [255, 255, 255] as RGB,
  light: [241, 245, 249] as RGB,
  gray:  [100, 116, 139] as RGB,
  dark:  [15, 23, 42]    as RGB,
  green: [16, 185, 129]  as RGB,
  red:   [239, 68, 68]   as RGB,
  amber: [245, 158, 11]  as RGB,
  violet:[139, 92, 246]  as RGB,
}

const W = 210, H = 297, ML = 18, MR = 18, CW = W - ML - MR
/** Dónde empieza el contenido debajo del encabezado. */
const Y_INICIO = 26
/** Hasta dónde se puede escribir: el pie va en H-10 y no se toca. */
const Y_TOPE = H - 16

/** Puntos a milímetros. */
const mm = (pt: number) => pt * 0.3528

export interface OpcionesInforme {
  /** La marca ya cargada (la que devuelve logoAgrosafeBlanco). */
  marca: unknown
  /** Dibuja la marca y devuelve la x donde empieza el texto. */
  marcaEnFranja: (doc: any, marca: any, x: number, y: number, h: number) => number
  empresa: string
  titulo: string
  /** Lo que va a la izquierda del pie: por ejemplo, la fecha de generación. */
  pie: string
}

export class Informe {
  /** Dónde va el siguiente renglón de la hoja actual. */
  y = Y_INICIO
  /** Una marca por hoja: si tiene contenido o solo encabezado. */
  private conContenido: boolean[] = [false]
  private conCabecera: boolean[] = [false]

  constructor(private doc: any, private o: OpcionesInforme) {}

  /** Hoja actual con contenido: lo que sirve para no dejar hojas vacías. */
  private marcar() {
    this.conContenido[this.conContenido.length - 1] = true
  }

  private txt(s: string, x: number, y: number, size: number, color: RGB,
              bold = false, align: 'left' | 'center' | 'right' = 'left') {
    this.doc.setFontSize(size)
    this.doc.setFont('helvetica', bold ? 'bold' : 'normal')
    this.doc.setTextColor(...color)
    this.doc.text(s, x, y, { align })
  }

  private cabecera() {
    const { doc, o } = this
    doc.setFillColor(...PAL.navy); doc.rect(0, 0, W, 18, 'F')
    const xt = o.marcaEnFranja(doc, o.marca, ML, 4.5, 9)
    this.txt(o.empresa, xt, 8, 7, PAL.teal, true)
    this.txt(o.titulo.toUpperCase(), xt, 13.5, 8, PAL.white, true)
    this.y = Y_INICIO
  }

  /**
   * Empieza la hoja siguiente. Solo añade una hoja si la actual ya tiene algo
   * escrito; si no, pone el encabezado en la que está. Así nunca sale una
   * hoja en blanco por un salto que no dibujó nada.
   */
  nueva() {
    if (this.conContenido[this.conContenido.length - 1]) {
      this.doc.addPage()
      this.conContenido.push(false)
      this.conCabecera.push(false)
    }
    const i = this.conContenido.length - 1
    if (!this.conCabecera[i]) { this.cabecera(); this.conCabecera[i] = true }
  }

  /** La portada la dibuja quien llama en la hoja 1: esa hoja ya cuenta como contenido, sin encabezado. */
  portadaHecha() {
    this.marcar()
  }

  /** Si no cabe el bloque que viene, pasa a la hoja siguiente antes de dibujarlo. */
  hueco(alto: number) {
    if (this.y + alto > Y_TOPE) this.nueva()
  }

  seccion(titulo: string) {
    this.doc.setFontSize(9); this.doc.setFont('helvetica', 'bold')
    const lineas = this.doc.splitTextToSize(titulo.toUpperCase(), CW - 10) as string[]
    const alto = lineas.length * 4.2 + 4
    this.hueco(alto + 6)
    this.marcar()
    const { doc } = this
    doc.setFillColor(...PAL.light); doc.rect(ML, this.y, CW, alto, 'F')
    doc.setFillColor(...PAL.blue); doc.rect(ML, this.y, 2.6, alto, 'F')
    lineas.forEach((l, i) => this.txt(l, ML + 5, this.y + 4.6 + i * 4.2, 9, PAL.navy, true))
    this.y += alto + 4
  }

  subtitulo(t: string) {
    this.hueco(9)
    this.marcar()
    this.txt(t, ML, this.y + 3.5, 8, PAL.navy, true)
    this.y += 6.2
  }

  parrafo(t: string, o: { size?: number; color?: RGB; bold?: boolean; sangria?: number; espacio?: number } = {}) {
    const size = o.size ?? 8
    const sangria = o.sangria ?? 0
    const lh = mm(size) * 1.45
    this.doc.setFontSize(size); this.doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
    const lineas = this.doc.splitTextToSize(t, CW - sangria) as string[]
    for (const l of lineas) {
      this.hueco(lh)
      this.marcar()
      this.txt(l, ML + sangria, this.y + lh * 0.75, size, o.color ?? PAL.dark, o.bold)
      this.y += lh
    }
    this.y += o.espacio ?? 1.6
  }

  /**
   * Un bloque de texto sobre fondo claro, con una barra de color a la
   * izquierda. Es donde va el análisis: cada párrafo es un renglón con su
   * fondo, y el bloque sigue en la hoja siguiente si no cabe.
   */
  caja(parrafos: string[], color: RGB = PAL.blue) {
    const size = 7.8
    const lh = mm(size) * 1.45
    this.doc.setFontSize(size); this.doc.setFont('helvetica', 'normal')
    // Un análisis corto no se parte entre hojas: si no cabe completo, pasa entero a la hoja siguiente.
    const renglones = parrafos.reduce((n, p) => n + (this.doc.splitTextToSize(p, CW - 9) as string[]).length, 0)
    const alto = renglones * (lh + 0.6) + parrafos.length * 1.4 + 1.5
    if (alto <= 70) this.hueco(alto)
    for (const p of parrafos) {
      const lineas = this.doc.splitTextToSize(p, CW - 9) as string[]
      for (const l of lineas) {
        this.hueco(lh + 0.6)
        this.marcar()
        this.doc.setFillColor(...PAL.light); this.doc.rect(ML, this.y, CW, lh + 0.6, 'F')
        this.doc.setFillColor(...color); this.doc.rect(ML, this.y, 1.4, lh + 0.6, 'F')
        this.txt(l, ML + 4.5, this.y + lh * 0.75 + 0.3, size, PAL.dark)
        this.y += lh + 0.6
      }
      this.y += 1.4
    }
    this.y += 1.5
  }

  /**
   * Barras horizontales. Cada renglón lleva su etiqueta completa (si es larga
   * ocupa dos o tres líneas, no se corta) y su número con el porcentaje.
   */
  barras(filas: { etiqueta: string; n: number; pct: number; color?: RGB }[],
         o: { base?: string; color?: RGB; limite?: number } = {}) {
    const lista = filas.slice(0, o.limite ?? 16)
    if (!lista.length) { this.parrafo('Sin respuestas todavía.', { color: PAL.gray, size: 7.5 }); return }
    const max = Math.max(1, ...lista.map(f => f.n))
    const LBL = 66, VAL = 26
    const AREA = CW - LBL - VAL
    this.doc.setFontSize(7.4)
    for (const f of lista) {
      const lineas = this.doc.splitTextToSize(f.etiqueta, LBL - 3) as string[]
      const alto = Math.max(6.2, lineas.length * 3.3 + 2.8)
      this.hueco(alto)
      this.marcar()
      lineas.forEach((l, i) => this.txt(l, ML, this.y + 3.5 + i * 3.3, 7.4, PAL.dark))
      const yb = this.y + alto / 2 - 1.3
      this.doc.setFillColor(...PAL.light); this.doc.rect(ML + LBL, yb, AREA, 2.6, 'F')
      const ancho = f.n > 0 ? Math.max(0.8, (f.n / max) * AREA) : 0
      this.doc.setFillColor(...(f.color ?? o.color ?? PAL.blue))
      if (ancho > 0) this.doc.rect(ML + LBL, yb, ancho, 2.6, 'F')
      this.txt(`${f.n} · ${f.pct}%`, W - MR, this.y + alto / 2 + 1.1, 7.4, PAL.navy, true, 'right')
      this.y += alto
    }
    if (o.base) this.parrafo(o.base, { size: 6.6, color: PAL.gray, espacio: 2.5 })
    else this.y += 2
  }

  /** Cuatro cifras grandes en fila (o menos). */
  kpis(items: { rot: string; val: string; color?: RGB }[]) {
    if (!items.length) return
    const cols = Math.min(items.length, 4)
    const gap = 4
    const w = (CW - gap * (cols - 1)) / cols
    for (let r = 0; r * cols < items.length; r++) {
      this.hueco(22)
      this.marcar()
      items.slice(r * cols, r * cols + cols).forEach((k, i) => {
        const x = ML + i * (w + gap)
        this.doc.setFillColor(...PAL.light); this.doc.rect(x, this.y, w, 18, 'F')
        this.doc.setFillColor(...(k.color ?? PAL.blue)); this.doc.rect(x, this.y, w, 1.2, 'F')
        this.txt(k.val, x + w / 2, this.y + 10.2, 12, k.color ?? PAL.navy, true, 'center')
        this.txt(k.rot.toUpperCase(), x + w / 2, this.y + 15.6, 5.6, PAL.gray, true, 'center')
      })
      this.y += 21
    }
  }

  /**
   * Tabla que se parte entre hojas: cada fila entera va a una hoja, y la
   * cabecera se repite en la hoja nueva.
   */
  tabla(cabeza: string[], filas: string[][], anchos: number[], o: { size?: number } = {}) {
    const size = o.size ?? 7
    const lh = mm(size) * 1.42
    const { doc } = this
    const dibujaCabeza = () => {
      doc.setFillColor(...PAL.navy); doc.rect(ML, this.y, CW, 6, 'F')
      let x = ML
      cabeza.forEach((c, i) => { this.txt(c, x + 1.6, this.y + 4.1, 7, PAL.white, true); x += anchos[i] })
      this.y += 6
    }
    this.hueco(6 + lh * 2)
    this.marcar()
    dibujaCabeza()
    filas.forEach((fila, ri) => {
      doc.setFontSize(size); doc.setFont('helvetica', 'normal')
      const celdas = fila.map((c, i) => doc.splitTextToSize(String(c ?? ''), anchos[i] - 3) as string[])
      const lineasMax = Math.max(1, ...celdas.map(c => c.length))
      const alto = lineasMax * lh + 2.4
      if (this.y + alto > Y_TOPE) { this.nueva(); dibujaCabeza() }
      this.marcar()
      if (ri % 2 === 1) { doc.setFillColor(...PAL.light); doc.rect(ML, this.y, CW, alto, 'F') }
      let x = ML
      celdas.forEach((lineas, i) => {
        lineas.forEach((l, k) => this.txt(l, x + 1.6, this.y + 3.4 + k * lh, size, PAL.dark))
        x += anchos[i]
      })
      doc.setDrawColor(...PAL.light); doc.line(ML, this.y + alto, ML + CW, this.y + alto)
      this.y += alto
    })
    this.y += 3
  }

  /**
   * Pone el pie en cada hoja y quita las que hayan quedado sin contenido.
   * Debe llamarse al final, cuando ya no se va a escribir nada más.
   */
  finalizar(conPortada: boolean) {
    const { doc } = this
    for (let i = this.conContenido.length; i >= 1; i--) {
      if (!this.conContenido[i - 1] && this.conContenido.length > 1) {
        doc.deletePage(i)
        this.conContenido.splice(i - 1, 1)
      }
    }
    const total = doc.getNumberOfPages()
    for (let i = 1; i <= total; i++) {
      if (i === 1 && conPortada) continue
      doc.setPage(i)
      doc.setDrawColor(...PAL.teal); doc.setLineWidth(0.3)
      doc.line(ML, H - 10, W - MR, H - 10)
      this.txt(this.o.pie, ML, H - 6, 7, PAL.gray)
      this.txt(`Pág. ${i} de ${total}`, W - MR, H - 6, 7, PAL.gray, false, 'right')
    }
  }
}
