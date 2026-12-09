/**
 * El tablero de inicio: qué tarjetas existen y quién ve cada una.
 *
 * Todo lo que se publica en la cartelera es una tarjeta. Las que llena el
 * administrador y las que se calculan solas comparten tabla y comparten reglas
 * de visibilidad; lo único que cambia es de dónde sale el contenido.
 *
 * Este archivo es el que manda: la pantalla del trabajador, la del
 * administrador y el API leen el catálogo de aquí para no describir los mismos
 * campos en tres sitios y que se desincronicen.
 */

export type TipoTarjeta =
  | 'anuncio' | 'poster' | 'banner' | 'texto' | 'titulo' | 'separador'
  | 'alerta' | 'contador' | 'pausa' | 'epp'
  | 'reconocimiento' | 'copasst' | 'nota'
  | 'capacitaciones' | 'formacion'
  | 'carrusel' | 'accesos'

export interface Tarjeta {
  id: string
  company_id: string
  tipo: TipoTarjeta
  titulo: string | null
  texto: string | null
  destacado: string | null
  cta_texto: string | null
  cta_url: string | null
  color: ColorTarjeta
  imagen_url: string | null
  datos: Record<string, any>
  orden: number
  activa: boolean
  desde: string | null
  hasta: string | null
  audiencia: Audiencia
  created_at?: string
  updated_at?: string
}

export type Audiencia =
  | { todos: true }
  | { todos?: false; centros?: string[]; areas?: string[] }

// ── Colores ────────────────────────────────────────────────────────────────
// Cinco y no más. Cada uno dice algo: el rojo es alerta, el ámbar es "ponga
// cuidado", el verde es que vamos bien. Si se vuelven decorativos dejan de
// avisar, y un tablero donde todo grita no avisa de nada.

export type ColorTarjeta = 'cian' | 'ambar' | 'rojo' | 'verde' | 'azul'

export const COLORES: Record<ColorTarjeta, {
  nombre: string
  fuerte: string      // el color plano, para la franja y el texto de acento
  suave: string       // fondo de la tarjeta
  borde: string
  degradado: string   // para el anuncio grande, donde el texto va en blanco
  sobreOscuro: string // acento legible sobre el degradado
}> = {
  cian: {
    nombre: 'Cian · informativo',
    fuerte: '#0891B2', suave: 'rgba(6,182,212,0.08)', borde: 'rgba(6,182,212,0.22)',
    degradado: 'linear-gradient(135deg, #0B2B52 0%, #0E4A6E 55%, #0891B2 100%)',
    sobreOscuro: '#67E8F9',
  },
  azul: {
    nombre: 'Azul · institucional',
    fuerte: '#2563EB', suave: 'rgba(37,99,235,0.08)', borde: 'rgba(37,99,235,0.22)',
    degradado: 'linear-gradient(135deg, #0B1736 0%, #16306B 60%, #2563EB 100%)',
    sobreOscuro: '#93C5FD',
  },
  verde: {
    nombre: 'Verde · logro',
    fuerte: '#059669', suave: 'rgba(16,185,129,0.09)', borde: 'rgba(16,185,129,0.24)',
    degradado: 'linear-gradient(135deg, #072E26 0%, #0C5B45 55%, #10B981 100%)',
    sobreOscuro: '#6EE7B7',
  },
  ambar: {
    nombre: 'Ámbar · atención',
    fuerte: '#B45309', suave: 'rgba(245,158,11,0.11)', borde: 'rgba(245,158,11,0.28)',
    degradado: 'linear-gradient(135deg, #3B2206 0%, #7C4A0B 55%, #F59E0B 100%)',
    sobreOscuro: '#FCD34D',
  },
  rojo: {
    nombre: 'Rojo · alerta',
    fuerte: '#DC2626', suave: 'rgba(239,68,68,0.09)', borde: 'rgba(239,68,68,0.24)',
    degradado: 'linear-gradient(135deg, #3B0A0A 0%, #8C1414 55%, #EF4444 100%)',
    sobreOscuro: '#FCA5A5',
  },
}

export const COLOR = (c?: string | null) => COLORES[(c as ColorTarjeta)] ?? COLORES.cian

// ── Catálogo de tipos ──────────────────────────────────────────────────────

export interface TipoMeta {
  id: TipoTarjeta
  nombre: string
  ayuda: string
  /** Se calcula sola; el administrador solo la prende, la apaga y la ordena. */
  automatica: boolean
  /** Cuántas columnas ocupa en la rejilla de tres, si no se dice otra cosa. */
  ancho: 1 | 2 | 3
  /** El administrador puede elegir cuánto ocupa. */
  anchoLibre?: boolean
  /** Campos que el administrador llena, además de título y texto. */
  campos: string[]
}

