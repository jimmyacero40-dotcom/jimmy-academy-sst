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
  criteriosDe, criteriosDeLaHoja, contar, contarTodo, lugarDe, sinUsar,
  criteriosVigentes, textoHallazgo,
  esDoble, opcionesDe,
  type CortesEncabezado,
  PERIODICIDADES_FORMATO,
  type TablaFinal, type Firma,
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
/** Carta acostada, que es como van casi todos los formatos de la casa. */
const W = 279.4, H = 215.9, M = 5.5
/** Carta de pie, para los formatos que llevan un solo elemento por hoja. */
const W_VERT = 215.9, H_VERT = 279.4

/** El grueso de los bordes, como en la hoja: unos van finos y otros gruesos. */
const FINO = 0.17, GRUESO = 0.5

/**
 * El alto de cada fila del Excel, en puntos.
 *
 * Son los del archivo, no inventados. Se escalan todos por igual para que la
 * hoja entera entre en la página sin que se desarme la proporción.
 */
/**
 * Lo que hay que dejar libre para la firma: la raya, el rótulo debajo, el
 * nombre de quien firma y, sobre todo, sitio para firmar a mano. Si no cabe
 * en lo que queda de hoja, el bloque entero pasa a la siguiente: una firma
 * aplastada contra la tabla no sirve.
 */
const ALTO_PARA_FIRMAR = 24
/**
 * Lo menos con lo que una firma sigue siendo una firma: menos que esto, el
 * cierre se va a una hoja nueva en vez de aplastarse.
 */
const FIRMA_MINIMA = 17
/** Las medidas del recuadro de observaciones, para medirlo y para pintarlo. */
const OBS_ARRIBA = 5.4
const OBS_ABAJO = 2.6
const TAM_OBS_TIT = 7
const TAM_OBS = 6.5