export const TIPOS: TipoMeta[] = [
  {
    id: 'anuncio', nombre: 'Anuncio principal', ancho: 2, automatica: false, anchoLibre: true,
    ayuda: 'La tarjeta grande de arriba. Para lo más importante de la semana.',
    campos: ['destacado', 'cta', 'imagen'],
  },
  {
    id: 'poster', nombre: 'Póster', ancho: 1, automatica: false, anchoLibre: true,
    ayuda: 'La imagen y nada más: una cartelera, una infografía, una foto de campaña.',
    campos: ['imagen', 'cta'],
  },
  {
    id: 'banner', nombre: 'Banner', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Una franja de imagen sin caja ni marco. Para logos y cabeceras.',
    campos: ['imagen', 'cta'],
  },
  {
    id: 'titulo', nombre: 'Título', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Un encabezado grande para abrir una sección del tablero.',
    campos: [],
  },
  {
    id: 'texto', nombre: 'Bloque de texto', ancho: 1, automatica: false, anchoLibre: true,
    ayuda: 'Solo palabras: un mensaje destacado, una frase, un recordatorio.',
    campos: ['imagen'],
  },
  {
    id: 'separador', nombre: 'Separador', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Una línea con título, o un espacio en blanco, para dividir el tablero en secciones.',
    campos: [],
  },
  {
    id: 'contador', nombre: 'Días sin accidentes', ancho: 1, automatica: false, anchoLibre: true,
    ayuda: 'Usted pone la fecha del último accidente y la meta. Los días se cuentan solos.',
    campos: ['desde_contador', 'meta', 'leyenda', 'imagen'],
  },
  {
    id: 'alerta', nombre: 'Alerta', ancho: 1, automatica: false,
    ayuda: 'Un aviso con fecha de vencimiento: helada, lluvia, vía cerrada.',
    campos: ['imagen'],
  },
  {
    id: 'capacitaciones', nombre: 'Próximas capacitaciones', ancho: 1, automatica: true,
    ayuda: 'Sale del Plan Anual. No hay que escribir nada.',
    campos: [],
  },
  {
    id: 'pausa', nombre: 'Pausa activa', ancho: 1, automatica: false,
    ayuda: 'La hora y el ejercicio del día.',
    campos: ['hora', 'imagen'],
  },
  {
    id: 'formacion', nombre: 'Mi formación', ancho: 1, automatica: true,
    ayuda: 'Lo que cada quien tiene pendiente en SSTudio. Cada uno ve lo suyo.',
    campos: [],
  },
  {
    id: 'reconocimiento', nombre: 'Reconocimiento', ancho: 1, automatica: false,
    ayuda: 'A quién se le reconoce algo bien hecho este mes. Queda mejor con la foto.',
    campos: ['imagen'],
  },
  {
    id: 'epp', nombre: 'EPP de hoy', ancho: 1, automatica: false,
    ayuda: 'Los elementos de protección que toca usar en la labor del día.',
    campos: ['items', 'imagen'],
  },
  {
    // Se llamaba COPASST, pero la franja sirve igual para mandar al RePortal o
    // a cualquier otro sitio, y el nombre del comité confundía sobre a dónde
    // lleva el botón.
    id: 'copasst', nombre: 'Franja con botón', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Una franja ancha con un llamado y un botón: reunión del COPASST, RePortal, lo que sea.',
    campos: ['cta', 'imagen'],
  },
  {
    id: 'carrusel', nombre: 'Carrusel de imágenes', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Varias imágenes que van rotando solas. En el celular se pasan con el dedo.',
    campos: ['imagenes', 'cta'],
  },
  {
    id: 'accesos', nombre: 'Accesos rápidos', ancho: 3, automatica: false, anchoLibre: true,
    ayuda: 'Botones grandes a lo que usted quiera destacar: reportar, su formación, lo que entregaron. Puede dejar uno flotando en el celular para que lo siga al bajar.',
    campos: ['accesos'],
  },
  {
    id: 'nota', nombre: 'Nota libre', ancho: 1, automatica: false, anchoLibre: true,
    ayuda: 'Un título, un texto y una imagen si quiere. Para lo que no encaje en los demás.',
    campos: ['imagen'],
  },
]

export const TIPO = (id: string) =>
  TIPOS.find(t => t.id === id) ?? TIPOS[TIPOS.length - 1]

// ── Cómo se muestra la imagen ──────────────────────────────────────────────

export type Ajuste = 'completa' | 'recortada'
export type Alto = 'auto' | 'baja' | 'media' | 'alta' | 'completa'

/*
 * El alto de una imagen, medido contra la PANTALLA y no en píxeles.
 *
 * Antes eran 150 / 230 / 330 píxeles. Un número en píxeles no sabe en qué
 * aparato está: los mismos 330px son media pantalla en un teléfono y una
 * franja en un monitor. Y «la imagen manda» era peor, porque una foto alta
 * ocupaba la ventana entera y había que bajar a pulso para ver qué seguía.
 *
 * Ahora el alto se dice en porcentaje de la pantalla (`vh`), que es la medida
 * que sí viaja: «media» es media pantalla aquí y allá. Los topes en píxeles
 * evitan los dos extremos —una franja invisible en un celular acostado, una
 * imagen desmedida en un monitor grande.
 *
 * Es también el ajuste que el banner ya hacía bien sin que nadie lo pensara, y
 * por eso el banner era el único que se veía bien en los dos lados.
 */
export const ALTOS: { id: Alto; nombre: string; px: number | null; css: string; ayuda: string }[] = [
  { id: 'auto',  nombre: 'La imagen manda', px: null,
    css: '', ayuda: 'Conserva su forma. Nunca pasa de poco mas de media pantalla.' },
  { id: 'baja',  nombre: 'Baja',   px: 150,
    css: 'clamp(110px, 22vh, 240px)', ayuda: 'Una franja: logos, cabeceras.' },
  { id: 'media', nombre: 'Media',  px: 230,
    css: 'clamp(170px, 34vh, 380px)', ayuda: 'Lo normal para una cartelera.' },
  { id: 'alta',  nombre: 'Alta',   px: 330,
    css: 'clamp(240px, 48vh, 520px)', ayuda: 'Para que la imagen sea lo primero.' },
  /*
   * Sin techo, a propósito.
   *
   * Una cartelera de veinte normas con su letra menuda no es una foto: si se
   * encoge para caber en la pantalla deja de leerse, y entonces no sirve de
   * nada tenerla. Esta opción existe para ese caso y solo para ese caso.
   */
  { id: 'completa', nombre: 'Toda, sin encoger', px: null,
    css: '', ayuda: 'Para carteleras e infografías con letra pequeña: se ve entera aunque haya que bajar.' },
]

/*
 * El techo de una imagen sin alto fijo.
 *
 * Que la imagen mande no puede significar que se coma la pantalla: quien
 * entra tiene que alcanzar a ver que debajo hay algo más, o no baja. Seis
 * décimos de pantalla dejan la imagen grande y el borde de lo que sigue.
 */
export const TECHO_IMAGEN = '60vh'

/** El alto de la caja de una imagen, listo para CSS. '' = lo pone la imagen. */
export function altoCss(t: Pick<Tarjeta, 'datos'>): string {
  const suelto = Number(t.datos?.altoPx)
  if (Number.isFinite(suelto) && suelto > 0) {
    // Un alto puesto a mano se respeta, pero tampoco puede pasarse: se escribió
    // arrastrando la manija en un computador.
    const px = Math.min(ALTO_MAXIMO, Math.max(ALTO_MINIMO, Math.round(suelto)))
    return `min(${px}px, ${TECHO_IMAGEN})`
  }
  const encontrado = ALTOS.find(a => a.id === t.datos?.alto)
  if (!encontrado || !encontrado.css) {
    return ajusteDe(t) === 'recortada' ? ALTOS[2].css : ''
  }
  return encontrado.css
}

/** ¿Esta imagen puede pasarse del techo de pantalla? */
export const sinTecho = (t: Pick<Tarjeta, 'datos'>): boolean => t.datos?.alto === 'completa'

/*
 * Hacia dónde se recorta una imagen que no cabe.
 *
 * Un banner ancho en un teléfono angosto no tiene salida buena: o se muestra
 * entero y queda una franja ilegible, o se recorta y se pierden los bordes.
 * La plataforma recorta, que es lo que deja la imagen nítida, y aquí se dice
 * qué parte vale la pena salvar: casi siempre el centro, pero si el logo está
 * a la izquierda o la cara arriba, se corre.
 */
export type Foco = 'centro' | 'izquierda' | 'derecha' | 'arriba' | 'abajo'

export const FOCOS: { id: Foco; nombre: string; css: string }[] = [
  { id: 'centro',    nombre: 'El centro',      css: '50% 50%' },
  { id: 'izquierda', nombre: 'La izquierda',   css: '0% 50%' },
  { id: 'derecha',   nombre: 'La derecha',     css: '100% 50%' },
  { id: 'arriba',    nombre: 'La parte de arriba', css: '50% 0%' },
  { id: 'abajo',     nombre: 'La parte de abajo', css: '50% 100%' },
]

export const focoDe = (t: Pick<Tarjeta, 'datos'>): Foco => {
  const v = t.datos?.foco
  return FOCOS.some(f => f.id === v) ? v : 'centro'
}

export const focoCss = (t: Pick<Tarjeta, 'datos'>): string =>
  FOCOS.find(f => f.id === focoDe(t))!.css

export const AJUSTES: { id: Ajuste; nombre: string; ayuda: string }[] = [
  { id: 'completa',  nombre: 'Completa',  ayuda: 'Se ve toda. Lo que sobre se rellena.' },
  { id: 'recortada', nombre: 'Recortada', ayuda: 'Llena la caja. Puede cortar los bordes.' },
]

/**
 * Por omisión la imagen se ve entera y con la altura que ella misma pida.
 *
 * Antes iba siempre recortada a una banda fija, y una tira de pictogramas
 * quedaba partida por la mitad: se veía medio dibujo y medio texto. Recortar
 * solo tiene sentido cuando la imagen es fondo, y eso lo sabe quien la sube,
 * no el tipo de tarjeta.
 */
export function ajusteDe(t: Pick<Tarjeta, 'datos'>): Ajuste {
  return t.datos?.ajuste === 'recortada' ? 'recortada' : 'completa'
}

export const ALTO_MINIMO = 80
export const ALTO_MAXIMO = 900

/**
 * Qué tan alta se dibuja la imagen, en píxeles. `null` significa que manda la
 * imagen y la tarjeta crece lo que haga falta.
 *
 * `altoPx` gana sobre el preajuste: es lo que queda cuando se estira la imagen
 * con el mouse desde el tablero, y sería raro que arrastrar no mandara sobre
 * una lista de tres opciones.
 */
export function altoDe(t: Pick<Tarjeta, 'datos'>): number | null {
  const suelto = Number(t.datos?.altoPx)
  if (Number.isFinite(suelto) && suelto > 0) {
    return Math.min(ALTO_MAXIMO, Math.max(ALTO_MINIMO, Math.round(suelto)))
  }
  const encontrado = ALTOS.find(a => a.id === t.datos?.alto)
  // Recortar sin una altura fija no significa nada: no habría de dónde recortar.
  if (!encontrado || encontrado.px === null) {
    return ajusteDe(t) === 'recortada' ? 230 : null
  }
  return encontrado.px
}

/**
 * Cuántas columnas ocupa una tarjeta en el tablero.
 *
 * Cada tipo trae un ancho de fábrica, y los que lo permiten dejan que el
 * administrador lo cambie: un póster vertical pide una columna, uno horizontal
 * pide tres, y el tipo de tarjeta no alcanza a saber cuál subieron.
 */
/**
 * En qué columna empieza la tarjeta, si se fijó una.
 *
 * `null` deja que se acomode sola detrás de la anterior, que es como funcionó
 * siempre. Con un número, la tarjeta se planta ahí aunque queden huecos a su
 * izquierda: los huecos son del que diseña, no un error que haya que rellenar.
 */
export function columnaInicial(t: Pick<Tarjeta, 'datos'>): 1 | 2 | 3 | null {
  const c = Number(t.datos?.col)
  return c === 1 || c === 2 || c === 3 ? c : null
}

// ── Tipografías ────────────────────────────────────────────────────────────

/**
 * Las familias que se pueden escoger.
 *
 * Todas existen ya en el equipo o están cargadas por la plataforma: no se baja
 * ninguna fuente nueva. Una tipografía que hay que descargar llega tarde, y el
 * texto baila cuando por fin aparece.
 */
export const FUENTES: { id: string; nombre: string; css: string }[] = [
  { id: 'sistema',  nombre: 'De la plataforma', css: 'var(--font-body, Arial, sans-serif)' },
  { id: 'titular',  nombre: 'Titular',          css: 'var(--font-display, Arial Black, sans-serif)' },
  { id: 'arial',    nombre: 'Arial',            css: 'Arial, Helvetica, sans-serif' },
  { id: 'verdana',  nombre: 'Verdana',          css: 'Verdana, Geneva, sans-serif' },
  { id: 'tahoma',   nombre: 'Tahoma',           css: 'Tahoma, Verdana, sans-serif' },
  { id: 'trebuchet', nombre: 'Trebuchet',       css: '"Trebuchet MS", Tahoma, sans-serif' },
  { id: 'calibri',  nombre: 'Calibri',          css: 'Calibri, Candara, Segoe, sans-serif' },
  { id: 'georgia',  nombre: 'Georgia',          css: 'Georgia, "Times New Roman", serif' },
  { id: 'times',    nombre: 'Times',            css: '"Times New Roman", Times, serif' },
  { id: 'garamond', nombre: 'Garamond',         css: 'Garamond, Georgia, serif' },
  { id: 'impact',   nombre: 'Impact',           css: 'Impact, "Arial Black", sans-serif' },
  { id: 'courier',  nombre: 'Máquina',          css: '"Courier New", Courier, monospace' },
]

export const fuenteDe = (t: Pick<Tarjeta, 'datos'>): string | undefined =>
  FUENTES.find(f => f.id === t.datos?.fuente && f.id !== 'sistema')?.css

export function anchoDe(t: Pick<Tarjeta, 'tipo' | 'datos'>): 1 | 2 | 3 {
  const meta = TIPO(t.tipo)
  if (!meta.anchoLibre) return meta.ancho
  const elegido = Number(t.datos?.ancho)
  return elegido === 1 || elegido === 2 || elegido === 3 ? elegido : meta.ancho
}

export const TIPOS_AUTOMATICOS = new Set(TIPOS.filter(t => t.automatica).map(t => t.id))

// ── Composición de la tarjeta ──────────────────────────────────────────────