const FILAS_POR_DEFECTO = {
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
/**
 * Los altos de la hoja de pie, en puntos de Excel, del AVC-FR21.
 *
 * Esta hoja no es una matriz: lleva un solo elemento y los criterios bajan
 * uno por uno, agrupados en bloques, cada bloque con su total. Debajo va el
 * plan de acción, que es lo que sale de los criterios en no cumple.
 */
const FILAS_V = {
  titulo: 45, rotuloDoc: 19, valorDoc: 19, respiro: 9,
  datos: 35,            // tres filas iguales: fecha, responsable y lugar
  indicaciones: 48,
  grupoTitulo: 25, cabecera: 25, criterio: 30, total: 24,
  totalGeneral: 29,
  planTitulo: 24, planCabecera: 27, planFila: 50,
  antesFirma: 14, firma: 28,
}

/**
 * Los cortes de la hoja de pie que valen si el formato no trae los suyos.
 * Son los del AVC-FR21, el primero que se dibujó así.
 */
const COLS_V_POR_DEFECTO = {
  doc: [24.0, 56.9, 86.2, 115.2, 136.5, 170.2],
  datos: [24.0, 79.8, 101.0, 129.4],
  total: 170.2,
  numero: 4.8,          // columna A
  aspecto: 73.3,        // hasta F
  c: 79.8, nc: 86.2, na: 92.6,
  observaciones: 170.2, // de J a AC
  // El plan de acción: N°, actividad, responsable y el registro de la Matriz.
  planActividad: 133.0, planResponsable: 153.2, planRegistro: 170.2,
}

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
/** Lo mismo para la hoja de columnas: los del AVC-FR42. */
const COLS_T_POR_DEFECTO = {
  rotulo: 5.1, numero: 9.8, aspecto: 31.6, porElemento: 44.67,
  fraccionMarca: 0.2,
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

/**
 * El nombre del archivo que se baja: el de la inspección y su fecha, como en
 * «Inspección integral de almacén 30-12-2026.pdf». No lleva el código del formato.
 */
function nombreDelArchivo(
  formato: { nombre?: string | null; codigo?: string | null },
  fecha: string | null | undefined,
): string {
  const dia = fecha ? fecha.slice(0, 10).split('-').reverse().join('-') : ''
  const base = [formato.nombre || formato.codigo || 'Inspección', dia].filter(Boolean).join(' ')
  return `${base}.pdf`.replace(/[\\/:*?"<>|]/g, '-')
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

  const formatoCrudo = (inspeccion.formato ?? {}) as Formato
  // El formato de reservorios lleva un solo elemento por hoja y va de pie.
  const vertical = formatoCrudo.orientacion === 'un-elemento-por-hoja'
  // Una hoja de un elemento por renglón suele ir acostada, pero la de
  // señalización va de pie: es angosta y larga.
  // Hay formatos que no son una tabla de criterios sino un formulario con
  // secciones, como el de inspecciones no planeadas.
  const CH = formatoCrudo.cortes_h ?? null
  const dePie = vertical || CH != null || formatoCrudo.cortes_f?.dePie === true
  const doc = new jsPDF({
    orientation: dePie ? 'portrait' : 'landscape',
    unit: 'mm', format: 'letter',
  })
  // De aquí en adelante W y H son los de ESTA hoja, no los de la casa.
  const W = dePie ? W_VERT : 279.4
  const H = dePie ? H_VERT : 215.9

  const formato = formatoCrudo
  // La hoja se dibuja entera, con todas sus columnas: en el papel están,
  // aunque esta vez no se hayan usado. Para contar y para saber qué falta
  // valen solo las que se nombraron, que son las que se revisaron.
  const criteriosTodos = criteriosDe({ grupos: formato.grupos ?? [] })
  const criterios = criteriosDeLaHoja(formato, inspeccion.items ?? [])
  // Cada formato reparte el ancho de su hoja a su manera.
  // Cada formato reparte su hoja como la reparte su Excel. Lo que no diga,
  // va como el de extintores, que fue el primero.
  const CF = formato.cortes_f ?? null
  /**
   * Hay formatos cuyas columnas van en blanco en el Excel y se nombran al
   * diligenciar, como las diez de EPP. El nombre se guarda en las notas del
   * primer renglón, con la clave «titulo.» más el id del criterio.
   */
  const nombreDe = (cr: { id: string; titulo: string }) =>
    formato.criterios_nombrables
      ? String((items[0]?.notas ?? {})['titulo.' + cr.id] ?? '')
      : cr.titulo
  const FILAS = { ...FILAS_POR_DEFECTO, ...(CF?.filas ?? {}) }
  const ENC_POR_DEFECTO = {
    logo: 22.8,
    doc: [63.1, 103.6, 153.0, 228.4, 320.5],
    campos: ['fecha', 'lugar', 'hora'] as ('fecha' | 'hora' | 'lugar')[],
    datos: [[0, 63.1, 103.6], [103.6, 127.4, 172.2], [172.2, 203.5, 253.3]],
    periodicidad: [253.3, 269.9, 286.5, 294.8, 311.4, 319.7],
    filasDeDatos: 2,
  } as CortesEncabezado
  const ENC: CortesEncabezado = formato.cortes_f?.encabezado
    ?? formato.cortes_t?.encabezado
    ?? ENC_POR_DEFECTO
  const COLS_V = { ...COLS_V_POR_DEFECTO, ...(formato.cortes_v ?? {}) }
  const COLS_T = { ...COLS_T_POR_DEFECTO, ...(formato.cortes_t ?? {}) }
  const items = inspeccion.items ?? []
  const grupos = (formato.grupos ?? []).filter(g => g.criterios.length)
  // Los renglones que trae impresa la hoja de ESTE formato. Lo que sobre va
  // en blanco; lo que no quepa abre hoja nueva con su encabezado.
  const POR_HOJA = Math.max(1, Number(formato.filas_elemento) || POR_HOJA_POR_DEFECTO)

  // Las dos tablas de colores de las señales van una al lado de la otra,
  // como en el Excel, no apiladas.
  const conDibujo = formato.cortes_f?.dibujoIndicaciones != null
  const [fotoLogo, fotoFirma, fotoPie, fotoIndic, fotoIndic2, fotoResp] = await Promise.all([
    comoDato(logo), comoDato(inspeccion.firma), comoDato(formato.pie_imagen),
    comoDato(conDibujo ? '/formatos/fr23-senales-arriba.png' : null),
    comoDato(conDibujo ? '/formatos/fr23-senales-abajo.png' : null),
    comoDato(inspeccion.firma_responsable_lugar ?? null),
  ])
  const [medLogo, medFirma, medPie, medIndic, medIndic2, medResp] = await Promise.all([
    medidas(fotoLogo), medidas(fotoFirma), medidas(fotoPie),
    medidas(fotoIndic), medidas(fotoIndic2), medidas(fotoResp),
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

  // El plan de acción trae siete renglones impresos, como el Excel; si los
  // no cumple son más, la hoja crece para que quepan todos.
  const PLAN_IMPRESOS = 7
  const noCumple = vertical
    ? criteriosVigentes(criterios, items[0]?.grupos_na)
        .filter(cr => (items[0]?.respuestas?.[cr.id]) === 'NC')
    : []
  const filasPlan = Math.max(PLAN_IMPRESOS, noCumple.length)

  const ptVertical =
    FILAS_V.titulo + FILAS_V.rotuloDoc + FILAS_V.valorDoc + FILAS_V.respiro
    + FILAS_V.datos * 3 + FILAS_V.indicaciones
    + grupos.reduce((acc, g) => acc
        + FILAS_V.grupoTitulo + FILAS_V.cabecera
        + g.criterios.length * FILAS_V.criterio + FILAS_V.total, 0)
    + FILAS_V.totalGeneral
    + FILAS_V.planTitulo + FILAS_V.planCabecera + filasPlan * FILAS_V.planFila
    + FILAS_V.antesFirma + FILAS_V.firma

  /**
   * Cómo se reparten los bloques de la hoja de pie entre las páginas.
   *
   * El Excel de estos formatos no cabe en una sola hoja: el de reservorios
   * ocupa dos y los integrales tres. Aplastarlos en una los dejaba
   * ilegibles, así que se miden a la escala con la que el Excel imprime y
   * se van pasando a la hoja siguiente cuando ya no caben. Cada hoja lleva
   * su encabezado completo, que es la regla de siempre.
   */
  const escalaV = (COLS_V.escala ?? 67) / 100
  /** De puntos de Excel a milímetros, a la escala de esta hoja. */
  const ptV = (n: number) => n * 0.3528 * escalaV

  const altoEncabezadoV =
    FILAS_V.titulo + FILAS_V.rotuloDoc + FILAS_V.valorDoc + FILAS_V.respiro
    + FILAS_V.datos * 3 + FILAS_V.indicaciones
  const altoDeBloque = (g: { criterios: unknown[] }) =>
    FILAS_V.grupoTitulo + FILAS_V.cabecera
    + g.criterios.length * FILAS_V.criterio + FILAS_V.total

  const caraDeLosBloques: number[][] = []
  if (vertical) {
    // El encabezado lo lleva solo la primera hoja, así que a partir de la
    // segunda cabe más: es como se imprime el Excel, que tampoco lo repite.
    const cabenMm = (primera: boolean) =>
      H - M * 2 - (primera ? ptV(altoEncabezadoV) : 0)
    let cara: number[] = []
    let usado = 0
    grupos.forEach((g, i) => {
      const alto = ptV(altoDeBloque(g))
      if (cara.length && usado + alto > cabenMm(!caraDeLosBloques.length)) {
        caraDeLosBloques.push(cara); cara = []; usado = 0
      }
      cara.push(i); usado += alto
    })
    if (cara.length) caraDeLosBloques.push(cara)
    if (!caraDeLosBloques.length) caraDeLosBloques.push([])
  }

  const totalChars = vertical ? COLS_V.total : transpuesta
    ? COLS_T.rotulo + COLS_T.numero + COLS_T.aspecto + POR_HOJA * COLS_T.porElemento
    : (formato.cortes_f?.total
      ?? colsIdent.reduce((s, c) => s + anchoCol(c), 0)
        + criteriosTodos.length * ANCHO_CRITERIO)
  const totalPt = vertical ? ptVertical : transpuesta
    ? FILAS_T.titulo + FILAS_T.rotuloDoc + FILAS_T.valorDoc + FILAS_T.respiro
      + FILAS_T.datos1 + FILAS_T.datos2 + FILAS_T.indicaciones
      + FILAS_T.elementoTitulo
      + Math.max(1, (formato.columnas_elemento ?? []).flatMap(b => b.columnas ?? []).length)
        * (FILAS_T.lugarRotulo + FILAS_T.lugarValor)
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
  const bordeX: number[] = CF
    ? CF.ident.map(v => M + ex(v))
    : [M]
  if (!CF) for (const c of colsIdent) bordeX.push(bordeX[bordeX.length - 1] + ex(anchoCol(c)))
  const xIdentFin = bordeX[bordeX.length - 1]
  /**
   * La primera columna de estas hojas es el número del renglón, que no es
   * un dato del elemento sino la numeración de la hoja. Por eso las
   * columnas que sí describen el elemento empiezan una después.
   */
  const sinNumero = CF?.sinNumero === true
  const desdeIdent = CF && !sinNumero ? 1 : 0
  const anchoCriterio = ex(ANCHO_CRITERIO)
  /** El borde izquierdo de la columna de criterio número i. */
  const xCriterio = (i: number) => CF
    ? M + ex(CF.criterios[Math.min(i, CF.criterios.length - 1)])
    : xIdentFin + i * anchoCriterio
  /** Lo que mide esa columna: en el Excel no todas miden lo mismo. */
  const anchoCrit = (i: number) => CF
    ? xCriterio(i + 1) - xCriterio(i)
    : anchoCriterio
  /** Donde arranca la columna de observaciones, si el formato la trae. */
  const xObsFila = CF?.observaciones != null
    ? M + ex(CF.criterios[CF.criterios.length - 1]) : null
  const DER = transpuesta ? W - M
    : CF ? M + ex(CF.total)
    : xIdentFin + criteriosTodos.length * anchoCriterio

  // ── Los cortes de la hoja transpuesta ──
  const xRotuloT = M + ex(COLS_T.rotulo ?? 0)
  const xNumeroT = xRotuloT + ex(COLS_T.numero)
  const xAspectoT = xNumeroT + ex(COLS_T.aspecto)
  const anchoElemT = ex(COLS_T.porElemento)
  /** Dónde empieza la columna del elemento n de la hoja. */
  const xElemT = (n: number) => xAspectoT + n * anchoElemT
  // Dentro de un elemento: tres casillas de calificación y la de
  // observaciones, como en el Excel.
  const anchoMarcaT = anchoElemT * (COLS_T.fraccionMarca ?? 0.2)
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
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal')
    // Ninguna palabra se parte a la mitad: si la más larga no cabe en la
    // casilla, el texto se achica hasta que quepa. Un rótulo partido como
    // «Ver sió n» no está en el formato y no debe salir.
    const tam = (() => {
      const pedido = o.size ?? 6.5
      const limpio = soloLoQueDibuja(s)
      if (w <= 3) return pedido
      // Se prueba el tamaño pedido y, si al repartir el texto en líneas
      // alguna palabra se queda cortada, se baja hasta que no pase.
      const cabeEntero = (t: number) => {
        doc.setFontSize(t)
        const lineas = doc.splitTextToSize(limpio, w - 2) as string[]
        return lineas.join(' ').replace(/\s+/g, ' ').trim()
          === limpio.replace(/\s+/g, ' ').trim()
      }
      let t = pedido
      for (let i = 0; i < 12 && !cabeEntero(t); i++) t = Math.max(3, t * 0.88)
      return t
    })()
    doc.setFontSize(tam)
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
    const xLogoFin = M + ex(ENC.logo)
    const wLogo = xLogoFin - M
    celda(M, y, wLogo, hLogo, fotoLogo ? '' : empresa,
      { bold: true, size: 7, grueso: { top: true, left: true, bottom: true } })
    imagen(fotoLogo, medLogo, M + 2, y + 2, wLogo - 4, hLogo - 4)

    celda(xLogoFin, y, DER - xLogoFin, hTit,
      (formato.nombre ?? 'Inspección').toUpperCase(),
      { bold: true, size: 12, grueso: { top: true, right: true } })

    // Los cinco rótulos del control del documento, con los cortes de la hoja.
    const cortes = [xLogoFin, ...ENC.doc.slice(0, -1).map(v => M + ex(v)), DER]
    // Los rótulos van tal cual los escribe el Excel, que no los escribe igual
    // en todos: unos dicen «Fecha Elaboración» y otros «Fecha de Elaboración».
    // El cuarto dice cuándo se elaboró el formato, no nada de quien inspecciona.
    const ROTS = ENC.rotulos
      ?? ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión']
    const docFilas: [string, string][] = [
      [ROTS[0], formato.version ?? '1'],
      [ROTS[1], formato.codigo ?? ''],
      [ROTS[2], 'SST'],
      [ROTS[3], ddmmaaaa(formato.fecha_responsable)],
      [ROTS[4], ddmmaaaa(formato.fecha_revision)],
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
    const cuantasDatos = ENC.filasDeDatos ?? 2
    const h1 = pt(FILAS.datos1), h2 = pt(FILAS.datos2)
    const yFila2 = y + h1
    const yFila3 = yFila2 + h2
    const xPer = M + ex(ENC.periodicidad[0])
    const par = (
      c0: number, c1: number, c2: number, y0: number, h: number,
      rot: string, valor: string, izq = false,
    ) => {
      const abajo = y0 === yFila2
      const x0 = M + ex(c0), x1 = M + ex(c1), x2 = M + ex(c2)
      rotulo(x0, y0, x1 - x0, h, rot,
        { grueso: { left: izq, top: !abajo, bottom: abajo } })
      celda(x1, y0, x2 - x1, h, valor,
        { size: 7.5, alinear: 'center', grueso: { top: !abajo, bottom: abajo } })
    }

    // Qué va en cada hueco, que no es igual en todos los formatos: en unos
    // el lugar va antes de la hora y en otros al revés.
    const DE_ARRIBA = {
      fecha: ['FECHA DE LA INSPECCIÓN', ddmmaaaa(inspeccion.fecha)],
      lugar: ['LUGAR', lugarDe(inspeccion)],
      hora: ['HORA INSPECCIÓN', inspeccion.hora ?? ''],
    }
    // La fila de abajo no sigue el orden de la de arriba: va siempre en su
    // propio orden, el que tenga la hoja.
    const DE_ABAJO: Record<string, [string, string]> = {
      responsable: [ENC.rotuloResponsable ?? 'RESPONSABLE DE LA INSPECCIÓN',
    inspeccion.responsable_nombre ?? ''],
      cargo: ['CARGO', inspeccion.responsable_cargo ?? ''],
      responsable_lugar: ['RESPONSABLE DEL LUGAR', inspeccion.responsable_lugar ?? ''],
      area: ['ÁREA', inspeccion.finca_nombre ?? ''],
    }
    const ABAJO = ENC.abajo ?? ['responsable', 'cargo', 'responsable_lugar']
    if (cuantasDatos >= 3) {
      // Tres filas: fecha y hora arriba, responsable y cargo en medio, y el
      // lugar con su responsable abajo, que es como está en esa hoja.
      const [a0, a1, a2] = ENC.datos[0]
      const [b0, b1, b2] = ENC.datos[1]
      par(a0, a1, a2, y, h1, 'FECHA DE LA INSPECCIÓN', ddmmaaaa(inspeccion.fecha), true)
      par(b0, b1, b2, y, h1, 'HORA', inspeccion.hora ?? '')
      par(a0, a1, a2, yFila2, h2, ENC.rotuloResponsable ?? 'RESPONSABLE DE LA INSPECCIÓN',
        inspeccion.responsable_nombre ?? '', true)
      par(b0, b1, b2, yFila2, h2, 'CARGO', inspeccion.responsable_cargo ?? '')
      par(a0, a1, a2, yFila3, h2, 'LUGAR', lugarDe(inspeccion), true)
      par(b0, b1, b2, yFila3, h2, 'RESPONSABLE DEL LUGAR',
        inspeccion.responsable_lugar ?? '')
    } else {
      ENC.campos.forEach((campo, i) => {
        const [c0, c1, c2] = ENC.datos[i]
        const [rotA, valA] = DE_ARRIBA[campo]
        par(c0, c1, c2, y, h1, rotA, valA, i === 0)
        const deAbajo = DE_ABAJO[ABAJO[i] ?? '']
        if (deAbajo) par(c0, c1, c2, yFila2, h2, deAbajo[0], deAbajo[1], i === 0)
      })
    }

    // La periodicidad: el rótulo a lo alto de las dos filas y las cuatro
    // opciones con su casilla, la X en rojo donde va.
    const hDatos = h1 + h2 * (cuantasDatos - 1)
    // En unas hojas el rótulo va a la izquierda de las dos filas de
    // opciones y en otras encima, abarcándolas: entonces las opciones bajan
    // una fila y el de al lado no se dibuja.
    const rotuloArriba = ENC.rotuloArriba === true
    if (rotuloArriba) {
      const xi = M + ex(ENC.periodicidad[0])
      rotulo(xi, y, M + ex(ENC.periodicidad[5]) - xi, h1,
        'PERIODICIDAD DE INSPECCIÓN',
        { size: 5.6, grueso: { top: true, right: true } })
    } else {
      rotulo(xPer, y, M + ex(ENC.periodicidad[1]) - xPer, hDatos,
        'PERIODICIDAD DE INSPECCIÓN',
        { size: 4.3, grueso: { left: true, top: true, bottom: true } })
    }
    PERIODICIDADES_FORMATO.forEach((o, i) => {
      const fila = i % 2, col = Math.floor(i / 2)
      const P = ENC.periodicidad
      const c0 = col === 0 ? P[1] : P[3]
      const c1 = col === 0 ? P[2] : P[4]
      const c2 = col === 0 ? P[3] : P[5]
      // Las dos filas de periodicidad van en las dos últimas filas de datos:
      // con dos filas, en la primera y la segunda; con tres, en la segunda y
      // la tercera, que es donde las pone el Excel.
      const yy = cuantasDatos >= 3 || rotuloArriba
        ? (fila === 0 ? yFila2 : yFila3)
        : (fila === 0 ? y : yFila2)
      const h = cuantasDatos < 3 && fila === 0 && !rotuloArriba ? h1 : h2
      const bordes = {
        top: fila === 0 && cuantasDatos < 3 && !rotuloArriba,
        bottom: fila === 1,
      }
      const p0 = M + ex(c0), p1 = M + ex(c1), p2 = M + ex(c2)
      rotulo(p0, yy, p1 - p0, h, o.nombre.toUpperCase(),
        { size: 5, grueso: bordes })
      // La X de la periodicidad va en rojo, como en el formato. Todo lo
      // demás que se diligencia —X, C, NC, NA— va en negro.
      celda(p1, yy, p2 - p1, h, inspeccion.periodicidad === o.id ? 'X' : '',
        { bold: true, size: 9, color: C.rojo, grueso: { ...bordes, right: col === 1 } })
    })
    y += hDatos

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
    const enFila = CF?.indicacionesEnFila === true
    const altoEnc = (enFila ? 0 : hInd) + hBan + hCrit

    // Con las indicaciones en su propia fila, la tabla arranca debajo; la
    // fila de indicaciones se dibuja más abajo, a esta altura.
    const yIndic = y
    if (enFila) y += hInd

    // La casilla del número, que abarca las filas de la cabecera. La hoja
    // de extintores no la lleva: empieza por la identificación.
    if (CF && !sinNumero) {
      celda(bordeX[0], y, bordeX[1] - bordeX[0], altoEnc, 'No',
        { bold: true, size: 6.5, fondo: C.crema,
          grueso: { top: true, left: true, bottom: true } })
    }

    let n = desdeIdent
    for (const banda of bandas) {
      const x0 = bordeX[n], x1 = bordeX[n + banda.columnas.length]
      // Una columna de varias casillas: el título arriba y las opciones
      // debajo, como el tipo de señal.
      const deCasillas = banda.columnas.find(col => col.casillas?.length)
      if (deCasillas && banda.columnas.length === 1) {
        const ops = deCasillas.casillas ?? []
        const hTitBanda = altoEnc - hCrit
        celda(x0, y, x1 - x0, hTitBanda, deCasillas.etiqueta.toUpperCase(),
          { bold: true, size: 6.5, fondo: C.crema, grueso: { top: true, left: true } })
        const w = (x1 - x0) / ops.length
        ops.forEach((op, k) => {
          celda(x0 + k * w, y + hTitBanda, w, hCrit, op,
            { bold: true, size: 5, fondo: C.crema,
              grueso: { bottom: true, right: k === ops.length - 1 } })
        })
        n += banda.columnas.length
        continue
      }
      if (banda.titulo) {
        celda(x0, y, x1 - x0, altoEnc - hCrit, banda.titulo,
          { bold: true, size: 6.5, fondo: C.crema, grueso: { top: true, left: true } })
        banda.columnas.forEach((col, k) => {
          celda(bordeX[n + k], y + altoEnc - hCrit, bordeX[n + k + 1] - bordeX[n + k], hCrit,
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
    const finIndic = enFila ? DER : (xObsFila ?? DER)
    const x0Indic = enFila ? M : xIdentFin
    // Donde el Excel pone un dibujo junto a las indicaciones —las tablas de
    // colores y ejemplos de cada señal—, el texto ocupa solo su parte y el
    // dibujo el resto, con sus colores y sus logos, como en el formato.
    const xDibujo = CF?.dibujoIndicaciones != null && fotoIndic
      ? M + ex(CF.dibujoIndicaciones) : null
    celda(x0Indic, yIndic, (xDibujo ?? finIndic) - x0Indic, hInd,
      formato.indicaciones ? 'Indicaciones: ' + formato.indicaciones : '',
      { size: enFila ? 5.6 : 6, alinear: enFila ? 'left' : 'center',
        grueso: { top: true, left: true,
          right: xDibujo == null && (enFila || xObsFila == null) } })
    if (xDibujo != null && fotoIndic) {
      celda(xDibujo, yIndic, finIndic - xDibujo, hInd, '',
        { grueso: { top: true, right: true } })
      // Una tabla a cada lado, repartiéndose el ancho por igual.
      const mitad = (finIndic - xDibujo) / 2
      imagen(fotoIndic, medIndic, xDibujo + 1.5, yIndic + 1.5, mitad - 3, hInd - 3)
      if (fotoIndic2) {
        imagen(fotoIndic2, medIndic2, xDibujo + mitad + 1.5, yIndic + 1.5,
          mitad - 3, hInd - 3)
      }
    }

    // La columna de observaciones, que en el Excel abarca las tres filas de
    // la cabecera: indicaciones, banda y nombres de criterio.
    if (xObsFila != null) {
      celda(xObsFila, y, DER - xObsFila, altoEnc, 'OBSERVACIONES',
        { bold: true, size: 6.5, fondo: C.crema,
          grueso: { top: true, left: true, right: true, bottom: true } })
    }

    let indice = 0
    for (const g of grupos) {
      const nCr = g.criterios.length
      if ((g.respuesta !== 'doble' || formato.criterios_nombrables)
        && !g.criterios.some(x => (x as { enCasillas?: boolean }).enCasillas)) {
        rotulo(xCriterio(indice), (enFila ? y : y + hInd),
          xCriterio(indice + nCr) - xCriterio(indice), hBan,
          g.titulo.toUpperCase(),
          { size: 6, grueso: { left: true, right: indice + nCr === criteriosTodos.length } })
      }
      g.criterios.forEach((crudo, k) => {
        const i = indice + k
        const cr = criteriosTodos[i] ?? crudo
        // Dónde arranca la cabecera de columna: debajo de las indicaciones,
        // salvo cuando estas van en su propia fila y la tabla ya empezó.
        const yT = enFila ? y : y + hInd
        const bordes = { bottom: true, left: k === 0,
          right: i === criteriosTodos.length - 1 }
        // Girado solo donde el Excel lo gira: en el de extintores la columna
        // es angosta y no cabe de otro modo; en los de camillas y kit de
        // derrames el nombre va derecho, en varias líneas.
        if (cr.enCasillas) {
          // Una casilla para C, otra para NC y otra para NA.
          const w = anchoCrit(i), x0 = xCriterio(i)
          celda(x0, yT, w, hBan, cr.titulo.toUpperCase(),
            { bold: true, size: 6, fondo: C.crema,
              grueso: { top: true, left: k === 0, right: bordes.right } })
          ;['C', 'NC', 'NA'].forEach((op, j) => {
            celda(x0 + j * (w / 3), yT + hBan, w / 3, hCrit, op,
              { bold: true, size: 5.4, fondo: C.crema,
                grueso: { bottom: true, left: k === 0 && j === 0,
                  right: bordes.right && j === 2 } })
          })
        } else if (esDoble(cr)) {
          // El nombre arriba, abarcando las dos casillas, y debajo cómo se
          // responde: una X en la que corresponda.
          const w = anchoCrit(i), x0 = xCriterio(i)
          // Con columnas nombrables el nombre va en su propia fila, debajo
          // de la banda del grupo, y las casillas en la suya.
          const hCas = FILAS.casillas != null ? pt(FILAS.casillas) : hCrit * 0.58
          const hNom = formato.criterios_nombrables ? hCrit - hCas : hCrit * 0.42
          celda(x0, formato.criterios_nombrables ? yT + hBan : yT,
            w, formato.criterios_nombrables ? hNom : hBan + hNom, nombreDe(cr),
            { bold: true, size: 5.2, fondo: C.crema,
              grueso: { left: k === 0, right: bordes.right } })
          opcionesDe(cr).forEach((op, j) => {
            celda(x0 + j * (w / 2), yT + hBan + hNom,
              w / 2, formato.criterios_nombrables ? hCas : hCrit - hNom, op,
              { bold: true, size: 4.4, fondo: C.crema,
                grueso: { bottom: true, left: k === 0 && j === 0,
                  right: bordes.right && j === 1 } })
          })
        } else if (CF && CF.girar === false) {
          celda(xCriterio(i), yT + hBan, anchoCrit(i), hCrit, nombreDe(cr),
            { bold: true, size: 5.4, fondo: C.crema, grueso: bordes })
        } else {
          celdaGirada(xCriterio(i), yT + hBan, anchoCriterio, hCrit,
            nombreDe(cr), { grueso: bordes })
        }
      })
      indice += nCr
    }
    return y + altoEnc
  }

  // ── El pie: el dibujo, las observaciones y la firma ─────────────────
  /** Lo que va escrito en las observaciones: los hallazgos y lo anotado. */
  const textoDeObservaciones = () => {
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
    return lineas.length ? lineas.join('\n') : 'Sin hallazgos.'
  }

  const pie = (yDesde: number, ultima: boolean, conFirma = true) => {
    let y = yDesde + (transpuesta ? 0 : pt(FILAS.respiro2))

    // La hoja transpuesta mide su pie desde abajo: la firma necesita unos
    // nueve milímetros para la raya, el rótulo y el nombre, y su banda en el
    // Excel es más angosta que eso. Cuadrándola por puntos caía fuera del
    // papel y no se dibujaba. Las observaciones llenan lo que quede.
    // La firma se queda con lo que necesita y las observaciones con lo que
    // sobre: él lo pidió así, «si necesitas reducir las observaciones hazlo,
    // pero deja que la firma se vea».
    const queda = H - M - y
    const ALTO_FIRMA = conFirma
      ? Math.max(FIRMA_MINIMA, Math.min(ALTO_PARA_FIRMAR, queda - 7))
      : 0
    const hObsIdeal = transpuesta
      ? Math.max(12, H - M - ALTO_FIRMA - y)
      : pt(FILAS.observaciones)
    // Las observaciones se encogen para dejarle su sitio a la firma. Solo
    // cuando ni encogidas caben, el cierre pasa entero a la hoja siguiente:
    // una firma aplastada contra la tabla no sirve para firmar.
    const MINIMO_OBS = 7
    // Cuánto ocupa de verdad lo que hay que escribir: el rótulo, el
    // resultado y los hallazgos, de corrido.
    const xObsAqui = fotoPie ? cx(63.1) : M
    const necesita = (() => {
      if (!ultima) return 0
      doc.setFontSize(TAM_OBS); doc.setFont('helvetica', 'normal')
      const renglones = doc.splitTextToSize(
        soloLoQueDibuja(textoDeObservaciones()), DER - xObsAqui - 3)
      return OBS_ARRIBA + TAM_OBS_TIT * 0.3528 * 1.3
        + renglones.length * (TAM_OBS * 0.3528 * 1.15) + OBS_ABAJO
    })()
    let hObs = Math.min(Math.max(hObsIdeal, necesita), H - M - ALTO_FIRMA - y)
    // Si no cabe —ni el recuadro ni lo que va escrito en él—, el cierre pasa
    // entero a la hoja siguiente, donde sí hay sitio: las observaciones van
    // de corrido dentro de su casilla, nunca por fuera del formato.
    if (hObs < Math.max(MINIMO_OBS, Math.min(necesita, H - 2 * M - ALTO_FIRMA))) {
      doc.addPage()
      y = M
      hObs = Math.min(Math.max(hObsIdeal, necesita), H - M - ALTO_FIRMA - y)
    }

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

      // El resultado no está en el formato en papel, así que va dentro de las
      // observaciones: mide la inspección sin alterarle la hoja.
      //
      // Y todo esto tiene que caber en el recuadro, que a veces se encoge para
      // dejarle sitio a la firma: si no cabe, la letra se achica y lo que ni
      // así entre se corta, pero nada se sale del formato.
      const resultado = soloLoQueDibuja(
        `RESULTADO: ${pct === null ? 'sin calificar' : pct + '% de cumplimiento'}`
        + ` - ${items.filter(x => !sinUsar(x, criterios)).length} elemento(s) - C ${cuenta.c} - NC ${cuenta.nc}`
        + ` - NA ${cuenta.na} (el NA no entra en la cuenta)`)
      const cuerpo = soloLoQueDibuja(textoDeObservaciones())
      // Lo que queda libre entre el rótulo de arriba y la raya de abajo.
      const ARRIBA = OBS_ARRIBA, ABAJO = OBS_ABAJO
      const libre = Math.max(2, hObs - ARRIBA - ABAJO)
      // Se prueba de grande a pequeño hasta que el bloque entero quepa.
      let tam = TAM_OBS_TIT, tamCuerpo = TAM_OBS, renglones: string[] = []
      for (const t of [TAM_OBS_TIT, 6.4, 5.8, 5.2, 4.6, 4]) {
        tam = t; tamCuerpo = Math.max(4, t - 0.5)
        doc.setFontSize(tamCuerpo); doc.setFont('helvetica', 'normal')
        renglones = doc.splitTextToSize(cuerpo, DER - xObs - 3)
        const altoLinea = tamCuerpo * 0.3528 * 1.15
        if (tam * 0.3528 * 1.3 + renglones.length * altoLinea <= libre) break
      }
      const altoLinea = tamCuerpo * 0.3528 * 1.15
      const caben = Math.max(0,
        Math.floor((libre - tam * 0.3528 * 1.3) / altoLinea))

      doc.setFontSize(tam); doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(pct === null ? C.gris
        : pct >= 90 ? C.verdeOk : pct >= 70 ? C.ambar : C.rojo))
      doc.text(resultado, xObs + 1.5, y + ARRIBA + tam * 0.3528 * 0.9)

      if (caben > 0) {
        doc.setFontSize(tamCuerpo); doc.setFont('helvetica', 'normal')
        doc.setTextColor(...C.oscuro)
        doc.text(renglones.slice(0, caben),
          xObs + 1.5, y + ARRIBA + tam * 0.3528 * 1.3 + altoLinea * 0.85)
      }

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
    // El blanco encima de la raya es donde se firma: nunca menos de quince
    // milímetros, que es lo que ocupa una firma de mano. Si el formato deja
    // menos, se le quita a las observaciones, no a la firma.
    const hAntesFirma = Math.max(15, transpuesta
      ? ALTO_FIRMA * 0.6
      : pt(FILAS.blanco) + pt(FILAS.antesFirma))
    y += hObs + hAntesFirma
    const x0 = cx(103.6), x1 = cx(228.4)
    if (fotoFirma) {
      // La rúbrica usa el blanco que el formato deja encima de la raya. Con
      // el alto de la fila de la firma salía del tamaño de una uña.
      const alto = Math.min(16, hAntesFirma * 0.85)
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
    const datosElem = colsIdent.length ? colsIdent
      : [{ clave: 'ubicacion', etiqueta: 'LUGAR DE UBICACIÓN' } as ColumnaElemento]
    const hTit = pt(FILAS_T.elementoTitulo), hRot = pt(FILAS_T.lugarRotulo)
    const hVal = pt(FILAS_T.lugarValor), hCal = pt(FILAS_T.calificacion)
    const hMar = pt(FILAS_T.marcas)
    // Con el rótulo al lado, cada dato ocupa una sola fila y no hay fila
    // aparte de «CALIFICACIÓN»: las casillas van con las observaciones.
    const alLado = COLS_T.datosAlLado === true
    const hDato = alLado ? hVal : hRot + hVal
    const altoCabecera = hTit + datosElem.length * hDato
      + (deInventario ? 0 : (alLado ? 0 : hCal) + hMar)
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
      datosElem.forEach((col, d) => {
        const yD = y + hTit + d * hDato
        if (alLado) {
          // El rótulo ocupa lo que las tres casillas, y el valor lo que las
          // observaciones, que es como está en el Excel.
          const wRot = anchoMarcaT * 3
          rotulo(x, yD, wRot, hDato, col.etiqueta.toUpperCase(),
            { size: 5.5, grueso: { left: true } })
          celda(x + wRot, yD, w - wRot, hDato, it ? valorDe(it, col.clave) : '',
            { size: 6, color: C.negro, grueso: { right: ultimo } })
          return
        }
        rotulo(x, yD, w, hRot, col.etiqueta.toUpperCase(),
          { size: 5.5, grueso: { left: true, right: ultimo } })
        celda(x, yD + hRot, w, hVal, it ? valorDe(it, col.clave) : '',
          { size: 6, grueso: { left: true, right: ultimo } })
      })

      if (!deInventario) {
        const yCal = y + hTit + datosElem.length * hDato
        if (!alLado) {
          celda(x, yCal, anchoMarcaT * 3, hCal, 'CALIFICACIÓN',
            { bold: true, size: 5.5, fondo: C.crema, grueso: { left: true } })
          celda(xObsT(n), yCal, wObs, hCal, 'OBSERVACIONES',
            { bold: true, size: 5.5, fondo: C.crema, grueso: { right: ultimo } })
        } else {
          // Sin fila de «CALIFICACIÓN»: las observaciones abarcan las dos.
          celda(xObsT(n), yCal, wObs, hMar, 'OBSERVACIONES',
            { bold: true, size: 5.5, fondo: C.crema, grueso: { right: ultimo } })
        }
        // Sin fila de calificación, las casillas van en el sitio de aquella.
        const yMarcas = yCal + (alLado ? 0 : hCal)
        ;(alLado ? ['C', 'NC', 'NA'] : ['CUMPLE', 'NO CUMPLE', 'N.A.'])
          .forEach((t, k) => {
            celda(x + k * anchoMarcaT, yMarcas, anchoMarcaT, hMar, t,
              { bold: true, size: alLado ? 5.4 : 4.6, fondo: C.crema,
                grueso: { left: k === 0 } })
          })
        if (!alLado) {
          celda(xObsT(n), yMarcas, wObs, hMar, '',
            { fondo: C.crema, grueso: { right: ultimo } })
        }
      }
    }
    const yTablaDesde = y + hTit + (alLado ? hDato : hRot)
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
              { bold: true, size: 8, color: C.negro, grueso: { bottom: ultimaFila } })
            celda(xMalo, y, xElemT(n) + anchoElemT - xMalo, h, r?.estado === 'malo' ? 'X' : '',
              { bold: true, size: 8, color: C.negro,
                grueso: { right: ultimo, bottom: ultimaFila } })
            continue
          }

          const m = deLaHoja[n]?.respuestas?.[cr.id]
          ;(['C', 'NC', 'NA'] as const).forEach((marca, k) => {
            celda(xElemT(n) + k * anchoMarcaT, y, anchoMarcaT, h, m === marca ? 'X' : '', {
              bold: true, size: 8, color: C.negro,
              grueso: { left: k === 0, bottom: ultimaFila },
            })
          })
          // La observación que se escribió al lado de este criterio.
          celda(xObsT(n), y, wObs, h,
            String(deLaHoja[n]?.notas?.[cr.id] ?? ''), {
            size: 5, alinear: 'left',
            grueso: { right: ultimo, bottom: ultimaFila },
          })
        }
        y += h
      })

      if (xRotuloT - M > 0.5) {
        celdaGirada(M, yRotulo, xRotuloT - M, y - yRotulo, g.titulo.toUpperCase(),
          { grueso: { left: true, bottom: true } })
      }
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


  /**
   * El cuerpo de la hoja de pie: un solo elemento, los bloques uno debajo
   * del otro con su total, el total general y el plan de acción.
   *
   * Los cortes son los del Excel y van por proporción del ancho de la hoja,
   * no en caracteres absolutos, para que el último caiga justo en el borde.
   */
  const cuerpoVertical = (
    yDesde: number, it: ItemInspeccion | undefined, cuales: number[],
  ): number => {
    let y = yDesde
    const vx = (chars: number) => M + (W - M * 2) * (chars / COLS_V.total)
    // Dónde TERMINA cada columna, que es como vienen los cortes del Excel.
    const xNum = vx(COLS_V.numero)
    const xAsp = vx(COLS_V.aspecto)
    const finC = vx(COLS_V.c), finNC = vx(COLS_V.nc), finNA = vx(COLS_V.na)
    const DERV = W - M

    const hTit = ptV(FILAS_V.grupoTitulo), hCab = ptV(FILAS_V.cabecera)
    const hCrit = ptV(FILAS_V.criterio), hTot = ptV(FILAS_V.total)

    /** Las tres casillas de marca de un renglón, y su observación al lado. */
    const tresCasillas = (
      yy: number, h: number, marcada: string | undefined,
      texto: string, abajo: boolean,
    ) => {
      ;([['C', xAsp, finC], ['NC', finC, finNC], ['NA', finNA ? finNC : finNC, finNA]] as const)
        .forEach(([marca, x0, x1]) => {
          celda(x0, yy, x1 - x0, h, marcada === marca ? 'X' : '',
            { bold: true, size: 8, color: C.negro, grueso: { bottom: abajo } })
        })
      celda(finNA, yy, DERV - finNA, h, texto,
        { size: 5.6, alinear: 'left', grueso: { right: true, bottom: abajo } })
    }

    const fuera = new Set(it?.grupos_na ?? [])
    // El total general, el plan de acción y la firma cierran la hoja: van
    // en la última cara, no en cada una.
    const ultimaCaraV = cuales.includes(grupos.length - 1)

    for (const g of cuales.map(i => grupos[i]).filter(Boolean)) {
      const noAplica = fuera.has(g.id)
      const yBloque = y

      // El nombre del bloque, en su banda verde. Cuando el formato lo pide,
      // a la derecha van las casillas de «Aplica» y «No aplica»: una caseta
      // sin productos químicos no tiene por qué responder ese bloque.
      const conAplica = formato.aplica_por_grupo && COLS_V.aplicaDesde != null
      const xAplica = conAplica ? vx(COLS_V.aplicaDesde as number) : DERV
      rotulo(M, y, xAplica - M, hTit, g.titulo.toUpperCase(),
        { size: 7, grueso: { left: true, right: !conAplica, top: true } })
      if (conAplica) {
        const xAplCas = vx(COLS_V.aplicaCasilla as number)
        const xNo = vx(COLS_V.noAplicaDesde as number)
        const xNoCas = vx(COLS_V.noAplicaCasilla as number)
        rotulo(xAplica, y, xAplCas - xAplica, hTit, 'Aplica',
          { size: 5.5, grueso: { top: true } })
        celda(xAplCas, y, xNo - xAplCas, hTit, noAplica ? '' : 'X',
          { bold: true, size: 8, color: C.negro, fondo: C.blanco,
            grueso: { top: true } })
        rotulo(xNo, y, xNoCas - xNo, hTit, 'No aplica',
          { size: 5.5, grueso: { top: true } })
        celda(xNoCas, y, DERV - xNoCas, hTit, noAplica ? 'X' : '',
          { bold: true, size: 8, color: C.negro, fondo: C.blanco,
            grueso: { top: true, right: true } })
      }
      y += hTit

      // La cabecera de columnas se repite en cada bloque, como en el Excel.
      celda(M, y, xNum - M, hCab, 'N°',
        { bold: true, size: 6.5, fondo: C.crema, grueso: { left: true } })
      celda(xNum, y, xAsp - xNum, hCab, 'ASPECTO A EVALUAR',
        { bold: true, size: 7, fondo: C.crema })
      celda(xAsp, y, finC - xAsp, hCab, 'C', { bold: true, size: 6.5, fondo: C.crema })
      celda(finC, y, finNC - finC, hCab, 'NC', { bold: true, size: 6.5, fondo: C.crema })
      celda(finNC, y, finNA - finNC, hCab, 'N/A', { bold: true, size: 6.5, fondo: C.crema })
      celda(finNA, y, DERV - finNA, hCab, 'OBSERVACIONES',
        { bold: true, size: 6.5, fondo: C.crema, grueso: { right: true } })
      y += hCab

      g.criterios.forEach((cr, i) => {
        const ultimo = i === g.criterios.length - 1
        celda(M, y, xNum - M, hCrit, String(i + 1),
          { size: 6, grueso: { left: true, bottom: ultimo } })
        celda(xNum, y, xAsp - xNum, hCrit, cr.titulo,
          { size: 6, alinear: 'left', grueso: { bottom: ultimo } })
        const m = it?.respuestas?.[cr.id]
        celda(xAsp, y, finC - xAsp, hCrit, m === 'C' ? 'X' : '',
          { bold: true, size: 8, color: C.negro, grueso: { bottom: ultimo } })
        celda(finC, y, finNC - finC, hCrit, m === 'NC' ? 'X' : '',
          { bold: true, size: 8, color: C.negro, grueso: { bottom: ultimo } })
        celda(finNC, y, finNA - finNC, hCrit, m === 'NA' ? 'X' : '',
          { bold: true, size: 8, color: C.negro, grueso: { bottom: ultimo } })
        celda(finNA, y, DERV - finNA, hCrit, String(it?.notas?.[cr.id] ?? ''),
          { size: 5.4, alinear: 'left', grueso: { right: true, bottom: ultimo } })
        y += hCrit
      })

      // El total del bloque: lo que el Excel suma al final de cada uno.
      const p = noAplica
        ? { c: 0, nc: 0, na: 0, faltan: 0, cumplimiento: null }
        : contar(it?.respuestas, g.criterios, it?.inventario)
      rotulo(M, y, xAsp - M, hTot,
        'TOTAL ' + g.titulo.replace(/^[A-Z]\.\s*/, '').toUpperCase(),
        { size: 5.6, grueso: { left: true, bottom: true } })
      celda(xAsp, y, finC - xAsp, hTot, String(p.c),
        { bold: true, size: 7, grueso: { bottom: true } })
      celda(finC, y, finNC - finC, hTot, String(p.nc),
        { bold: true, size: 7, grueso: { bottom: true } })
      celda(finNC, y, finNA - finNC, hTot, String(p.na),
        { bold: true, size: 7, grueso: { bottom: true } })
      celda(finNA, y, DERV - finNA, hTot, '',
        { grueso: { right: true, bottom: true } })
      y += hTot

      // Un bloque que no aplica se cierra, como el espacio que sobra.
      if (noAplica) sellar(M, yBloque + hTit, DERV - M, y - yBloque - hTit)
    }

    if (!ultimaCaraV) return y

    // ── El total general ──────────────────────────────────────────────
    const tot = contar(it?.respuestas,
      criteriosVigentes(criterios, it?.grupos_na), it?.inventario)
    const hTG = ptV(FILAS_V.totalGeneral)
    rotulo(M, y, xAsp - M, hTG, 'TOTAL GENERAL',
      { size: 7, grueso: { left: true, top: true, bottom: true } })
    ;[tot.c, tot.nc, tot.na].forEach((n, k) => {
      const x0 = [xAsp, finC, finNC][k], x1 = [finC, finNC, finNA][k]
      celda(x0, y, x1 - x0, hTG, String(n),
        { bold: true, size: 8.5, grueso: { top: true, bottom: true } })
    })
    celda(finNA, y, DERV - finNA, hTG,
      tot.faltan ? `Faltan ${tot.faltan} por marcar`
        : `Cumplimiento: ${tot.cumplimiento ?? 0}%`,
      { bold: true, size: 6.5, grueso: { right: true, top: true, bottom: true } })
    y += hTG

    // ── El plan de acción ─────────────────────────────────────────────
    // Sale de los criterios en no cumple: uno por cada cosa que arreglar,
    // con el registro de la Matriz de Mejoras que le quedó enlazado.
    const xAct = vx(COLS_V.planActividad), xResp = vx(COLS_V.planResponsable)
    const hPT = ptV(FILAS_V.planTitulo), hPC = ptV(FILAS_V.planCabecera)
    // Los renglones del plan se encogen si no caben en lo que queda.
    // El cierre —total general, plan de acción y firma— no se aprieta ni se
    // monta: si no cabe en lo que queda, se va entero a la hoja siguiente.
    const hPFIdeal = ptV(FILAS_V.planFila)
    // Los renglones del plan pueden apretarse algo —no más de un tercio—
    // antes de abrir hoja nueva: así no se gasta una hoja por dos milímetros.
    const hPFMin = Math.max(5, hPFIdeal * 0.66)
    const cierre = (hFila: number) =>
      hTG + hPT + hPC + filasPlan * hFila + ALTO_PARA_FIRMAR
    if (y + cierre(hPFMin) > H - M) {
      doc.addPage()
      y = M
    }
    const quedaMm = H - M - ALTO_PARA_FIRMAR - (y + hTG + hPT + hPC)
    const hPF = Math.max(hPFMin, Math.min(hPFIdeal, quedaMm / filasPlan))

    rotulo(M, y, DERV - M, hPT, 'PLAN DE ACCIÓN',
      { size: 7.5, grueso: { left: true, right: true, top: true } })
    y += hPT

    celda(M, y, xNum - M, hPC, 'N°',
      { bold: true, size: 6.5, fondo: C.crema, grueso: { left: true } })
    celda(xNum, y, xAct - xNum, hPC, 'ACTIVIDAD',
      { bold: true, size: 7, fondo: C.crema })
    celda(xAct, y, xResp - xAct, hPC, 'RESPONSABLE',
      { bold: true, size: 7, fondo: C.crema })
    celda(xResp, y, DERV - xResp, hPC, 'N° REGISTRO MATRIZ MEJORAS',
      { bold: true, size: 5.6, fondo: C.crema, grueso: { right: true } })
    y += hPC

    for (let f = 0; f < filasPlan; f++) {
      const cr = noCumple[f]
      const pl = cr ? it?.plan?.[cr.id] : undefined
      const ultimo = f === filasPlan - 1
      celda(M, y, xNum - M, hPF, cr ? String(f + 1) : '',
        { size: 6, grueso: { left: true, bottom: ultimo } })
      celda(xNum, y, xAct - xNum, hPF,
        cr ? (pl?.actividad || textoHallazgo(
          String(it?.notas?.['titulo.' + cr.id] ?? '').trim() || cr.titulo,
          it?.notas?.[cr.id], it?.hallazgo)) : '',
        { size: 5.8, alinear: 'left', grueso: { bottom: ultimo } })
      celda(xAct, y, xResp - xAct, hPF, pl?.responsable ?? '',
        { size: 5.8, grueso: { bottom: ultimo } })
      celda(xResp, y, DERV - xResp, hPF, pl?.registro ?? '',
        { bold: true, size: 6.5, grueso: { right: true, bottom: ultimo } })
      y += hPF
    }

    return y
  }


  /**
   * El encabezado de la hoja de pie, con los cortes del AVC-FR21.
   *
   * Es el mismo esqueleto de siempre —logo, título, control del documento y
   * los datos de la inspección— pero esta hoja reparte el ancho de otra
   * manera y trae tres filas de datos en vez de dos.
   */
  const encabezadoVertical = (): number => {
    const vx = (chars: number) => M + (W - M * 2) * (chars / COLS_V.total)
    const DERV = W - M
    const xLogo = vx(COLS_V.doc[0])
    let y = M

    // El título, con el logo a su izquierda.
    const hTitulo = ptV(FILAS_V.titulo)
    const hDoc = ptV(FILAS_V.rotuloDoc) + ptV(FILAS_V.valorDoc)
    celda(M, y, xLogo - M, hTitulo + hDoc, '',
      { grueso: { left: true, top: true, bottom: true, right: true } })
    if (fotoLogo) imagen(fotoLogo, medLogo, M + 2, y + 2, xLogo - M - 4, hTitulo + hDoc - 4)
    celda(xLogo, y, DERV - xLogo, hTitulo, (formato.nombre ?? '').toUpperCase(),
      { bold: true, size: 11, grueso: { top: true, right: true, bottom: true } })
    y += hTitulo

    // El control del documento: los cinco datos de la fila 2 y 3 del Excel.
    const cortes = COLS_V.doc
    const rotulos = ENC.rotulos
      ?? ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión']
    const valores = [
      formato.version ?? '1', formato.codigo ?? '', 'SST',
      ddmmaaaa(formato.fecha_responsable), ddmmaaaa(formato.fecha_revision),
    ]
    const hRot = ptV(FILAS_V.rotuloDoc), hVal = ptV(FILAS_V.valorDoc)
    rotulos.forEach((t: string, k: number) => {
      const x0 = vx(cortes[k]), x1 = vx(cortes[k + 1])
      celda(x0, y, x1 - x0, hRot, t,
        { bold: true, size: 6.5, grueso: { top: true, right: k === rotulos.length - 1 } })
      celda(x0, y + hRot, x1 - x0, hVal, valores[k],
        { size: 6.5, grueso: { bottom: true, right: k === rotulos.length - 1 } })
    })
    y += hRot + hVal + ptV(FILAS_V.respiro)

    // Los datos de la inspección: tres filas, con la periodicidad a la
    // derecha abarcándolas, como en la hoja.
    const hDatos = ptV(FILAS_V.datos)
    const [dA, dB, dC, dD] = COLS_V.datos
    const cA = vx(dA), cB = vx(dB), cC = vx(dC), cD = vx(dD)
    const filas: [string, string, string, string][] = [
      ['FECHA DE LA INSPECCIÓN', ddmmaaaa(inspeccion.fecha),
        'HORA', inspeccion.hora ?? ''],
      [ENC.rotuloResponsable ?? 'RESPONSABLE DE LA INSPECCIÓN', inspeccion.responsable_nombre ?? '',
        'CARGO', inspeccion.responsable_cargo ?? ''],
      ['LUGAR', lugarDe(inspeccion),
        'RESPONSABLE DEL LUGAR', inspeccion.responsable_lugar ?? ''],
    ]
    filas.forEach(([r1, v1, r2, v2], k) => {
      const yy = y + k * hDatos
      const abajo = k === filas.length - 1
      rotulo(M, yy, cA - M, hDatos, r1,
        { size: 5.4, grueso: { left: true, top: k === 0, bottom: abajo } })
      celda(cA, yy, cB - cA, hDatos, v1,
        { size: 6.5, grueso: { top: k === 0, bottom: abajo } })
      rotulo(cB, yy, cC - cB, hDatos, r2,
        { size: 5.4, grueso: { top: k === 0, bottom: abajo } })
      celda(cC, yy, cD - cC, hDatos, v2,
        { size: 6.5, grueso: { top: k === 0, bottom: abajo } })
    })

    // La periodicidad: el rótulo arriba y las cuatro opciones debajo.
    rotulo(cD, y, DERV - cD, hDatos, 'PERIODICIDAD DE LA INSPECCIÓN',
      { size: 5, grueso: { top: true, right: true } })
    const anchoPer = (DERV - cD) / 2
    PERIODICIDADES_FORMATO.forEach((o, i) => {
      const fila = i % 2, col = Math.floor(i / 2)
      const x0 = cD + col * anchoPer
      const yy = y + hDatos + fila * hDatos
      const abajo = fila === 1
      rotulo(x0, yy, anchoPer * 0.66, hDatos, o.nombre.toUpperCase(),
        { size: 5, grueso: { bottom: abajo } })
      celda(x0 + anchoPer * 0.66, yy, anchoPer * 0.34, hDatos,
        inspeccion.periodicidad === o.id ? 'X' : '',
        { bold: true, size: 9, color: C.negro,
          grueso: { bottom: abajo, right: col === 1 } })
    })
    y += hDatos * 3

    // Las indicaciones, de lado a lado.
    const hInd = ptV(FILAS_V.indicaciones)
    celda(M, y, DERV - M, hInd, 'Indicaciones: ' + (formato.indicaciones ?? ''),
      { size: 5.4, alinear: 'left',
        grueso: { left: true, right: true, top: true, bottom: true } })
    return y + hInd
  }


  /**
   * La firma de la hoja de pie.
   *
   * Esta hoja no lleva casilla de observaciones adicionales: el plan de
   * acción hace ese papel, así que debajo solo va la raya de la firma.
   */
  const firmaVertical = (yDesde: number) => {
    const vx = (chars: number) => M + (W - M * 2) * (chars / COLS_V.total)
    const x0 = vx(42.6), x1 = vx(127.6)
    // Con aire sobre la raya, para que quepa una firma de verdad.
    // La raya va donde quepa una firma de verdad encima: él avisó que una
    // firma aplastada no se la pasa el auditor.
    const y = Math.min(yDesde + Math.max(ptV(FILAS_V.antesFirma), 15),
      H - M - 8)

    if (fotoFirma) {
      const alto = Math.min(16, Math.max(11, ptV(FILAS_V.antesFirma)) * 0.9)
      imagen(fotoFirma, medFirma, x0, y - alto - 0.8, x1 - x0, alto)
    }
    doc.setDrawColor(...C.negro); doc.setLineWidth(0.5)
    doc.line(x0, y, x1, y)
    doc.setFontSize(8.5); doc.setFont('helvetica', 'bold')
    doc.setTextColor(...C.negro)
    doc.text('FIRMA DEL RESPONSABLE DE LA INSPECCIÓN', (x0 + x1) / 2, y + 3.8,
      { align: 'center' })

    const quienFirma = inspeccion.firma_nombre ?? inspeccion.responsable_nombre
    doc.setFontSize(6.5); doc.setFont('helvetica', 'normal')
    doc.setTextColor(...C.gris)
    doc.text(soloLoQueDibuja([quienFirma, inspeccion.responsable_cargo]
      .filter(Boolean).join(' - ')), (x0 + x1) / 2, y + 7, { align: 'center' })

    // Y a la derecha, el consecutivo y si ya está cerrada.
    doc.setFontSize(5.8); doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(inspeccion.estado === 'cerrada' ? C.verdeOk : C.rojo))
    doc.text(soloLoQueDibuja(
      `${inspeccion.consecutivo ?? ''} - `
      + (inspeccion.estado === 'cerrada'
        ? `Cerrada el ${ddmmaaaa(String(inspeccion.cerrada_at ?? '').slice(0, 10))}`
        : 'BORRADOR, todavía no está cerrada')),
      W - M, y + 7, { align: 'right' })
  }


  /**
   * La tabla que cierra el formato —las acciones correctivas de la hoja de
   * tijeras—, en su propia hoja carta. Sus cortes salen del Excel y lo que
   * se escribe en ella vive en las notas del primer renglón, como en el
   * formato de inspecciones no planeadas.
   */
  const tablaDelFinal = (T: TablaFinal, firmas?: Firma[]) => {
    doc.addPage()
    let y = M
    const notas = (items[0]?.notas ?? {}) as Record<string, string>
    const dicho = (fila: number, clave: string) =>
      String(notas[`${T.id}.${fila}.${clave}`] ?? '')

    // Los altos se reparten como en el Excel, pero contra esta hoja: la
    // tabla ocupa lo suyo y debajo quedan las firmas, con sitio de sobra.
    const altoFirmas = firmas?.length ? ALTO_PARA_FIRMAR + 6 : 0
    const totalPuntos = T.altoFranja + T.altoCabecera + T.renglones * T.altoRenglon
    const disponible = H - M * 2 - altoFirmas - 6
    const a = (puntos: number) => puntos * (disponible / totalPuntos)

    const hFr = a(T.altoFranja), hCab = a(T.altoCabecera), hRen = a(T.altoRenglon)
    const xx = (v: number) => M + ex(v)

    rotulo(M, y, DER - M, hFr, T.titulo,
      { size: 8, grueso: { top: true, left: true, right: true } })
    y += hFr

    if (T.numerada != null) {
      celda(M, y, xx(T.numerada) - M, hCab, 'N°',
        { bold: true, size: 6.5, fondo: C.crema, grueso: { left: true } })
    }
    T.columnas.forEach((col, k) => {
      celda(xx(col.x0), y, xx(col.x1) - xx(col.x0), hCab, col.etiqueta,
        { bold: true, size: 6, fondo: C.crema,
          grueso: { right: k === T.columnas.length - 1 } })
    })
    y += hCab

    for (let f = 0; f < T.renglones; f++) {
      const ultimo = f === T.renglones - 1
      if (T.numerada != null) {
        celda(M, y, xx(T.numerada) - M, hRen, String(f + 1),
          { bold: true, size: 6.5, grueso: { left: true, bottom: ultimo } })
      }
      T.columnas.forEach((col, k) => {
        celda(xx(col.x0), y, xx(col.x1) - xx(col.x0), hRen, dicho(f + 1, col.clave),
          { size: 6.5, alinear: 'left', color: C.negro,
            grueso: { bottom: ultimo, right: k === T.columnas.length - 1 } })
      })
      y += hRen
    }

    // Las firmas, con su raya y sitio de verdad para firmar encima.
    if (firmas?.length) {
      const yRaya = Math.min(y + 12, H - M - 7)
      for (const fi of firmas) {
        const x0 = xx(fi.x0), x1 = xx(fi.x1)
        doc.setDrawColor(...C.negro); doc.setLineWidth(0.5)
        doc.line(x0, yRaya, x1, yRaya)
        doc.setFontSize(7.5); doc.setFont('helvetica', 'bold')
        doc.setTextColor(...C.negro)
        doc.text(fi.etiqueta, (x0 + x1) / 2, yRaya + 3.6, { align: 'center' })
      }
      // Quien la hizo va bajo la primera raya, que es la suya.
      const uno = firmas[0]
      if (fotoFirma) {
        const alto = 11
        imagen(fotoFirma, medFirma, xx(uno.x0), yRaya - alto - 0.8,
          xx(uno.x1) - xx(uno.x0), alto)
      }
      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.gris)
      doc.text(soloLoQueDibuja([inspeccion.firma_nombre ?? inspeccion.responsable_nombre,
        inspeccion.responsable_cargo].filter(Boolean).join(' - ')),
        (xx(uno.x0) + xx(uno.x1)) / 2, yRaya + 6.8, { align: 'center' })

      // Y bajo la segunda, quien responde por el lugar: su firma la dibujó
      // él mismo en el celular. Si no firmó, la raya sale en blanco para
      // firmarla a mano, como el papel.
      const dos = firmas[1]
      if (dos) {
        if (fotoResp) {
          const alto = 11
          imagen(fotoResp, medResp, xx(dos.x0), yRaya - alto - 0.8,
            xx(dos.x1) - xx(dos.x0), alto)
        }
        if (inspeccion.responsable_lugar) {
          doc.setFontSize(6.5); doc.setFont('helvetica', 'normal')
          doc.setTextColor(...C.gris)
          doc.text(soloLoQueDibuja(inspeccion.responsable_lugar),
            (xx(dos.x0) + xx(dos.x1)) / 2, yRaya + 6.8, { align: 'center' })
        }
      }
    }
  }


  // ── La hoja de formulario ───────────────────────────────────────────
  /**
   * El formato que no es tabla sino formulario. Cada sección lleva su
   * rótulo —a lo ancho o a lo alto, según la hoja— y dentro las casillas,
   * los campos de escribir o las tablas que diga el Excel.
   */
  const hojaDeFormulario = () => {
    if (!CH) return
    // El Excel de estos formatos ajusta al ancho de la hoja y deja correr
    // el alto, así que el ancho manda y el alto va en la misma proporción.
    // Una columna de Excel mide siete píxeles por carácter, o 5,25 puntos.
    const exh = (n: number) => n * ((W - M * 2) / CH.total)
    const ph = (n: number) => exh(n / 5.25)
    const DERH = M + exh(CH.total)
    const it = items[0]
    // Lo diligenciado del formulario vive en las notas del único renglón:
    // los campos por su clave y las celdas como «plan.2.responsable».
    const dicho = (clave: string) => String((it?.notas ?? {})[clave] ?? '')
    const enCelda = (clave: string, fila: number, col: string) =>
      dicho(`${clave}.${fila}.${col}`)
    const hayEnLaFila = (clave: string, fila: number, cols: { clave: string }[]) =>
      cols.some(c => enCelda(clave, fila, c.clave) !== '')

    const porHoja = new Map<number, typeof CH.secciones>()
    for (const sec of CH.secciones) {
      const h = sec.hoja ?? 0
      porHoja.set(h, [...(porHoja.get(h) ?? []), sec])
    }
    const cuantas = Math.max(...[...porHoja.keys()]) + 1

    for (let h = 0; h < cuantas; h++) {
      if (h > 0) doc.addPage()
      // Como en las demás, el membrete va solo en la primera.
      let y = h === 0 ? encabezadoDeFormulario() : M

      for (const sec of porHoja.get(h) ?? []) {
        // El alto de la sección: sus filas más los renglones de las tablas
        // que lleve, que van debajo de su cabecera.
        /** El alto de una fila: el suyo propio si lo trae, si no el de la sección. */
        const altoDe = (fila: typeof sec.filas[number], i: number) =>
          fila.clase === 'tabla' && fila.altoCabecera != null
            ? ph(fila.altoCabecera) : ph(sec.altos[i] ?? 0)
        const alto = sec.filas.reduce((a, f, i) => a + altoDe(f, i)
          + (f.clase === 'tabla' ? f.renglones * ph(f.altoRenglon) : 0), 0)
        const xRot = M + exh(sec.anchoRotulo)
        if (sec.girado) {
          celdaGirada(M, y, xRot - M, alto, sec.titulo,
            { bold: true, size: 5.6, fondo: C.verde, color: C.blanco,
              grueso: { top: true, left: true, bottom: true } })
        }

        let yF = y
        sec.filas.forEach((fila, i) => {
          const hF = altoDe(fila, i)
          // Sin rótulo girado, el título va en la primera fila, a la izquierda.
          if (!sec.girado && i === 0) {
            celda(M, yF, xRot - M, hF, sec.titulo,
              { bold: true, size: 5.6, fondo: C.verde, color: C.blanco,
                alinear: sec.rotuloIzquierda ? 'left' : 'center',
                grueso: { top: true, left: true, bottom: true } })
          }
          if (fila.clase === 'casillas') {
            const puesto = dicho(fila.clave)
            const enVerde = fila.fondo === 'verde'
            fila.opciones.forEach(op => {
              celda(M + exh(op.x0), yF, exh(op.x1 - op.x0), hF, op.texto,
                { bold: true, size: 4.6,
                  fondo: enVerde ? C.verde : C.crema,
                  color: enVerde ? C.blanco : undefined,
                  grueso: { top: true, bottom: true } })
              celda(M + exh(op.x1), yF, exh(op.x2 - op.x1), hF,
                puesto === op.texto ? 'X' : '',
                { bold: true, size: 8, color: C.negro,
                  grueso: { top: true, bottom: true } })
            })
          } else if (fila.clase === 'campos') {
            fila.campos.forEach(cp => {
              celda(M + exh(cp.x0), yF, exh(cp.x1 - cp.x0), hF,
                cp.etiqueta.toUpperCase(),
                { bold: true, size: 4.8, fondo: C.crema,
                  grueso: { top: true, bottom: true } })
              celda(M + exh(cp.x1), yF, exh(cp.x2 - cp.x1), hF, dicho(cp.clave),
                { size: 6, color: C.negro, alinear: 'left' })
            })
          } else if (fila.clase === 'franja') {
            rotulo(M + exh(fila.x0), yF, exh(fila.x1 - fila.x0), hF,
              fila.texto.toUpperCase(), { size: 5.6 })
          } else {
            // La cabecera de la tabla y debajo sus renglones.
            const cabecera = { bold: true, size: 5, fondo: C.crema,
              grueso: { top: true, bottom: true } }
            if (fila.numerada) {
              celda(M + exh(sec.anchoRotulo), yF,
                exh(fila.columnas[0].x0 - sec.anchoRotulo), hF, 'N°',
                { ...cabecera, grueso: { ...cabecera.grueso, left: true } })
            }
            fila.columnas.forEach((col, k) => {
              celda(M + exh(col.x0), yF, exh(col.x1 - col.x0), hF,
                col.etiqueta.toUpperCase(),
                { ...cabecera,
                  grueso: { ...cabecera.grueso,
                    right: k === fila.columnas.length - 1 } })
            })
            for (let r = 0; r < fila.renglones; r++) {
              const yR = yF + hF + r * ph(fila.altoRenglon)
              const hR = ph(fila.altoRenglon)
              const escrito = hayEnLaFila(fila.clave, r, fila.columnas)
              if (fila.numerada) {
                celda(M + exh(sec.anchoRotulo), yR,
                  exh(fila.columnas[0].x0 - sec.anchoRotulo), hR, String(r + 1),
                  { bold: true, size: 6, color: C.negro })
              }
              fila.columnas.forEach(col => {
                celda(M + exh(col.x0), yR, exh(col.x1 - col.x0), hR,
                  enCelda(fila.clave, r, col.clave),
                  { size: 6, color: C.negro, alinear: 'left' })
              })
              // Lo que no se usó queda tachado, como en el papel.
              if (!escrito && inspeccion.estado === 'cerrada') {
                doc.setDrawColor(70, 70, 70); doc.setLineWidth(0.5)
                const xi = M + exh(fila.columnas[0].x0)
                doc.line(xi, yR + hR, DERH, yR)
              }
            }
          }
          yF += hF
          if (fila.clase === 'tabla') yF += fila.renglones * ph(fila.altoRenglon)
        })
        y += alto + ph(sec.respiro ?? 0)
      }

      if (cuantas > 1) {
        doc.setFontSize(6); doc.setFont('helvetica', 'normal')
        doc.setTextColor(...C.gris)
        doc.text(`Hoja ${h + 1} de ${cuantas}`, DERH, M - 1.2, { align: 'right' })
      }
      if (h === cuantas - 1 && inspeccion.estado !== 'cerrada') {
        doc.setFontSize(6); doc.setFont('helvetica', 'bold')
        doc.setTextColor(...C.ambar)
        doc.text('En borrador, todavía no está cerrada', DERH, y + 4, { align: 'right' })
      }
    }
  }

  /** El membrete y el control del documento de una hoja de formulario. */
  const encabezadoDeFormulario = (): number => {
    if (!CH) return M
    // El Excel de estos formatos ajusta al ancho de la hoja y deja correr
    // el alto, así que el ancho manda y el alto va en la misma proporción.
    // Una columna de Excel mide siete píxeles por carácter, o 5,25 puntos.
    const exh = (n: number) => n * ((W - M * 2) / CH.total)
    const ph = (n: number) => exh(n / 5.25)
    const DERH = M + exh(CH.total)
    let y = M
    const hTit = ph(CH.filas.titulo), hRot = ph(CH.filas.rotuloDoc)
    const hVal = ph(CH.filas.valorDoc)
    const xLogoFin = M + exh(CH.encabezado.logo)
    celda(M, y, xLogoFin - M, hTit + hRot + hVal, fotoLogo ? '' : empresa,
      { bold: true, size: 7, grueso: { top: true, left: true, bottom: true } })
    imagen(fotoLogo, medLogo, M + 2, y + 2, xLogoFin - M - 4, hTit + hRot + hVal - 4)
    celda(xLogoFin, y, DERH - xLogoFin, hTit, formato.nombre.toUpperCase(),
      { bold: true, size: 9, grueso: { top: true, right: true } })

    const cortes = [xLogoFin, ...CH.encabezado.doc.map(v => M + exh(v))]
    const ROT = CH.encabezado.rotulos
      ?? ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión']
    const VAL = [formato.version, formato.codigo, 'SST',
      ddmmaaaa(formato.fecha_responsable), ddmmaaaa(formato.fecha_revision)]
    ROT.forEach((r, i) => {
      celda(cortes[i], y + hTit, cortes[i + 1] - cortes[i], hRot, r,
        { bold: true, size: 5.6, grueso: { right: i === 4 } })
      celda(cortes[i], y + hTit + hRot, cortes[i + 1] - cortes[i], hVal, VAL[i],
        { size: 5.6, color: C.negro, grueso: { bottom: true, right: i === 4 } })
    })
    return y + hTit + hRot + hVal + ph(CH.filas.respiro)
  }

  // ── Las hojas ───────────────────────────────────────────────────────
  // El formulario dibuja sus propias hojas y se guarda igual que los demás.
  if (CH) {
    hojaDeFormulario()
    doc.save(nombreDelArchivo(formato, inspeccion.fecha))
    return
  }

  const tandas = Math.max(1, Math.ceil(items.length / POR_HOJA))
  // La hoja transpuesta lleva cada bloque en su propia cara, así que de cada
  // tanda de elementos salen tantas caras como bloques tenga el formato.
  const caras = vertical ? caraDeLosBloques.length
    : transpuesta ? Math.max(1, grupos.length) : 1
  const hojas = tandas * caras
  const hFila = pt(FILAS.elemento)

  for (let hoja = 0; hoja < hojas; hoja++) {
    if (hoja > 0) doc.addPage()
    // Solo la primera hoja lleva el membrete, el control del documento y los
    // datos de la inspección. Al imprimir, las que siguen son la continuación
    // de la misma hoja: repetirlo robaba espacio y no es como está el Excel.
    let y = hoja === 0 ? (vertical ? encabezadoVertical() : encabezado()) : M

    const tanda = Math.floor(hoja / caras)
    const cara = hoja % caras

    // Los trece renglones: los que sobran salen en blanco, como en el papel.
    const deLaHoja = items.slice(tanda * POR_HOJA, (tanda + 1) * POR_HOJA)

    if (vertical) {
      // Un lugar por hoja, y sus bloques repartidos en las caras que haga
      // falta, como los imprime el Excel.
      y = cuerpoVertical(y, deLaHoja[0], caraDeLosBloques[cara] ?? [])
      if (cara === caras - 1) firmaVertical(y)
      if (hojas > 1) {
        doc.setFontSize(6); doc.setFont('helvetica', 'normal')
        doc.setTextColor(...C.gris)
        doc.text(`Hoja ${hoja + 1} de ${hojas}`, W - M, M - 1.2, { align: 'right' })
      }
      continue
    }

    if (transpuesta) {
      y = cuerpoTranspuesto(y, deLaHoja, cara)
      // Las observaciones cierran la tanda y van solo en su última cara:
      // ese recuadro va al final del formato, no debajo de cada parte.
      if (cara === caras - 1) pie(y, hoja === hojas - 1, true)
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
      if (CF && !sinNumero) {
        celda(bordeX[0], y, bordeX[1] - bordeX[0], hFila, String(f + 1),
          { bold: true, size: 6.5, grueso: { left: true, bottom: ultimo } })
      }
      colsIdent.forEach((col, k0) => {
        const k = k0 + desdeIdent
        if (col.casillas?.length) {
          const puesta = String(valorDe(it ?? ({} as ItemInspeccion), col.clave) ?? '')
          const w = (bordeX[k + 1] - bordeX[k]) / col.casillas.length
          col.casillas.forEach((op, j) => {
            celda(bordeX[k] + j * w, y, w, hFila,
              it && puesta === op ? 'X' : '', {
                bold: true, size: 7, color: C.negro,
                grueso: { left: k === 0 && j === 0, bottom: ultimo },
              })
          })
          return
        }
        celda(bordeX[k], y, bordeX[k + 1] - bordeX[k], hFila,
          it ? valorDe(it, col.clave) : '', {
            size: col.clave === 'codigo' ? 7 : 6.2,
            bold: col.clave === 'codigo',
            alinear: col.clave === 'ubicacion' ? 'left' : 'center',
            grueso: { left: k === 0, bottom: ultimo },
          })
      })
      // La cuadrícula del formato se dibuja completa, con sus diez
      // columnas: el papel las tiene aunque esta vez no se hayan usado.
      criteriosTodos.forEach((cr, i) => {
        const m = it?.respuestas?.[cr.id]
        if (cr.enCasillas) {
          const w = anchoCrit(i), x0 = xCriterio(i)
          ;['C', 'NC', 'NA'].forEach((op, j) => {
            celda(x0 + j * (w / 3), y, w / 3, hFila, m === op ? 'X' : '', {
              bold: true, size: 7, color: C.negro,
              grueso: { bottom: ultimo, left: i === 0 && j === 0,
                right: i === criteriosTodos.length - 1 && j === 2 && xObsFila == null },
            })
          })
          return
        }
        if (esDoble(cr)) {
          const w = anchoCrit(i), x0 = xCriterio(i)
          ;[0, 1].forEach(j => {
            const marcada = (j === 0 && m === 'C') || (j === 1 && m === 'NC')
            celda(x0 + j * (w / 2), y, w / 2, hFila, marcada ? 'X' : '', {
              bold: true, size: 7, color: C.negro,
              grueso: { bottom: ultimo, left: i === 0 && j === 0,
                right: i === criteriosTodos.length - 1 && j === 1 && xObsFila == null },
            })
          })
          return
        }
        celda(xCriterio(i), y, anchoCrit(i), hFila, m ?? '', {
          bold: true, size: 7,
          color: C.negro,
          grueso: { bottom: ultimo, left: i === 0,
            right: i === criteriosTodos.length - 1 && xObsFila == null },
        })
      })
      if (xObsFila != null) {
        celda(xObsFila, y, DER - xObsFila, hFila,
          String(it?.hallazgo ?? '').trim(), {
            size: 5.6, alinear: 'left', color: C.negro,
            grueso: { bottom: ultimo, left: true, right: true },
          })
      }
      y += hFila
    }

    // Los renglones que no se usaron quedan cerrados con una línea, como se
    // raya en papel para que nadie los llene después.
    for (let f = 0; f < POR_HOJA; f++) {
      if (noSeUso(deLaHoja[f])) {
        sellar(M, yFilasDesde + f * hFila, DER - M, hFila)
      }
    }

    pie(y, hoja === hojas - 1, CF?.tablaFinal == null)

    if (hojas > 1) {
      doc.setFontSize(6); doc.setFont('helvetica', 'normal')
      doc.setTextColor(...C.gris)
      doc.text(`Hoja ${hoja + 1} de ${hojas}`, DER, M - 1.2, { align: 'right' })
    }
  }

  // La tabla que cierra el formato va en su propia hoja, entera, con sus
  // firmas debajo: así no hay que apretarla contra la de los criterios.
  if (CF?.tablaFinal) tablaDelFinal(CF.tablaFinal, CF.firmas)

  doc.save(nombreDelArchivo(formato, inspeccion.fecha))
}