/**
 * Las piezas sueltas de una tarjeta y en qué orden van.
 *
 * Hasta ahora el diseño de cada tarjeta estaba cosido en el código: la imagen
 * siempre arriba, el título siempre después. Eso alcanza para publicar, no
 * para diseñar. Guardar el orden como dato deja mover cada pieza sin tocar el
 * programa, y cada tipo de tarjeta solo tiene que decir qué piezas tiene.
 */
export type Pieza = 'imagen' | 'etiqueta' | 'titulo' | 'texto' | 'iconos' | 'boton'

export const PIEZAS: Record<Pieza, string> = {
  imagen:   'Imagen',
  etiqueta: 'Etiqueta',
  titulo:   'Título',
  texto:    'Descripción',
  iconos:   'Pictogramas',
  boton:    'Botón',
}

const ORDEN_POR_DEFECTO: Pieza[] = ['imagen', 'etiqueta', 'titulo', 'texto', 'iconos', 'boton']

/**
 * Cómo se llama la tarjeta para quien la administra.
 *
 * No se ve en el tablero. Hace falta porque el título es texto que lee el
 * trabajador, y ponerle «Banner» a un recuadro para reconocerlo en la lista
 * terminaba con la palabra «Banner» escrita en la pantalla de todos.
 */
export const nombreDe = (t: Pick<Tarjeta, 'tipo' | 'titulo' | 'datos'>): string => {
  const propio = typeof t.datos?.nombre === 'string' ? t.datos.nombre.trim() : ''
  return propio || (t.titulo ?? '').trim() || TIPO(t.tipo).nombre
}

/**
 * Las piezas que el administrador apagó.
 *
 * Apagar no es lo mismo que borrar el texto: la etiqueta «ANUNCIO» no es un
 * campo que se pueda vaciar, y el rótulo «PRÓXIMAS CAPACITACIONES» se escribe
 * solo. Para que no se vean hace falta decirlo aparte.
 */
export const ocultosDe = (t: Pick<Tarjeta, 'datos'>): string[] =>
  Array.isArray(t.datos?.ocultos) ? t.datos.ocultos.filter((p: any) => typeof p === 'string') : []

export const seVe = (t: Pick<Tarjeta, 'datos'>, pieza: string): boolean =>
  !ocultosDe(t).includes(pieza)

/**
 * El orden guardado, completado con lo que falte.
 *
 * Se vuelve a agregar cualquier pieza que no esté en la lista: si mañana se
 * añade una pieza nueva, las tarjetas de hoy la muestran al final en vez de
 * perderla por no estar nombrada.
 */
export function ordenDe(t: Pick<Tarjeta, 'datos'>): Pieza[] {
  const guardado: Pieza[] = Array.isArray(t.datos?.orden)
    ? t.datos.orden.filter((p: any) => p in PIEZAS)
    : []
  const faltan = ORDEN_POR_DEFECTO.filter(p => !guardado.includes(p))
  return [...guardado, ...faltan]
}

export type Alineacion = 'izquierda' | 'centro' | 'derecha'

export const alineacionDe = (t: Pick<Tarjeta, 'datos'>): Alineacion =>
  t.datos?.alineacion === 'centro' || t.datos?.alineacion === 'derecha'
    ? t.datos.alineacion : 'izquierda'

/**
 * Cómo se reparten el espacio la imagen y el texto.
 *
 * Apilado es lo de siempre: uno debajo del otro, en el orden que diga la
 * tarjeta. Al lado los pone en dos columnas, y superpuesto manda el texto
 * sobre la imagen.
 */
export type Disposicion = 'apilado' | 'izquierda' | 'derecha' | 'superpuesto'

export const DISPOSICIONES: { id: Disposicion; nombre: string }[] = [
  { id: 'apilado',     nombre: 'Uno debajo del otro' },
  { id: 'izquierda',   nombre: 'Imagen a la izquierda' },
  { id: 'derecha',     nombre: 'Imagen a la derecha' },
  { id: 'superpuesto', nombre: 'Texto sobre la imagen' },
]

export function disposicionDe(t: Pick<Tarjeta, 'datos'>): Disposicion {
  const d = t.datos?.disposicion
  if (d === 'izquierda' || d === 'derecha' || d === 'superpuesto' || d === 'apilado') return d
  // Antes solo había una casilla de "texto encima"; las tarjetas que la tengan
  // marcada siguen viéndose igual sin que nadie las vuelva a tocar.
  return t.datos?.superpuesto ? 'superpuesto' : 'apilado'
}

/** Cuánto del ancho se lleva la imagen cuando van lado a lado. */
export type Proporcion = 'tercio' | 'mitad' | 'dos_tercios'

export const PROPORCIONES: { id: Proporcion; nombre: string; parte: string }[] = [
  { id: 'tercio',      nombre: 'Un tercio',  parte: '33%' },
  { id: 'mitad',       nombre: 'La mitad',   parte: '50%' },
  { id: 'dos_tercios', nombre: 'Dos tercios', parte: '66%' },
]

export const proporcionDe = (t: Pick<Tarjeta, 'datos'>) =>
  PROPORCIONES.find(p => p.id === t.datos?.proporcion) ?? PROPORCIONES[1]

/**
 * La paleta para el texto.
 *
 * Son colores sueltos, no los cinco de la tarjeta: aquí no se está marcando
 * una alerta ni un logro, se está escogiendo con qué se lee mejor sobre el
 * fondo que haya quedado. Además del muestrario, se puede escribir cualquier
 * color, porque una empresa tiene los suyos y no van a estar en una lista de
 * dieciocho.
 */
export const PALETA_TEXTO: { nombre: string; hex: string }[] = [
  { nombre: 'Blanco',    hex: '#FFFFFF' },
  { nombre: 'Hueso',     hex: '#E8EDF7' },
  { nombre: 'Gris',      hex: '#8595AD' },
  { nombre: 'Pizarra',   hex: '#42526E' },
  { nombre: 'Oscuro',    hex: '#0B1736' },
  { nombre: 'Negro',     hex: '#000000' },
  { nombre: 'Cian',      hex: '#22D3EE' },
  { nombre: 'Turquesa',  hex: '#06B6D4' },
  { nombre: 'Azul',      hex: '#3B82F6' },
  { nombre: 'Azul hondo', hex: '#1D4ED8' },
  { nombre: 'Morado',    hex: '#8B5CF6' },
  { nombre: 'Rosa',      hex: '#EC4899' },
  { nombre: 'Rojo',      hex: '#EF4444' },
  { nombre: 'Naranja',   hex: '#F97316' },
  { nombre: 'Ámbar',     hex: '#F59E0B' },
  { nombre: 'Amarillo',  hex: '#FACC15' },
  { nombre: 'Lima',      hex: '#84CC16' },
  { nombre: 'Verde',     hex: '#10B981' },
  { nombre: 'Verde SST', hex: '#6BA644' },
  { nombre: 'Oliva',     hex: '#4D7A2E' },
]

/** Los textos que se pueden pintar por separado. */
export type PiezaTexto = 'rotulo' | 'titulo' | 'numero' | 'texto'

export const PIEZAS_TEXTO: { id: PiezaTexto; nombre: string }[] = [
  { id: 'rotulo', nombre: 'Rótulo' },
  { id: 'titulo', nombre: 'Título' },
  { id: 'numero', nombre: 'Número' },
  { id: 'texto',  nombre: 'Descripción' },
]

/**
 * Cómo se llama cada pieza en cada tarjeta.
 *
 * «Título» en el contador no es el título de arriba: es la frase que va pegada
 * al número. Llamarlas a todas igual obligaba a adivinar cuál se iba a mover
 * al tocar un control, y se tocaba el que no era.
 */
/**
 * Qué textos tiene cada tarjeta, cómo se llaman y con qué escala se miden.
 *
 * Esta tabla es la que evita el enredo de siempre: en la franja del COPASST no
 * hay más que un rótulo y una frase, pero el editor mostraba también «Título»
 * y «Número», que no movían nada —y la frase se movía desde «Descripción», que
 * es el último sitio donde uno la buscaría.
 *
 * `columna` dice de qué escala se saca el tamaño: el título de un anuncio es un
 * titular y el de una franja es una etiqueta, aunque los dos se llamen título.
 */
export interface TextoDeTarjeta { pieza: PiezaTexto; nombre: string; columna: PiezaTexto }

const T = (pieza: PiezaTexto, nombre: string, columna: PiezaTexto = pieza): TextoDeTarjeta =>
  ({ pieza, nombre, columna })

export const TEXTOS_POR_TIPO: Partial<Record<TipoTarjeta, TextoDeTarjeta[]>> = {
  anuncio: [T('titulo', 'Título'), T('texto', 'Descripción')],
  contador: [
    T('rotulo', 'Rótulo de arriba'),
    T('numero', 'El número'),
    T('titulo', 'Frase junto al número', 'texto'),
    T('texto', 'Meta y nota', 'rotulo'),
  ],
  poster:    [T('titulo', 'Título sobre la foto', 'texto'), T('texto', 'Pie de foto', 'rotulo')],
  banner:    [T('titulo', 'Título'), T('texto', 'Descripción')],
  texto:     [T('titulo', 'Título'), T('texto', 'Descripción')],
  titulo:    [T('titulo', 'El título'), T('texto', 'Bajada')],
  separador: [T('titulo', 'Texto de la línea', 'rotulo'), T('texto', 'Nota al final', 'rotulo')],
  alerta:    [T('rotulo', 'La palabra «Alerta»'), T('titulo', 'Título', 'texto'), T('texto', 'Descripción')],
  reconocimiento: [T('rotulo', 'La palabra «Reconocimiento»'), T('titulo', 'Título', 'texto'), T('texto', 'Descripción')],
  pausa:     [T('titulo', 'Rótulo', 'rotulo'), T('numero', 'La hora'), T('texto', 'Descripción')],
  epp:       [T('titulo', 'Rótulo', 'rotulo'), T('texto', 'Elementos y nota')],
  copasst:   [T('titulo', 'Rótulo', 'rotulo'), T('texto', 'La frase', 'texto')],
  nota:      [T('titulo', 'Rótulo', 'rotulo'), T('texto', 'Descripción')],
  capacitaciones: [T('titulo', 'Rótulo', 'rotulo'), T('texto', 'Las capacitaciones')],
  formacion: [T('titulo', 'Rótulo', 'rotulo'), T('numero', 'El porcentaje'), T('texto', 'Descripción')],
}

const TEXTOS_GENERICOS: TextoDeTarjeta[] = PIEZAS_TEXTO.map(p => T(p.id, p.nombre))

export const textosDe = (tipo: string): TextoDeTarjeta[] =>
  TEXTOS_POR_TIPO[tipo as TipoTarjeta] ?? TEXTOS_GENERICOS

export const columnaDe = (tipo: string, pieza: PiezaTexto): PiezaTexto =>
  textosDe(tipo).find(x => x.pieza === pieza)?.columna ?? pieza

export const nombrePieza = (tipo: string, pieza: PiezaTexto): string =>
  textosDe(tipo).find(x => x.pieza === pieza)?.nombre
  ?? PIEZAS_TEXTO.find(p => p.id === pieza)!.nombre

/** Cómo se llama el campo del título en cada tarjeta. */
export const nombreCampoTitulo = (tipo: string): string =>
  tipo === 'contador' ? 'Rótulo de arriba'
    : tipo === 'separador' ? 'Texto de la línea'
      : nombrePieza(tipo, 'titulo')

/**
 * La medida de un texto, con la escala que le toque en su tarjeta.
 * Esto es lo que se usa en las tarjetas: `medidaDe` sigue valiendo cuando
 * pieza y escala son la misma cosa.
 */
export const medida = (t: Pick<Tarjeta, 'tipo' | 'datos'>, pieza: PiezaTexto): string =>
  medidaComo(t, pieza, columnaDe(t.tipo, pieza))

/** Dónde va el texto respecto del número, en la tarjeta del contador. */
export type DondeTexto = 'abajo' | 'arriba' | 'izquierda' | 'derecha'

export const DONDE_TEXTO: { id: DondeTexto; nombre: string }[] = [
  { id: 'abajo',     nombre: 'Bajo el número' },
  { id: 'arriba',    nombre: 'Sobre el número' },
  { id: 'izquierda', nombre: 'A la izquierda' },
  { id: 'derecha',   nombre: 'A la derecha' },
]

export const dondeTextoDe = (t: Pick<Tarjeta, 'datos'>): DondeTexto =>
  (DONDE_TEXTO.find(d => d.id === t.datos?.dondeTexto)?.id) ?? 'abajo'

/** La frase pegada al número. Vacía a propósito es vacía; sin poner, la de siempre. */
export function leyendaDe(t: Pick<Tarjeta, 'datos'>, dias: number | null): string {
  const propia = t.datos?.leyenda
  if (typeof propia === 'string') return propia
  return dias === 1 ? 'día sin accidentes' : 'días sin accidentes'
}

const esHex = (v: any): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)

/**
 * El color de un texto concreto.
 *
 * Primero el que se le haya puesto a esa pieza, después el general de la
 * tarjeta, y si no hay ninguno, `null` para que mande el que le corresponde al
 * fondo. Así cambiar el color de todo sigue siendo un solo gesto, y pintar el
 * número de otro color no obliga a repintar lo demás.
 */
export function tintaDe(t: Pick<Tarjeta, 'datos'>, pieza: PiezaTexto): string | null {
  const propio = t.datos?.tintas?.[pieza]
  if (esHex(propio)) return propio
  return colorTextoDe(t)
}

/** El color general del texto de la tarjeta, o `null` para el automático. */
export function colorTextoDe(t: Pick<Tarjeta, 'datos'>): string | null {
  const v = t.datos?.colorTexto
  return esHex(v) ? v : null
}

export type Tamano = 'chico' | 'normal' | 'grande' | 'enorme'

/**
 * Cuatro escalas, y cada texto sube con ellas.
 *
 * El número va en su propia escala y no en la del título: en la tarjeta de
 * accidentalidad el número es el mensaje, y con el tamaño del título se
 * perdería entre las letras.
 */
export const TAMANOS: {
  id: Tamano; nombre: string; titulo: string; texto: string; rotulo: string; numero: string
}[] = [
  { id: 'chico',  nombre: 'Chico',  titulo: 'clamp(17px, 1.6vw, 21px)', texto: '13px', rotulo: '10px', numero: 'clamp(30px, 4vw, 40px)' },
  { id: 'normal', nombre: 'Normal', titulo: 'clamp(22px, 2.6vw, 32px)', texto: '15px', rotulo: '11px', numero: 'clamp(44px, 6vw, 62px)' },
  { id: 'grande', nombre: 'Grande', titulo: 'clamp(28px, 3.4vw, 42px)', texto: '17px', rotulo: '12px', numero: 'clamp(58px, 8vw, 86px)' },
  { id: 'enorme', nombre: 'Enorme', titulo: 'clamp(34px, 4.6vw, 58px)', texto: '19px', rotulo: '13px', numero: 'clamp(76px, 11vw, 124px)' },
]

export const tamanoDe = (t: Pick<Tarjeta, 'datos'>) =>
  TAMANOS.find(x => x.id === t.datos?.tamano) ?? TAMANOS[1]

/**
 * El tamaño de un texto concreto.
 *
 * Primero el que se le haya puesto a esa pieza, y si no, el general de la
 * tarjeta. Igual que con los colores: subir todo sigue siendo un solo gesto, y
 * agrandar solo el número no obliga a tocar lo demás.
 *
 * Cada pieza lee su propia columna de la escala, así que «Grande» en el número
 * y «Grande» en el rótulo no son el mismo número de píxeles: un rótulo del
 * tamaño de un número dejaría de ser un rótulo.
 */
export const PX_MINIMO = 8
export const PX_MAXIMO = 200

/**
 * La medida de una pieza, leyendo la columna que se le indique.
 *
 * Hace falta porque un mismo nombre de pieza no pesa igual en cada tarjeta: el
 * título del anuncio es un titular, y el «días sin accidentes» del contador es
 * un pie del número. Los dos los manda el control «Título», pero con la
 * columna que le corresponda a cada uno; si no, poner el contador en normal
 * le ponía el pie en treinta y dos píxeles.
 *
 * El número escrito a mano manda sobre todo: es lo más concreto que puede
 * pedir quien diseña, y las escalas solo están para no tener que pensar en
 * píxeles cuando no hace falta.
 */
/**
 * Con la letra elástica, el tamaño se mide contra el ancho de la tarjeta y no
 * contra el de la ventana.
 *
 * `cqi` es el ancho de la propia tarjeta, así que al angostarla la letra baja
 * sola. Se conservan los topes de la escala para que no se vuelva ilegible en
 * una tarjeta angosta ni desmedida en una de tres columnas.
 */
const elastico = (base: string): string => {
  // De la escala se toma su valor mayor como referencia; de un número escrito
  // a mano, el número mismo.
  const n = base.endsWith('px')
    ? Number(base.replace('px', ''))
    : Number((base.match(/([\d.]+)px\s*\)\s*$/) ?? [])[1])
  if (!Number.isFinite(n) || !n) return base

  // Calibrado para que una tarjeta de una columna quede en el 60 % y una de
  // tres en el 160 %. La primera versión conservaba los topes de la escala,
  // pensados para el ancho de la ventana, y la letra se quedaba pegada al tope
  // en los dos casos: cambiaba de uno a tres columnas y no se movía.
  return `clamp(${(n * 0.6).toFixed(1)}px, ${(n / 7.8).toFixed(2)}cqi, ${(n * 1.6).toFixed(1)}px)`
}

export const esElastica = (t: Pick<Tarjeta, 'datos'>): boolean => t.datos?.letraElastica === true

export function medidaComo(
  t: Pick<Tarjeta, 'datos'>, pieza: PiezaTexto, columna: PiezaTexto,
): string {
  const px = Number(t.datos?.px?.[pieza])
  const base = Number.isFinite(px) && px >= PX_MINIMO && px <= PX_MAXIMO
    ? `${Math.round(px)}px`
    : (TAMANOS.find(x => x.id === t.datos?.tamanos?.[pieza]) ?? tamanoDe(t))[columna]

  /*
   * La misma tarjeta, proporcionada en las dos pantallas.
   *
   * Las medidas de este tablero son píxeles fijos escogidos mirando un
   * computador. Un título de 48px en una tarjeta de tres columnas (1.100px de
   * ancho) es una cabecera; esa misma tarjeta en un teléfono mide 350px y los
   * 48px se comen la pantalla. No era culpa de la imagen ni de quien la sube:
   * el número estaba atado a un ancho que en el celular no existe.
   *
   * `--escala-tablero` corrige esa proporción. Vale 1 en el computador —donde
   * la medida escrita es exactamente la que se ve, igual que siempre— y baja
   * en el celular según cuánto se angostó la tarjeta. Las de una columna no
   * se tocan: ya medían casi lo mismo en los dos lados.
   *
   * Quien prefiera la letra elástica de antes la sigue teniendo; esa ya se
   * mide contra la tarjeta, así que no se le aplica la escala encima.
   */
  if (esElastica(t)) return elastico(base)
  return `calc(var(--escala-tablero, 1) * (${base}))`
}

export const medidaDe = (t: Pick<Tarjeta, 'datos'>, pieza: PiezaTexto): string =>
  medidaComo(t, pieza, pieza)

/**
 * El grosor de un texto, si se pidió uno.
 *
 * `undefined` deja el que trae la pieza: el título ya nace grueso y la
 * descripción delgada, y forzar un valor a todas las igualaría.
 */
export function grosorDe(t: Pick<Tarjeta, 'datos'>, pieza: PiezaTexto): number | undefined {
  const v = t.datos?.negritas?.[pieza]
  if (v === true) return 800
  if (v === false) return 400
  return undefined
}

/**
 * Los píxeles que de verdad está usando una pieza, para mostrarlos en el
 * casillero del editor aunque nadie haya escrito un número todavía.
 */
export function pxDe(t: Pick<Tarjeta, 'datos'>, pieza: PiezaTexto): number | null {
  const px = Number(t.datos?.px?.[pieza])
  if (Number.isFinite(px) && px >= PX_MINIMO && px <= PX_MAXIMO) return Math.round(px)
  return null
}

export type Aire = 'pegado' | 'normal' | 'suelto' | 'amplio'

export const AIRES: { id: Aire; nombre: string; px: number }[] = [
  { id: 'pegado', nombre: 'Pegado', px: 12 },
  { id: 'normal', nombre: 'Normal', px: 20 },
  { id: 'suelto', nombre: 'Suelto', px: 32 },
  { id: 'amplio', nombre: 'Amplio', px: 48 },
]

/** Cuánto aire lleva la tarjeta por dentro. */
export const aireDe = (t: Pick<Tarjeta, 'datos'>) =>
  (AIRES.find(a => a.id === t.datos?.aire) ?? AIRES[1]).px

// ── Pictogramas ────────────────────────────────────────────────────────────

/**
 * Señales que se pueden colgar en cualquier tarjeta, en una fila bajo el texto.
 *
 * Son los nombres de los iconos de la librería que ya usa toda la plataforma;
 * aquí solo se escoge cuáles tienen sentido en SST y cómo se llaman en
 * español, para que el administrador no tenga que buscar entre dos mil.
 */
export const PICTOGRAMAS: { id: string; nombre: string }[] = [
  { id: 'HardHat',        nombre: 'Casco' },
  { id: 'Glasses',        nombre: 'Gafas' },
  { id: 'Hand',           nombre: 'Guantes' },
  { id: 'Footprints',     nombre: 'Botas' },
  { id: 'Ear',            nombre: 'Oídos' },
  { id: 'Wind',           nombre: 'Respirador' },
  { id: 'Shirt',          nombre: 'Chaleco' },
  { id: 'Anchor',         nombre: 'Arnés' },
  { id: 'AlertTriangle',  nombre: 'Peligro' },
  { id: 'Flame',          nombre: 'Fuego' },
  { id: 'Zap',            nombre: 'Eléctrico' },
  { id: 'Biohazard',      nombre: 'Biológico' },
  { id: 'FlaskConical',   nombre: 'Químico' },
  { id: 'Volume2',        nombre: 'Ruido' },
  { id: 'Sun',            nombre: 'Sol' },
  { id: 'Droplets',       nombre: 'Agua' },
  { id: 'Truck',          nombre: 'Vehículos' },
  { id: 'Ban',            nombre: 'Prohibido' },
  { id: 'HeartPulse',     nombre: 'Salud' },
  { id: 'Stethoscope',    nombre: 'Médico' },
  { id: 'Siren',          nombre: 'Emergencia' },
  { id: 'DoorOpen',       nombre: 'Evacuación' },
  { id: 'Phone',          nombre: 'Teléfono' },
  { id: 'Users',          nombre: 'Personas' },
  { id: 'GraduationCap',  nombre: 'Formación' },
  { id: 'Recycle',        nombre: 'Ambiental' },
  { id: 'Leaf',           nombre: 'Campo' },
  { id: 'ShieldCheck',    nombre: 'Protección' },
]

export const pictogramasDe = (t: Pick<Tarjeta, 'datos'>): string[] =>
  Array.isArray(t.datos?.iconos) ? t.datos.iconos.filter((i: any) => typeof i === 'string') : []

export const TAMANOS_ICONO: { id: string; nombre: string; caja: number; dibujo: number }[] = [
  { id: 'chico',  nombre: 'Chicos',  caja: 26, dibujo: 14 },
  { id: 'normal', nombre: 'Normales', caja: 34, dibujo: 18 },
  { id: 'grande', nombre: 'Grandes', caja: 46, dibujo: 24 },
  { id: 'enorme', nombre: 'Enormes', caja: 62, dibujo: 32 },
]

export const tamanoIconosDe = (t: Pick<Tarjeta, 'datos'>) =>
  TAMANOS_ICONO.find(x => x.id === t.datos?.tamanoIconos) ?? TAMANOS_ICONO[1]

/**
 * Dónde se posa la fila de pictogramas.
 *
 * `null` los deja en el flujo de la tarjeta, debajo del texto, que es donde
 * estaban. Un par de porcentajes los suelta en cualquier punto de la tarjeta.
 *
 * Se guardan en porcentaje y no en píxeles a propósito: la misma tarjeta mide
 * distinto en el escritorio y en el celular, y un punto fijo en píxeles que en
 * el escritorio cae sobre la esquina de la imagen, en el celular cae fuera de
 * la tarjeta.
 */
export function posicionIconosDe(t: Pick<Tarjeta, 'datos'>): { x: number; y: number } | null {
  const p = t.datos?.iconosPos
  if (!p || typeof p !== 'object') return null
  const x = Number(p.x), y = Number(p.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) }
}

// ── Visibilidad ────────────────────────────────────────────────────────────

export interface Persona {
  centro?: string | null   // worker_profiles.centro_trabajo — PAIPA, DUITAMA, MULTISEDE
  area?: string | null     // users.area
}

/**
 * Quien trabaja en varias sedes ve lo de todas. Es lo contrario de lo que haría
 * una coincidencia exacta de texto, que lo dejaría sin ver ni lo de Paipa ni lo
 * de Duitama justamente por estar en las dos.
 */
const MULTISEDE = 'MULTISEDE'

const norm = (v?: string | null) => (v ?? '').trim().toUpperCase()

export function dirigidaA(audiencia: Audiencia | null | undefined, persona: Persona): boolean {
  const a = audiencia ?? { todos: true }
  if ((a as any).todos) return true

  const centros = ((a as any).centros ?? []).map(norm).filter(Boolean)
  const areas = ((a as any).areas ?? []).map(norm).filter(Boolean)

  // Sin ningún filtro marcado la tarjeta no es de nadie en particular: se trata
  // como dirigida a todos, para que un descuido al editar no la haga invisible.
  if (!centros.length && !areas.length) return true

  const miCentro = norm(persona.centro)
  const miArea = norm(persona.area)

  if (centros.length && (centros.includes(miCentro) || miCentro === MULTISEDE)) return true
  if (areas.length && areas.includes(miArea)) return true
  return false
}

export function enVentana(t: Pick<Tarjeta, 'desde' | 'hasta'>, ahora = new Date()): boolean {
  if (t.desde && new Date(t.desde).getTime() > ahora.getTime()) return false
  if (t.hasta && new Date(t.hasta).getTime() < ahora.getTime()) return false
  return true
}

export function visibleParaTrabajador(t: Tarjeta, persona: Persona, ahora = new Date()): boolean {
  return t.activa && enVentana(t, ahora) && dirigidaA(t.audiencia, persona)
}

/** Estado legible para la pantalla del administrador. */
export function estadoDe(t: Tarjeta, ahora = new Date()): 'apagada' | 'programada' | 'vencida' | 'publicada' {
  if (!t.activa) return 'apagada'
  if (t.desde && new Date(t.desde).getTime() > ahora.getTime()) return 'programada'
  if (t.hasta && new Date(t.hasta).getTime() < ahora.getTime()) return 'vencida'
  return 'publicada'
}

// ── Contador de días ───────────────────────────────────────────────────────

/**
 * Días cumplidos desde la fecha, contando por día de calendario y no por
 * múltiplos de 24 horas: si el último accidente fue ayer a las 11 de la noche,
 * hoy es 1 día, no 0.
 */
export function diasDesde(fecha?: string | null, ahora = new Date()): number | null {
  if (!fecha) return null
  const [y, m, d] = String(fecha).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  const inicio = new Date(y, m - 1, d)
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  const dias = Math.round((hoy.getTime() - inicio.getTime()) / 86400000)
  return dias >= 0 ? dias : null
}

// ── A qué pantalla va cada tarjeta ─────────────────────────────────────────
/*
 * Lo que sirve en un computador no sirve igual en un celular.
 *
 * Un banner ancho con el logo se ve bien en pantalla grande y en el teléfono
 * queda una franja ilegible; una tira de accesos con el pulgar es natural en
 * el celular y sobra en el escritorio, donde está el menú lateral. Antes el
 * tablero era uno solo y había que escoger a cuál de los dos perjudicar.
 *
 * Ahora cada tarjeta dice dónde vive. Por omisión, en las dos: lo que ya
 * estaba publicado no cambia de comportamiento.
 */
export type Dispositivo = 'ambos' | 'celular' | 'computador'

export const DISPOSITIVOS: { id: Dispositivo; nombre: string; ayuda: string }[] = [
  { id: 'ambos',      nombre: 'En las dos',  ayuda: 'Se ve en el celular y en el computador.' },
  { id: 'celular',    nombre: 'Solo celular', ayuda: 'Solo la ve quien entra desde el teléfono.' },
  { id: 'computador', nombre: 'Solo computador', ayuda: 'Solo la ve quien entra desde un computador.' },
]

export const dispositivoDe = (t: { datos?: Record<string, any> | null }): Dispositivo => {
  const v = t.datos?.dispositivo
  return v === 'celular' || v === 'computador' ? v : 'ambos'
}

/** ¿Esta tarjeta se muestra en la pantalla que se está mirando? */
export const vaEnEstaPantalla = (t: { datos?: Record<string, any> | null }, enCelular: boolean) => {
  const d = dispositivoDe(t)
  return d === 'ambos' || (enCelular ? d === 'celular' : d === 'computador')
}

// ── Las imágenes del carrusel ──────────────────────────────────────────────
export const imagenesDe = (t: { datos?: Record<string, any> | null }): string[] =>
  Array.isArray(t.datos?.imagenes) ? t.datos!.imagenes.filter((u: any) => typeof u === 'string' && u) : []

/** Cada cuántos segundos pasa sola la imagen. 0 = no pasa sola. */
export const ROTACION = (t: { datos?: Record<string, any> | null }): number => {
  const v = Number(t.datos?.rotacion)
  return Number.isFinite(v) && v >= 0 ? v : 5
}

// ── Accesos rápidos ────────────────────────────────────────────────────────
/*
 * A dónde puede mandar un acceso.
 *
 * Es una lista cerrada a propósito: son las pantallas del trabajador, no
 * cualquier dirección. Así el administrador no puede dejar un botón que lleve
 * a una pantalla que esa persona no tiene permiso de abrir.
 */
export interface DestinoAcceso {
  href: string
  nombre: string
  /** Nombre del icono de lucide-react. */
  icono: string
  ayuda: string
}

export const DESTINOS: DestinoAcceso[] = [
  { href: '/dashboard/reportal/nuevo', nombre: 'Reportar', icono: 'AlertTriangle',
    ayuda: 'Abrir un reporte: acto o condición insegura, incidente, accidente.' },
  { href: '/dashboard/reportal', nombre: 'Mis reportes', icono: 'FileText',
    ayuda: 'Lo que esa persona ya reportó y en qué va.' },
  { href: '/dashboard/my-plan', nombre: 'Mi formación', icono: 'GraduationCap',
    ayuda: 'Las capacitaciones que tiene pendientes.' },
  { href: '/dashboard/tu-cuentas', nombre: 'Tú Cuentas', icono: 'MessageSquare',
    ayuda: 'Participación: lo que opina y propone.' },
  { href: '/dashboard/mis-entregas', nombre: 'Mis entregas', icono: 'HardHat',
    ayuda: 'Lo que le entregaron y qué falta por recibir.' },
  { href: '/dashboard/my-profile', nombre: 'Mi perfil', icono: 'Briefcase',
    ayuda: 'Sus datos, su firma, su cierre de perfil.' },
  { href: '/dashboard/mi-comite', nombre: 'Mi comité', icono: 'Users',
    ayuda: 'Solo le sirve a quien pertenece a un comité.' },
]

export const DESTINO = (href: string) => DESTINOS.find(d => d.href === href)

export const accesosDe = (t: { datos?: Record<string, any> | null }): string[] =>
  Array.isArray(t.datos?.accesos)
    ? t.datos!.accesos.filter((h: any) => typeof h === 'string' && DESTINO(h))
    : []

/*
 * El que queda flotando en el celular.
 *
 * El trabajador baja a leer la cartelera y el acceso a reportar se le queda
 * arriba, fuera de la pantalla: justo cuando ve algo que quiere reportar es
 * cuando ya no tiene el botón. Este se queda encima de la barra, siguiéndolo.
 */
export const accesoFijo = (t: { datos?: Record<string, any> | null }): string | null => {
  const h = t.datos?.fijo
  return typeof h === 'string' && DESTINO(h) ? h : null
}
