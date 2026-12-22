// ─── Inspecciones de seguridad y salud en el trabajo ─────────────────────
// La definición que comparten el formato, la pantalla donde se diligencia y
// el PDF que sale. Un formato nuevo es un registro más en la base, no una
// pantalla nueva: por eso los criterios viven en el dato y no en el código.
//
// El modelo está pegado al AVC-FR20 porque ese es el formato real que hay
// que reproducir: un encabezado con fecha, lugar, hora, responsables y
// periodicidad; una fila por elemento inspeccionado; y una columna por
// criterio, que se marca C, NC o NA.
// ─────────────────────────────────────────────────────────────────────────

/**
 * Lo que se marca en cada criterio.
 *
 * El NA no es «no sé»: es «esto no aplica a este elemento» —un extintor sin
 * manguera no tiene manguera que revisar—. Por eso el NA sale del cálculo de
 * cumplimiento en vez de contar como incumplido.
 */
/**
 * Los colores corporativos, sacados del Excel AVC-FR20 celda por celda.
 *
 * No son «un verde parecido»: son los que la hoja trae. El formato impreso y
 * el que sale de la plataforma se ponen uno al lado del otro, y un verde
 * distinto se nota de una.
 */
export const COLORES = {
  /** El verde de las bandas de rótulo. Lleva letra blanca encima. */
  verde: '#1B3D29',
  /** El crema del encabezado de la tabla. */
  crema: '#EFE693',
  /** La X de la periodicidad, y los NC. */
  rojo: '#FF0000',
  /** La hoja es Arial de punta a punta. */
  fuente: 'Arial',
} as const

export type Marca = 'C' | 'NC' | 'NA'

export const MARCAS: { id: Marca; nombre: string; color: string; ayuda: string }[] = [
  { id: 'C', nombre: 'C', color: '#10B981',
    ayuda: 'Cumple el criterio.' },
  { id: 'NC', nombre: 'NC', color: '#EF4444',
    ayuda: 'No cumple. Es un hallazgo: pide decir qué se encontró, y se puede '
         + 'pasar a la Matriz de Mejoras con responsable y fecha.' },
  { id: 'NA', nombre: 'NA', color: '#6B7280',
    ayuda: 'No aplica a este elemento. No cuenta como incumplido ni baja el '
         + 'porcentaje: sale de la cuenta.' },
]

export const marcaDe = (m: string | null | undefined) =>
  MARCAS.find(x => x.id === m) ?? null

/** Un criterio que se revisa con los ojos y se marca C, NC o NA. */
/**
 * Qué se responde de un renglón.
 *
 * 'calificacion' es lo de siempre: cumple, no cumple o no aplica.
 * 'inventario' es lo que pide el bloque de contenido del botiquín, donde de
 * cada insumo se anota cuántos hay, cuándo se vence y si está bueno o malo.
 * No es una calificación: es un conteo, y meterlo a la fuerza en tres
 * casillas de C/NC/NA pierde la cantidad y la fecha, que es lo que sirve
 * para reponer a tiempo.
 */
/**
 * Cómo se responde un criterio.
 *
 * - `calificacion`: una casilla con C, NC o NA, que es lo corriente.
 * - `inventario`: cantidad, fecha de vencimiento y si está bueno o malo.
 * - `doble`: dos casillas y una X en la que toque —«cumple / no cumple»,
 *   «bueno / malo», «apta / no apta»—, como el formato de tijeras de podar.
 */
export type TipoRespuesta = 'calificacion' | 'inventario' | 'doble'

export interface Criterio {
  id: string
  titulo: string
  /** Qué mirar exactamente. Sale al dejar el cursor encima. */
  ayuda?: string
  /** Lo hereda del grupo al aplanarlos; no se escribe a mano. */
  respuesta?: TipoRespuesta
  /** De qué bloque viene. También lo hereda al aplanarlos. */
  grupo?: string
  /**
   * Las dos casillas de un criterio que se responde con X. La primera es la
   * buena. Si no se dicen, se usan las del grupo.
   */
  opciones?: [string, string]
  /**
   * Si el criterio se califica en casillas separadas —una para C, otra para
   * NC y otra para NA— en vez de en una sola donde se escribe la marca.
   */
  enCasillas?: boolean
}

/** Dónde termina cada columna de la hoja de pie, en caracteres de Excel. */
export interface CortesHojaDePie {
  total: number
  numero: number
  aspecto: number
  c: number
  nc: number
  na: number
  planActividad: number
  planResponsable: number
  /**
   * A qué escala imprime el Excel esta hoja, en porcentaje.
   *
   * Es lo que decide cuántos renglones caben en una página: con ella los
   * bloques se reparten en las hojas que haga falta, cada una con su
   * encabezado, en vez de aplastarlos todos en una sola.
   */
  escala?: number
  /**
   * Los cinco cortes del control del documento, más el borde: dónde
   * terminan el logo, la versión, el código, el área y las dos fechas.
   */
  doc?: number[]
  /**
   * Los cuatro cortes de las filas de datos: dónde terminan el primer
   * rótulo, su valor, el segundo rótulo y su valor. Lo que sigue es la
   * periodicidad.
   */
  datos?: number[]
  /** Las dos casillas de «Aplica» y «No aplica» del título de bloque. */
  aplicaDesde?: number
  aplicaCasilla?: number
  noAplicaDesde?: number
  noAplicaCasilla?: number
}

/** Lo mismo para la hoja de columnas: anchos, no cortes. */
/**
 * Los cortes del encabezado de una hoja acostada, en caracteres del Excel.
 *
 * No todos los formatos reparten igual esa parte: el de extintores da
 * mucho espacio al logo y pone el lugar antes de la hora, el de botiquines
 * aprieta el control del documento. Copiarlos de uno a otro dejaba
 * «Versión» partido en tres renglones.
 */
export interface CortesEncabezado {
  /** Los cinco rótulos del control del documento, tal cual los escribe el
   * Excel: unos dicen «Fecha Elaboración» y otros «Fecha de Elaboración». */
  rotulos?: string[]
  /** Cómo llama al responsable: unos dicen «DE LA» y otros no. */
  rotuloResponsable?: string
  /** Hasta dónde llega el logo. */
  logo: number
  /** Los cinco cortes del control del documento, hasta el borde. */
  doc: number[]
  /** Los tres tríos (inicio del rótulo, inicio del valor, fin). */
  datos: number[][]
  /** Qué dato va en cada hueco, en el orden en que están en la hoja. */
  campos: ('fecha' | 'hora' | 'lugar')[]
  /**
   * La periodicidad: dónde empieza, dónde acaba su rótulo, y los cuatro
   * cortes de las dos columnas de opción con su casilla.
   */
  periodicidad: number[]
  /**
   * Cuántas filas de datos lleva: dos casi siempre, tres en el de
   * señalización, que separa el lugar en su propia fila.
   */
  filasDeDatos?: number
  /**
   * Si el rótulo de la periodicidad va en una fila entera encima de sus
   * opciones, en vez de a su izquierda. Así está la hoja de señalización.
   */
  rotuloArriba?: boolean
  /**
   * Qué rótulo lleva cada columna de la fila de abajo, en el orden en que
   * van. Casi siempre es el responsable, su cargo y el responsable del
   * lugar; en los de duchas y puntos ecológicos el tercero es el área.
   */
  abajo?: ('responsable' | 'cargo' | 'responsable_lugar' | 'area')[]
}

/**
 * Cómo reparte su hoja un formato de los que llevan un elemento por
 * renglón. Todo sale del Excel, medido en caracteres desde el borde
 * izquierdo; nada se calcula a ojo.
 */

/**
 * Hay formatos que no son una tabla de criterios sino un formulario: una
 * hoja con secciones donde se escribe a mano lo que se encontró. El de
 * inspecciones no planeadas es el primero. Cada sección dice qué lleva y
 * en qué sitio de la hoja, leído del Excel.
 */
export type FilaFormulario =
  /** Varias casillas de las que se marca una, con su rótulo al lado. */
  | {
      clase: 'casillas'
      clave: string
      /** De qué color va el recuadro: unas secciones lo llevan verde. */
      fondo?: 'verde' | 'amarillo'
      /** Cada opción: dónde empieza el rótulo, dónde su casilla y dónde acaba. */
      opciones: { texto: string; x0: number; x1: number; x2: number }[]
    }
  /** Rótulo y espacio para escribir, uno o dos en el mismo renglón. */
  | {
      clase: 'campos'
      campos: { clave: string; etiqueta: string; x0: number; x1: number; x2: number }[]
    }
  /** Una franja de un solo título, como «DESCRIPCIÓN». */
  | { clase: 'franja'; texto: string; x0: number; x1: number }
  /** La cabecera de una tabla y debajo sus renglones en blanco. */
  | {
      clase: 'tabla'
      clave: string
      numerada?: boolean
      columnas: { clave: string; etiqueta: string; x0: number; x1: number }[]
      renglones: number
      altoRenglon: number
      /** El alto de su fila de rótulos, si no es el de la sección. */
      altoCabecera?: number
    }

export interface SeccionFormulario {
  id: string
  /** El rótulo de la sección: «1. TIPO DE INSPECCIÓN». */
  titulo: string
  /** Si va a lo alto, en una columna angosta a la izquierda. */
  girado?: boolean
  /** Si su rótulo va pegado a la izquierda en vez de centrado. */
  rotuloIzquierda?: boolean
  /** Hasta dónde llega la columna del rótulo girado, o la del título. */
  anchoRotulo: number
  filas: FilaFormulario[]
  /** El alto de cada fila, en puntos del Excel. */
  altos: number[]
  /** El respiro que va debajo de la sección, en puntos. */
  respiro?: number
  /** En qué hoja va, contando desde cero. */
  hoja?: number
}

export interface CortesFormulario {
  total: number
  escala: number
  encabezado: CortesEncabezado
  /** Los altos del encabezado: título, rótulos, valores y el respiro. */
  filas: { titulo: number; rotuloDoc: number; valorDoc: number; respiro: number }
  secciones: SeccionFormulario[]
}

/**
 * Una tabla que va al final del formato y se llena a mano, como la de
 * acciones correctivas de la hoja de tijeras. Sus cortes salen del Excel.
 */
export interface TablaFinal {
  id: string
  titulo: string
  columnas: { clave: string; etiqueta: string; x0: number; x1: number }[]
  renglones: number
  /** Los altos, en puntos del Excel. */
  altoFranja: number
  altoCabecera: number
  altoRenglon: number
  /** Si lleva columna con el número del renglón, y dónde acaba. */
  numerada?: number
}

/** Una raya para firmar, con su rótulo debajo. */
export interface Firma {
  etiqueta: string
  x0: number
  x1: number
}

export interface CortesHojaDeFilas {
  /** La tabla que cierra el formato, si la trae. Va en hoja aparte. */
  tablaFinal?: TablaFinal
  /** Las rayas de firma: unas hojas llevan una y otras dos. */
  firmas?: Firma[]
  /** El ancho del área de impresión. */
  total: number
  /** Los bordes de las columnas que identifican el elemento. */
  ident: number[]
  /** Los bordes de las columnas de criterio: uno más que criterios hay. */
  criterios: number[]
  /** Hasta dónde llega la columna de observaciones, si el formato la trae. */
  observaciones?: number
  /**
   * Si el nombre del criterio va girado. En el de extintores sí, porque la
   * columna es angosta; en los de camillas y kit de derrames va derecho,
   * como está en el Excel.
   */
  girar?: boolean
  /** Los cortes del encabezado, si no son los del de extintores. */
  encabezado?: CortesEncabezado
  /**
   * Si las indicaciones van en una fila entera, de borde a borde, en vez de
   * encima de las columnas de criterio.
   */
  indicacionesEnFila?: boolean
  /**
   * El dibujo que acompaña a las indicaciones, a su derecha: en la hoja de
   * señalización son las tablas de colores y ejemplos de cada señal, que el
   * Excel lleva incrustadas como imagen. Dice desde dónde arranca.
   */
  dibujoIndicaciones?: number
  /**
   * Si la hoja no lleva columna con el número del renglón. La de extintores
   * no la lleva: su primera columna es ya la identificación del extintor.
   */
  sinNumero?: boolean
  /**
   * Si la hoja va de pie en vez de acostada. Casi todas van acostadas,
   * pero la de señalización no: es angosta y larga.
   */
  dePie?: boolean
  /** Los altos del Excel, en puntos. Lo que no se diga, va como el de extintores. */
  filas?: Partial<Record<
    'titulo' | 'rotuloDoc' | 'valorDoc' | 'respiro' | 'datos1' | 'datos2'
    | 'indicaciones' | 'bandas' | 'criterios' | 'casillas' | 'elemento' | 'respiro2'
    | 'observaciones' | 'blanco' | 'antesFirma' | 'firma', number>>
}

export interface CortesHojaDeColumnas {
  /** Los cortes del encabezado, si no son los del de extintores. */
  encabezado?: CortesEncabezado
  rotulo?: number
  numero?: number
  aspecto?: number
  porElemento?: number
  /** Qué parte de la columna del elemento ocupa cada casilla de marca. */
  fraccionMarca?: number
  /**
   * Si el rótulo de cada dato del elemento va al costado izquierdo, con su
   * valor al lado, en vez de encima. Así están el de duchas y el de puntos
   * ecológicos; el de botiquines lo tiene encima.
   */
  datosAlLado?: boolean
}

/** Un grupo de criterios, como las dos bandas del FR20. */
export interface GrupoCriterios {
  id: string
  titulo: string
  criterios: Criterio[]
  /** Qué se responde en este grupo. Si no se dice, se califica. */
  respuesta?: TipoRespuesta
  /** Las dos casillas por defecto de los criterios de dos opciones. */
  opciones?: [string, string]
}

/**
 * Un renglón del plan de acción.
 *
 * Nace de un criterio en no cumple: qué se va a hacer, quién responde y con
 * qué registro de la Matriz de Mejoras quedó enlazado. El número del
 * registro no se escribe a mano: lo pone la plataforma al cerrar.
 */
export interface RenglonPlan {
  actividad?: string | null
  responsable?: string | null
  /** El consecutivo del registro de la Matriz, por ejemplo R-188. */
  registro?: string | null
  registro_id?: string | null
}

/** Lo que se anota de un insumo: cuántos, hasta cuándo y cómo está. */
export interface RenglonInventario {
  cantidad?: number | null
  vence?: string | null
  estado?: 'bueno' | 'malo' | null
}

/**
 * Un formato de inspección.
 *
 * `campos_elemento` dice qué columnas de identificación salen antes de los
 * criterios. No se diligencian: se llenan solas desde el inventario, que es
 * el que sabe el agente y las libras de ese extintor. Pedírselas otra vez al
 * inspector es pedirle que copie a mano lo que la plataforma ya sabe, y que
 * se equivoque.
 */
/**
 * Una columna de identificación del elemento.
 *
 * Sale del inventario, no se diligencia: el inventario es el que sabe el
 * agente y las libras de ese extintor. Pedírselas otra vez al inspector es
 * pedirle que copie a mano lo que la plataforma ya sabe, y que se equivoque.
 */
export interface ColumnaElemento {
  /** Una clave del recurso —codigo, ubicacion, vence_at— o una de sus datos. */
  clave: string
  etiqueta: string
  /**
   * Qué tan ancha, en caracteres de Excel: el mismo número que tiene la
   * columna en el archivo. El PDF escala todo junto para que la hoja entre
   * en la página, así que estos valores se copian del formato y ya.
   */
  ancho?: number
  /**
   * Si en vez de escribirse se marca una de varias casillas, como el tipo
   * de señal del formato de señalización: prohibición, obligación,
   * advertencia o informativa.
   */
  casillas?: string[]
  /** Si el dato es un número, como la cantidad de señales iguales. */
  numero?: boolean
}

/**
 * Un grupo de columnas de identificación. Con título es una banda encima
 * —«INFORMACIÓN ETIQUETA» sobre sus tres columnas, como en el Excel—; sin
 * título, las columnas ocupan todo el alto del encabezado.
 */
export interface BandaElemento {
  titulo: string | null
  columnas: ColumnaElemento[]
}

export interface Formato {
  id: string
  company_id?: string
  codigo: string
  version: string
  nombre: string
  /** De qué tipo son los elementos que inspecciona. */
  /** Qué se inspecciona. En blanco cuando no sale del inventario. */
  tipo_recurso: string | null
  periodicidad: string
  /** El texto de «Indicaciones» que va sobre las columnas. */
  indicaciones: string | null
  grupos: GrupoCriterios[]
  /** Claves de `datos` del recurso que salen como columna informativa. */
  campos_elemento: string[]
  /**
   * En qué revisión va el dibujo de la hoja de fábrica.
   *
   * Existe porque un formato ya sembrado no se entera de las correcciones:
   * la siembra solo mira si el código existe. Cuando aquí se corrige la
   * geometría —y pasó: los anchos quedaron en 153 caracteres en vez de los
   * 178,6 del Excel, y la hoja se salía de la página— se sube este número y
   * los formatos guardados se ponen al día solos al leerlos.
   *
   * Solo toca el dibujo: columnas, lámina y fechas del documento. Los
   * criterios y las indicaciones no se pisan nunca, que es lo que él puede
   * haber cambiado.
   */
  revision: number
  /**
   * Cómo se dibuja la hoja.
   *
   * 'elementos-en-filas' es la del FR20 y el FR34: un elemento por renglón y
   * los criterios en columnas. 'elementos-en-columnas' es la del FR42: los
   * criterios bajan por la izquierda y cada botiquín ocupa su propia
   * columna, tres por hoja. Es la misma inspección dibujada al revés: el
   * modelo de datos no cambia, cambia la hoja.
   */
  orientacion: 'elementos-en-filas' | 'elementos-en-columnas' | 'un-elemento-por-hoja'
    // El formato que no es tabla de criterios sino un formulario de secciones.
    | 'formulario'
  /**
   * Dónde termina cada columna de la hoja de pie, en caracteres de Excel.
   * Cada formato reparte el ancho a su manera; si no se dice, se usan los
   * del AVC-FR21.
   */
  cortes_v?: CortesHojaDePie | null
  /** Lo mismo para la hoja de columnas, la del AVC-FR42. */
  cortes_t?: CortesHojaDeColumnas | null
  /** Los cortes de la hoja de un elemento por renglón. */
  cortes_f?: CortesHojaDeFilas | null
  /** Los cortes de una hoja de formulario, la que no es tabla de criterios. */
  cortes_h?: CortesFormulario | null
  /**
   * Si las columnas de criterio van en blanco en el Excel y quien
   * inspecciona escribe de qué son. Es el caso del de EPP: las diez
   * columnas se llenan con los elementos que se entregaron ese día.
   */
  criterios_nombrables?: boolean
  /**
   * Si cada bloque se puede marcar «No aplica».
   *
   * Los integrales de seguridad lo traen: una caseta sin productos químicos
   * no tiene por qué responder ese bloque entero, y marcarlo es más honesto
   * que poner N/A ocho veces.
   */
  aplica_por_grupo?: boolean
  /**
   * Cuántos renglones de elementos trae impresa la hoja.
   *
   * La hoja tiene un número fijo de renglones y los que sobran van en
   * blanco. Si no caben, se abre una hoja nueva con el encabezado completo,
   * como en los registros físicos. Son trece en el FR20, diez en el FR34 y
   * tres botiquines en el FR42: cada formato trae los suyos.
   */
  filas_elemento: number
  /** Las mismas columnas, pero agrupadas como las agrupa la hoja. */
  columnas_elemento: BandaElemento[]
  /** El dibujo que el formato lleva al final, si lo lleva. */
  pie_imagen: string | null
  pie_titulo: string | null
  /**
   * El control del documento, que es del formato y no de la inspección:
   * cuándo lo aprobó el responsable y cuándo toca revisarlo. Poner ahí la
   * fecha de la inspección es cambiarle el significado a la casilla.
   */
  fecha_responsable: string | null
  fecha_revision: string | null
  activo: boolean
  created_at?: string
}

/**
 * Lo que va en la casilla «Lugar» de la hoja.
 *
 * Lo escrito a mano manda: si alguien se tomó el trabajo de escribirlo, es
 * porque el catálogo no lo decía bien.
 */
export function lugarDe(i: Pick<Inspeccion, 'lugar' | 'finca_nombre' | 'sitio_nombre'>): string {
  const aMano = String(i.lugar ?? '').trim()
  if (aMano) return aMano
  return [i.finca_nombre, i.sitio_nombre].filter(Boolean).join(' - ')
}

/** Todos los criterios del formato, en orden, aplanados. */
export function criteriosDe(f: Pick<Formato, 'grupos'>): Criterio[] {
  // Cada criterio se lleva puesto qué se responde de él, que lo dice su
  // grupo. Así quien cuenta o quien dibuja no tiene que volver a los grupos.
  return (f.grupos ?? []).flatMap(g =>
    g.criterios.map(cr => ({
      ...cr,
      grupo: g.id,
      respuesta: g.respuesta ?? 'calificacion' as TipoRespuesta,
      opciones: cr.opciones ?? g.opciones,
    })))
}

/**
 * Los criterios de una hoja ya diligenciada.
 *
 * Cuando el formato deja las columnas en blanco para que se escriba qué se
 * revisó —los elementos de protección personal—, a las que nadie nombró no se
 * les pide respuesta: en el papel tampoco están. Así se puede revisar un solo
 * elemento sin que la hoja exija los diez.
 */
export function criteriosDeLaHoja(
  formato: Pick<Formato, 'grupos'> & { criterios_nombrables?: boolean } | null | undefined,
  items: Pick<ItemInspeccion, 'notas'>[] | undefined,
): Criterio[] {
  const criterios = criteriosDe({ grupos: formato?.grupos ?? [] })
  if (!formato?.criterios_nombrables) return criterios
  const notas = (items ?? [])[0]?.notas ?? {}
  return criterios.filter(cr => String(notas['titulo.' + cr.id] ?? '').trim())
}

/** Si de este criterio se anota inventario en vez de calificarlo. */
export const esInventario = (cr: Criterio) => cr.respuesta === 'inventario'
/** Si el criterio se responde con una X en una de dos casillas. */
export const esDoble = (cr: Criterio) => cr.respuesta === 'doble'
/** Las dos casillas de ese criterio; la primera es la buena. */
export const opcionesDe = (cr: Criterio): [string, string] =>
  cr.opciones ?? ['CUMPLE', 'NO CUMPLE']

// ─── Una inspección diligenciada ─────────────────────────────────────────

export type EstadoInspeccion = 'borrador' | 'cerrada'

export interface Inspeccion {
  id: string
  company_id?: string
  formato_id: string
  /** El consecutivo que se muestra: FR20-2026-001. */
  consecutivo: string
  finca_id: string | null
  sitio_id: string | null
  /**
   * El lugar escrito a mano, que manda sobre finca y sitio en la hoja.
   * El catálogo sirve para traer los elementos; el lugar es lo que se lee.
   */
  lugar: string | null
  /**
   * Cuál de las firmas guardadas va al pie, la misma lista que usa la lista
   * de asistencia. Se escoge al cerrar: una rúbrica puesta sola, sin que
   * nadie la haya escogido, no es una firma.
   */
  firma_id: string | null
  /** Quién firma, según la rúbrica escogida. Lo arma el API al leerla. */
  firma_nombre?: string | null
  firma_cargo?: string | null
  fecha: string
  hora: string | null
  responsable_id: string | null
  responsable_nombre: string | null
  responsable_cargo: string | null
  /** Quién responde por el lugar, que no es quien inspecciona. */
  responsable_lugar: string | null
  periodicidad: string
  observaciones: string | null
  firma: string | null
  /**
   * La firma del responsable del lugar, dibujada ahí mismo en el celular.
   * Solo la pide la hoja de tijeras, que trae dos rayas para firmar.
   */
  firma_responsable_lugar?: string | null
  estado: EstadoInspeccion
  cerrada_at?: string | null
  created_at?: string
  /** Puestos por la consulta. */
  finca_nombre?: string | null
  sitio_nombre?: string | null
  formato?: Formato | null
  items?: ItemInspeccion[]
}

/** Un elemento inspeccionado dentro de una inspección: una fila del formato. */
export interface ItemInspeccion {
  id: string
  inspeccion_id?: string
  recurso_id: string | null
  orden: number
  /** criterio.id → C | NC | NA */
  respuestas: Record<string, Marca>
  /** Lo anotado de cada insumo, cuando el formato lo pide. */
  inventario?: Record<string, RenglonInventario>
  /** Lo que se escribió al lado de un criterio, en su casilla. */
  notas?: Record<string, string>
  /** El plan de acción de un criterio en no cumple. */
  plan?: Record<string, RenglonPlan>
  /**
   * Los bloques que se marcaron «No aplica» en este elemento.
   *
   * Sus criterios no se responden, no cuentan y no estorban para cerrar:
   * es la misma idea del espacio que sobra, pero de un bloque entero.
   */
  grupos_na?: string[]
  /** Qué se encontró. Obligatorio si hay algún NC. */
  hallazgo: string | null
  foto: string | null
  /** Puestos por la consulta, desde el inventario. */
  codigo?: string | null
  ubicacion?: string | null
  sitio_nombre?: string | null
  datos?: Record<string, any>
}

// ─── Lo que se calcula, no se guarda ─────────────────────────────────────
// Un dato calculado que además se almacena termina discrepando de su propia
// fórmula. Lo mismo que se decidió en la Matriz de Mejoras.

export interface Cuenta {
  c: number
  nc: number
  na: number
  /** Criterios que todavía no se han marcado. */
  faltan: number
  /** C sobre (C + NC). El NA no entra. Nulo si no hay nada que contar. */
  cumplimiento: number | null
}

/** Los criterios que sí hay que responder: fuera los de bloques no aplicables. */
export function criteriosVigentes(
  criterios: Criterio[], gruposNA: string[] | undefined,
): Criterio[] {
  if (!gruposNA?.length) return criterios
  const fuera = new Set(gruposNA)
  return criterios.filter(cr => !cr.grupo || !fuera.has(cr.grupo))
}

export function contar(
  respuestas: Record<string, Marca> | undefined, criterios: Criterio[],
  inventario?: Record<string, RenglonInventario>,
): Cuenta {
  let c = 0, nc = 0, na = 0, faltan = 0
  for (const cr of criterios) {
    if (esInventario(cr)) {
      // Un insumo cuenta por su estado: bueno cumple, malo no cumple. Sin
      // estado está sin responder, igual que un criterio en blanco.
      const r = inventario?.[cr.id]
      if (r?.estado === 'bueno') c++
      else if (r?.estado === 'malo') nc++
      else faltan++
      continue
    }
    const m = respuestas?.[cr.id]
    if (m === 'C') c++
    else if (m === 'NC') nc++
    // Un criterio de dos casillas no tiene «no aplica»: o cumple o no.
    else if (m === 'NA') { if (esDoble(cr)) faltan++; else na++ }
    else faltan++
  }
  const base = c + nc
  return { c, nc, na, faltan, cumplimiento: base ? Math.round((c / base) * 100) : null }
}

/** La cuenta de toda la inspección, sumando sus elementos. */
export function contarTodo(items: ItemInspeccion[], criterios: Criterio[]): Cuenta {
  const total = { c: 0, nc: 0, na: 0, faltan: 0 }
  // Si todavía no se ha anotado nada en ninguno, se cuentan todos: así
  // el contador dice desde el principio cuánto trae la hoja, en vez de 0/0.
  const conAlgo = usados(items, criterios)
  const aContar = conAlgo.length ? conAlgo : items
  for (const it of aContar) {
    const p = contar(it.respuestas,
      criteriosVigentes(criterios, it.grupos_na), it.inventario)
    total.c += p.c; total.nc += p.nc; total.na += p.na; total.faltan += p.faltan
  }
  const base = total.c + total.nc
  return { ...total, cumplimiento: base ? Math.round((total.c / base) * 100) : null }
}

/**
 * El cumplimiento solo es un resultado cuando la hoja está llena.
 *
 * Con un criterio en C y nueve sin marcar la cuenta daba 100%, y eso hace
 * creer que la inspección salió perfecta cuando apenas empezó. Mientras
 * falte algo por marcar no hay porcentaje: hay avance.
 */
export function cumplimientoFirme(cuenta: Cuenta): number | null {
  return cuenta.faltan > 0 ? null : cuenta.cumplimiento
}

/** Cuántos criterios se han respondido de cuántos. */
export function avance(cuenta: Cuenta): { hechos: number; total: number } {
  const hechos = cuenta.c + cuenta.nc + cuenta.na
  return { hechos, total: hechos + cuenta.faltan }
}

/** ¿Se puede cerrar? Falta algo por marcar, o un NC sin decir qué se encontró. */
/**
 * Si de este renglón no se anotó absolutamente nada.
 *
 * La hoja trae un número fijo de espacios —tres botiquines, trece
 * extintores— y no siempre hay tantos. Un renglón que nadie tocó es un
 * espacio que sobró, no un descuido: se da por no usado y se cierra. Uno a
 * medias sí es un descuido, y ese sigue sin dejar cerrar, que es para lo
 * que está la regla.
 */
export function sinUsar(it: ItemInspeccion, criterios: Criterio[]): boolean {
  const vigentes = criteriosVigentes(criterios, it.grupos_na)
  const p = contar(it.respuestas, vigentes, it.inventario)
  return p.faltan === vigentes.length
    && !String(it.hallazgo ?? '').trim()
    && !it.foto
}

/** Los renglones donde sí se inspeccionó algo. */
export function usados(items: ItemInspeccion[], criterios: Criterio[]): ItemInspeccion[] {
  return items.filter(it => !sinUsar(it, criterios))
}

/**
 * El texto del hallazgo que va a la matriz. Es el mismo en el recuadro de la
 * inspección, en la revisión y en el plan de acción impreso: lo que se ve
 * escrito es lo que llega.
 *
 * Sale del requisito y de lo que pasó: la nota del requisito, o si no la hay,
 * lo que se escribió en «Qué se encontró» del elemento.
 */
export function textoHallazgo(requisito: string | null | undefined, nota: string | null | undefined, hallazgo: string | null | undefined): string {
  const req = String(requisito ?? '').replace(/\.\s*$/, '').trim()
  const lo = String(nota ?? '').trim() || String(hallazgo ?? '').trim()
  return (req ? 'No cumple: ' + req + '.' : 'No cumple.') + (lo ? ' ' + lo : '')
}

export function loQueFalta(items: ItemInspeccion[], criterios: Criterio[]): string[] {
  const faltas: string[] = []
  if (!items.length) faltas.push('No hay ningún elemento en la inspección.')

  const conAlgo = usados(items, criterios)
  if (items.length && !conAlgo.length) {
    faltas.push('La inspección está en blanco: no se anotó nada en ningún elemento.')
  }

  for (const it of conAlgo) {
    const quien = it.codigo || `elemento ${it.orden + 1}`
    const p = contar(it.respuestas,
      criteriosVigentes(criterios, it.grupos_na), it.inventario)
    if (p.faltan) faltas.push(`${quien}: faltan ${p.faltan} criterio(s) por marcar.`)
    if (p.nc && !String(it.hallazgo ?? '').trim()) {
      faltas.push(`${quien}: tiene ${p.nc} criterio(s) en NC y no dice qué se encontró.`)
    }
  }
  return faltas
}

// ─── El formato AVC-FR20, tal como está en el Excel ──────────────────────
// Se siembra en la base la primera vez. De ahí en adelante es un dato que el
// superadministrador puede cambiar sin tocar código.

export const FR20: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR20',
  version: '1',
  nombre: 'Inspección de extintores de seguridad',
  tipo_recurso: 'extintor',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque de la siguiente forma: C,si cumple el criterio; '
    + 'NC, si no cumple el criterio y NA: cuando no aplique',
  campos_elemento: ['agente', 'capacidad', 'fecha_recarga', 'empresa_recarga'],
  orientacion: 'elementos-en-filas',
  filas_elemento: 13,
  cortes_f: {
    total: 320.5,
    ident: [0, 22.8, 63.1, 86.9, 103.6, 127.3, 153.1, 178.9],
    // Esta hoja no numera los renglones: empieza por la identificación.
    sinNumero: true,
    criterios: [178.9, 187.2, 195.5, 203.9, 212.2, 220.5, 228.9, 237.2, 245.5,
      253.8, 262.2, 270.5, 278.8, 287.2, 295.5, 303.8, 312.2, 320.5],
    girar: true,
    encabezado: {
        rotulos: ['Versión', 'Código', 'Área', 'Fecha elaboración', 'Fecha de Revisión'],
        rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 22.8,
      doc: [63.1, 103.6, 153.1, 228.9, 320.5],
      campos: ['fecha', 'lugar', 'hora'],
      datos: [[0, 63.1, 103.6], [103.6, 127.3, 172.4], [172.4, 203.9, 253.8]],
      periodicidad: [253.8, 270.5, 287.2, 295.5, 312.2, 320.5],
    },
    filas: {
      titulo: 61.05, rotuloDoc: 37.95, valorDoc: 28.95, respiro: 10.8,
      datos1: 43.95, datos2: 43.95,
      indicaciones: 20.55, bandas: 20.55, criterios: 119.55,
      elemento: 46.2, respiro2: 4.2,
      observaciones: 210, blanco: 55.8, antesFirma: 0, firma: 30,
    },
  },
  // Revisión 3: cada formato dice cuántos renglones trae su hoja.
  revision: 10,
  // Agrupadas como las agrupa la hoja: «INFORMACIÓN ETIQUETA» es una banda
  // sobre tres columnas, no tres columnas sueltas.
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'codigo', etiqueta: 'Identificación del extintor', ancho: 22.8 },
        { clave: 'ubicacion', etiqueta: 'Ubicación del extintor', ancho: 40.3 },
        { clave: 'agente', etiqueta: 'Tipo de agente extintor', ancho: 23.8 },
        { clave: 'capacidad', etiqueta: 'Capacidad (libras)', ancho: 16.7 },
      ],
    },
    {
      titulo: 'INFORMACIÓN ETIQUETA',
      columnas: [
        { clave: 'fecha_recarga', etiqueta: 'Fecha de recarga', ancho: 23.8 },
        { clave: 'vence_at', etiqueta: 'Fecha de vencimiento de recarga', ancho: 25.6 },
        { clave: 'empresa_recarga', etiqueta: 'Empresa que realiza recarga', ancho: 25.6 },
      ],
    },
  ],
  // La lámina de las partes del extintor que la hoja lleva al final: es la
  // referencia de quien inspecciona, para saber cuál pieza es cuál.
  pie_imagen: '/formatos/fr20-partes-del-extintor.jpg',
  pie_titulo: 'Conoce las partes del extintor',
  // Las del Excel que él entregó.
  fecha_responsable: '2025-12-09',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'fisicas',
      titulo: 'Condiciones físicas del extintor',
      criterios: [
        { id: 'cilindro', titulo: 'Cilindro',
          ayuda: 'Sin golpes, sin óxido, sin abolladuras. Un cilindro picado '
               + 'puede reventar al presionarse.' },
        { id: 'palanca_activadora', titulo: 'Palanca activadora',
          ayuda: 'Que esté completa y se mueva. Es la que dispara el agente.' },
        { id: 'palanca_fija', titulo: 'Palanca fija (asa o mango)',
          ayuda: 'Por donde se agarra. Si está suelta o rota, no se puede cargar.' },
        { id: 'pasador', titulo: 'Pasador de seguridad',
          ayuda: 'El que se hala para poder disparar. Si falta, el extintor '
               + 'pudo haberse usado ya.' },
        { id: 'precinto', titulo: 'Precinto de seguridad',
          ayuda: 'El sello plástico. Roto significa que alguien lo accionó y '
               + 'hay que mandarlo a recargar.' },
        { id: 'manometro', titulo: 'Manómetro',
          ayuda: 'El reloj de la presión. Que exista, que no esté roto y que '
               + 'se pueda leer.' },
        { id: 'boquilla', titulo: 'Boquilla',
          ayuda: 'Libre, sin tapones ni insectos adentro.' },
        { id: 'manguera', titulo: 'Manguera',
          ayuda: 'Sin grietas ni dobleces. Los de 10 libras y menos no la '
               + 'llevan: ahí va NA.' },
        { id: 'anillo', titulo: 'Anillo de seguridad' },
        { id: 'presion', titulo: 'Presión',
          ayuda: 'La aguja del manómetro en la zona verde. En rojo o en blanco '
               + 'el extintor no sirve y hay que reemplazarlo ya.' },
        { id: 'etiqueta_fisica', titulo: 'Etiqueta',
          ayuda: 'Legible y pegada. Es la que dice qué agente tiene y hasta '
               + 'cuándo vale la recarga.' },
      ],
    },
    {
      id: 'instalacion',
      titulo: 'Condiciones de instalación',
      criterios: [
        { id: 'via_acceso', titulo: 'Vía de acceso libre',
          ayuda: 'Que no haya nada adelante. Un extintor detrás de estibas es '
               + 'un extintor que no existe.' },
        { id: 'senalizacion', titulo: 'Señalización (visible y en buen estado)',
          ayuda: 'La señal que dice que ahí hay un extintor, visible desde lejos.' },
        { id: 'demarcacion', titulo: 'Demarcación (visible y en buen estado)',
          ayuda: 'El área pintada en el piso o la pared, para que nadie le '
               + 'arrime nada.' },
        { id: 'soporte', titulo: 'Soporte (adecuado y firme)',
          ayuda: 'El gancho o la base. Firme, y a la altura en que alguien lo '
               + 'pueda descolgar.' },
        { id: 'visibilidad', titulo: 'Visibilidad y limpieza' },
        { id: 'intemperie', titulo: 'Protección a intemperie',
          ayuda: 'Si está afuera, que tenga cubierta. El sol y la lluvia dañan '
               + 'la etiqueta y oxidan el cilindro. Adentro va NA.' },
      ],
    },
  ],
}

/**
 * La hoja que comparten el de camillas y el de kit de derrames: mismas
 * columnas, mismos anchos, criterios derechos y una columna de
 * observaciones a la derecha. Leída del Excel, no medida a ojo.
 */
const CORTES_CAMILLA_KIT: Omit<CortesHojaDeFilas, 'criterios'> = {
  total: 205.5,
  ident: [0, 5.4, 30.9],
  observaciones: 205.5,
  girar: false,
  encabezado: {
    rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
    rotuloResponsable: 'RESPONSABLE INSPECCIÓN',
    logo: 30.9,
    doc: [52.6, 80.9, 100.2, 144.3, 205.5],
    // En esta hoja la hora va antes del lugar, al revés que en la de extintores.
    campos: ['fecha', 'hora', 'lugar'],
    datos: [[0, 30.9, 63.5], [63.5, 74.4, 100.2], [100.2, 111.6, 137.8]],
    periodicidad: [137.8, 150.7, 162.9, 175.9, 188.2, 205.5],
  },
  filas: {
    titulo: 40.05, rotuloDoc: 22.95, valorDoc: 22.95, respiro: 4.5,
    datos1: 31.5, datos2: 31.5,
    indicaciones: 17.55, bandas: 18, criterios: 70.2,
    elemento: 42, respiro2: 7.2,
    observaciones: 121.8, blanco: 15, antesFirma: 0, firma: 58.2,
  },
}

/** Los diez criterios del kit de derrames, con el ancho que tienen. */
const CRITERIOS_KIT = [30.9, 41.8, 52.6, 63.5, 74.4, 87.3, 100.2, 111.6,
  123.8, 137.8, 150.7]


// ─── El formato AVC-FR31, inspecciones no planeadas ──────────────────────

/**
 * Este no es una tabla de criterios sino un formulario: la inspección que
 * no estaba programada y se hace por una queja, un evento o al azar. Se
 * escribe qué se encontró, qué se hizo en el momento y qué queda por hacer.
 * En el Excel no cabe en una hoja, así que el hallazgo va en la primera y
 * el plan con la firma en la segunda, que es donde el propio Excel corta.
 */
export const FR31: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR31',
  version: '1',
  nombre: 'Inspecciones no planeadas SG-SST',
  tipo_recurso: null,
  periodicidad: 'cuando_se_necesite',
  indicaciones: 'Marque con una X el tipo de inspección y la acción tomada '
    + 'en campo, describa lo encontrado y deje el plan de acción con su '
    + 'número de registro en la matriz de mejoras.',
  campos_elemento: [],
  columnas_elemento: [],
  grupos: [],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-23',
  fecha_revision: null,
  orientacion: 'formulario',
  filas_elemento: 1,
  revision: 8,
  cortes_h: {
    total: 125.0,
    escala: 79,
    filas: { titulo: 48, rotuloDoc: 24, valorDoc: 24, respiro: 6.45 },
    encabezado: {
      rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
      logo: 23.3,
      doc: [36.9, 57.2, 70.8, 97.9, 125.0],
      campos: ['fecha', 'hora', 'lugar'],
      datos: [[0, 23.3, 64.0], [64.0, 84.3, 125.0], [0, 23.3, 64.0]],
      periodicidad: [0, 0, 0, 0, 0, 0],
    },
    secciones: [
      {
        id: 'tipo', titulo: '1. TIPO DE INSPECCIÓN', anchoRotulo: 23.3,
        altos: [25.95], respiro: 6, hoja: 0, rotuloIzquierda: true,
        filas: [{ clase: 'casillas', clave: 'tipo', fondo: 'amarillo', opciones: [
          { texto: 'NO PLANEADA', x0: 23.3, x1: 36.9, x2: 43.7 },
          { texto: 'REACTIVA', x0: 43.7, x1: 57.2, x2: 64.0 },
          { texto: 'POR QUEJA', x0: 64.0, x1: 77.6, x2: 84.3 },
          { texto: 'POR EVENTO', x0: 84.3, x1: 97.9, x2: 104.7 },
          { texto: 'ALEATORIA', x0: 104.7, x1: 118.2, x2: 125.0 },
        ] }],
      },
      {
        id: 'basica', titulo: '2. INFORMACIÓN BÁSICA', girado: true,
        anchoRotulo: 3.0, altos: [25.95, 25.95, 35.55, 46.2], respiro: 5.5, hoja: 0,
        filas: [
          { clase: 'campos', campos: [
            { clave: 'fecha', etiqueta: 'FECHA', x0: 3.0, x1: 23.3, x2: 64.0 },
            { clave: 'hora', etiqueta: 'HORA', x0: 64.0, x1: 84.3, x2: 125.0 },
          ] },
          { clase: 'campos', campos: [
            { clave: 'area', etiqueta: 'ÁREA/PROCESO', x0: 3.0, x1: 23.3, x2: 64.0 },
            { clave: 'lugar', etiqueta: 'LUGAR EXACTO', x0: 64.0, x1: 84.3, x2: 125.0 },
          ] },
          { clase: 'campos', campos: [
            { clave: 'motivo', etiqueta: 'MOTIVO DE LA INSPECCIÓN',
              x0: 3.0, x1: 23.3, x2: 125.0 },
          ] },
          { clase: 'campos', campos: [
            { clave: 'inspectores', etiqueta: 'INSPECTORES Y CARGO',
              x0: 3.0, x1: 23.3, x2: 125.0 },
          ] },
        ],
      },
      {
        id: 'hallazgos', titulo: '3. DESCRIPCIÓN HALLAZGOS', girado: true,
        anchoRotulo: 3.0, altos: [15.45], respiro: 6, hoja: 0,
        filas: [
          { clase: 'franja', texto: 'DESCRIPCIÓN', x0: 3.0, x1: 125.0 },
          { clase: 'tabla', clave: 'hallazgo', numerada: true,
            columnas: [
              { clave: 'detalle', etiqueta: 'DETALLES DEL HALLAZGO O LOS HALLAZGOS',
                x0: 9.8, x1: 125.0 },
            ],
            renglones: 7, altoRenglon: 60, altoCabecera: 19.8 },
        ],
      },
      {
        id: 'accion', titulo: '4. ACCIÓN INMEDIATA EN CAMPO', anchoRotulo: 23.3,
        altos: [26.55], respiro: 6, hoja: 1, rotuloIzquierda: true,
        filas: [{ clase: 'casillas', clave: 'accion', fondo: 'verde', opciones: [
          { texto: 'CORRECCIÓN INMEDIATA', x0: 23.3, x1: 36.9, x2: 43.7 },
          { texto: 'RETROALIMENTACIÓN AL TRABAJADOR', x0: 43.7, x1: 57.2, x2: 64.0 },
          { texto: 'ASEGURAMIENTO DEL ÁREA', x0: 64.0, x1: 77.6, x2: 84.3 },
          { texto: 'SUSPENSIÓN DE LA ACTIVIDAD', x0: 84.3, x1: 97.9, x2: 104.7 },
          { texto: 'NO REQUERIDA', x0: 104.7, x1: 118.2, x2: 125.0 },
        ] }],
      },
      {
        id: 'plan', titulo: '5. PLAN DE ACCIÓN', girado: true,
        anchoRotulo: 3.0, altos: [14.55], respiro: 6, hoja: 1,
        filas: [
          { clase: 'franja', texto: 'PLAN DE ACCIÓN', x0: 3.0, x1: 125.0 },
          { clase: 'tabla', clave: 'plan', numerada: true,
            columnas: [
              { clave: 'actividad', etiqueta: 'ACTIVIDAD', x0: 9.8, x1: 77.6 },
              { clave: 'responsable', etiqueta: 'RESPONSABLE', x0: 77.6, x1: 104.7 },
              { clave: 'registro', etiqueta: 'N° REGISTRO EN MATRIZ DE MEJORAS',
                x0: 104.7, x1: 125.0 },
            ],
            renglones: 7, altoRenglon: 59.55, altoCabecera: 25.2 },
        ],
      },
      {
        id: 'firma', titulo: '6. FIRMA', girado: true,
        anchoRotulo: 3.0, altos: [], respiro: 0, hoja: 1,
        filas: [
          { clase: 'tabla', clave: 'firma',
            columnas: [
              { clave: 'nombre', etiqueta: 'NOMBRE DEL INSPECTOR/ AUDITOR',
                x0: 3.0, x1: 57.2 },
              { clave: 'cargo', etiqueta: 'CARGO', x0: 57.2, x1: 91.1 },
              { clave: 'firma', etiqueta: 'FIRMA', x0: 91.1, x1: 125.0 },
            ],
            renglones: 2, altoRenglon: 29.2, altoCabecera: 28.2 },
        ],
      },
    ],
  },
  activo: true,
}

// ─── El formato AVC-FR34, de camillas ────────────────────────────────────
// Tiene la misma forma que el FR20: una camilla por renglón y los criterios
// en columnas. Lo que cambia es que la identificación es una sola columna
// —dónde está la camilla— y que los criterios no van girados, porque en el
// Excel caben de frente.

export const FR34: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR34',
  version: '1',
  nombre: 'Formato de inspección a camillas de emergencia',
  tipo_recurso: 'camilla',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque C, si Cumple con el criterio evaluado; NC si No '
    + 'cumple con el criterio evaluado y NA si No aplica para la condición o '
    + 'equipo inspeccionado',
  campos_elemento: [],
  orientacion: 'elementos-en-filas',
  filas_elemento: 10,
  // Revisión 3: los cortes y los altos salen del Excel, los criterios van
  // derechos y vuelve la columna de observaciones que se había perdido.
  revision: 10,
  cortes_f: { ...CORTES_CAMILLA_KIT, criterios: CRITERIOS_KIT },
  // Una sola columna de identificación: la hoja pregunta dónde está la
  // camilla y nada más. Los anchos son los del Excel, en caracteres.
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Ubicación en la camilla', ancho: 25.4 },
      ],
    },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-10',
  fecha_revision: null,
  activo: true,
  // Los diez criterios de la hoja, en su orden. El Excel no los agrupa: van
  // todos bajo «CRITERIOS A EVALUAR».
  grupos: [
    {
      id: 'criterios',
      titulo: 'Criterios a evaluar',
      criterios: [
        { id: 'visibilidad', titulo: 'Visibilidad de la camilla',
          ayuda: 'Que se vea desde lejos y nadie tenga que buscarla.' },
        { id: 'acceso', titulo: 'Acceso libre y sin obstrucciones',
          ayuda: 'Que se pueda llegar a ella sin mover nada.' },
        { id: 'sin_estorbos', titulo: 'Ausencia de elementos que impidan su uso' },
        { id: 'senalizacion', titulo: 'Señalización adecuada y visible' },
        { id: 'soporte', titulo: 'Estado del soporte o base de la camilla' },
        { id: 'correas', titulo: 'Estado de las correas de seguridad',
          ayuda: 'Que estén completas, sin roturas y que cierren.' },
        { id: 'cervical', titulo: 'Estado del inmovilizador cervical' },
        { id: 'inmov_superiores', titulo: 'Estado de los inmovilizadores para extremidades superiores' },
        { id: 'inmov_inferiores', titulo: 'Estado de los inmovilizadores para extremidades inferiores' },
        { id: 'general', titulo: 'Estado general de la camilla' },
      ],
    },
  ],
}

// ─── El formato AVC-FR42, de botiquines ──────────────────────────────────
// Este va al revés que los otros: los criterios bajan por la izquierda y
// cada botiquín ocupa su propia columna, tres por hoja. Es la misma
// inspección —elementos con criterios marcados— dibujada de otra forma, así
// que el modelo de datos es el mismo y solo cambia la hoja.

export const FR42: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  cortes_t: {
    encabezado: {
      rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
      rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 30.7,
      doc: [55.2, 90.3, 107.9, 145.0, 180.1],
      campos: ['fecha', 'hora', 'lugar'],
      datos: [[0, 14.9, 46.4], [46.4, 64.0, 90.3], [90.3, 107.9, 134.2]],
      periodicidad: [134.2, 145.0, 153.8, 162.5, 171.3, 180.1],
    },
  },
  codigo: 'AVC-FR42',
  version: '1',
  nombre: 'Inspección a botiquines de emergencia',
  tipo_recurso: 'botiquin',
  periodicidad: 'bimensual',   // es la que viene marcada con X en el Excel
  indicaciones: 'En este formato encuentra el espacio para inspeccionar tres '
    + 'botiquines, la información debe ser diligenciada completamente, cada '
    + 'espacio de botiquín se diferencia por el color. Marque con una X el '
    + 'criterio según corresponda y escriba las recomendaciones a las que '
    + 'haya lugar.',
  campos_elemento: [],
  orientacion: 'elementos-en-columnas',
  filas_elemento: 3,
  // Revisión 3: el bloque del contenido se responde como inventario.
  revision: 11,
  // Lo único que la hoja pregunta de cada botiquín es dónde está.
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Lugar de ubicación', ancho: 31.6 },
      ],
    },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-09',
  fecha_revision: null,
  activo: true,
  // Los dos bloques de la hoja: cómo está puesto el botiquín, y qué tiene
  // adentro. El contenido es la dotación que exige la resolución: cada
  // elemento se marca como un criterio más, que es como lo hace el Excel.
  grupos: [
    {
      id: 'ubicacion',
      titulo: 'Aspectos generales de ubicación',
      criterios: [
        { id: 'senalizacion', titulo: '¿Cuenta con señalización visible?' },
        { id: 'sin_obstaculos', titulo: '¿Se encuentra libre de obstáculos que dificulten su acceso?' },
        { id: 'limpio', titulo: '¿Se encuentra limpio y sin polvo?' },
        { id: 'buen_estado', titulo: '¿El botiquín se encuentra en buen estado (costuras, correas)?' },
        { id: 'conocido', titulo: '¿Conocen los trabajadores su ubicación?' },
        { id: 'altura', titulo: '¿El botiquín está ubicado a una altura accesible (entre 90 y 150 cm)?' },
        { id: 'organizado', titulo: '¿Los elementos están organizados y embalados adecuadamente (sin humedad, empacados, sin roturas)?' },
        { id: 'cerrado', titulo: '¿El botiquín está correctamente cerrado o asegurado?' },
      ],
    },
    {
      id: 'contenido',
      titulo: 'Contenido del botiquín',
      // De cada insumo no se dice si «cumple»: se dice cuántos hay, cuándo
      // se vencen y si están buenos o malos. Así es la hoja y así sirve,
      // porque lo que hace falta reponer sale de la cantidad y la fecha.
      respuesta: 'inventario',
      criterios: [
        { id: 'gasas', titulo: 'Gasas limpias (paquete x 20)' },
        { id: 'esparadrapo', titulo: 'Esparadrapo de tela Rollo de 4" (1 unidad)' },
        { id: 'bajalenguas', titulo: 'Bajalenguas (paquete por 20)' },
        { id: 'guantes', titulo: 'Guantes de látex para examen (10 pares)' },
        { id: 'venda_elastica_2', titulo: 'Venda elástica 2 x 5 yardas (1 unidad)' },
        { id: 'venda_elastica_3', titulo: 'Venda elástica 3 x 5 yardas (1 unidad)' },
        { id: 'venda_elastica_5', titulo: 'Venda elástica 5 x 5 yardas (1 unidad)' },
        { id: 'venda_algodon_3', titulo: 'Venda de algodón 3 x 5 yardas (1 unidad)' },
        { id: 'venda_algodon_5', titulo: 'Venda de algodón 5 x 5 yardas (1 unidad)' },
        { id: 'yodopovidona', titulo: 'Yodopovidona (jabón quirúrgico) (1 unidad)' },
        { id: 'solucion_salina', titulo: 'Solución salina 250 cc o 500 cc (2 unidades)' },
        { id: 'termometro', titulo: 'Termómetro digital (1 unidad)' },
        { id: 'alcohol', titulo: 'Alcohol antiséptico (1 unidad)' },
        { id: 'curas', titulo: 'Curas (30 unidades)' },
        { id: 'tapabocas', titulo: 'Tapabocas quirúrgico (10 unidades)' },
      ],
    },
  ],
}

/**
 * Lo que debe tener un botiquín, según la hoja de inspección.
 *
 * Sale del propio formato y no de una lista aparte: el día que la hoja cambie
 * un insumo, el inventario del botiquín cambia con ella y no quedan dos
 * listas distintas diciendo cosas distintas.
 */
export function insumosDeBotiquin(): { id: string; titulo: string }[] {
  const contenido = (FR42.grupos ?? []).find(g => g.id === 'contenido')
  return (contenido?.criterios ?? []).map(c => ({ id: c.id, titulo: c.titulo }))
}

/**
 * Las cuatro opciones de periodicidad que el formato en papel trae impresas,
 * para marcar una con X. Son las mismas del AVC-FR20 y en su mismo orden.
 *
 * No es la lista completa de periodicidades de la plataforma: la anual y el
 * «sin programar» existen en el inventario pero no están impresas en la hoja,
 * y una X en una casilla que la hoja no tiene no se puede dibujar.
 */
export const PERIODICIDADES_FORMATO: { id: string; nombre: string }[] = [
  { id: 'mensual', nombre: 'Mensual' },
  { id: 'bimensual', nombre: 'Bimensual' },
  { id: 'trimestral', nombre: 'Trimestral' },
  { id: 'semestral', nombre: 'Semestral' },
]

/** El consecutivo que sigue: FR20-2026-001. */
export function consecutivoSiguiente(codigo: string, usados: string[]): string {
  const sufijo = codigo.replace(/^AVC-/, '')
  const año = new Date().getFullYear()
  const marca = `${sufijo}-${año}-`
  let tope = 0
  for (const u of usados) {
    if (!String(u).startsWith(marca)) continue
    const n = parseInt(String(u).slice(marca.length), 10)
    if (!isNaN(n)) tope = Math.max(tope, n)
  }
  return marca + String(tope + 1).padStart(3, '0')
}

// ─── El formato AVC-FR116, inspección a kit de derrames ──────────────────
// La misma hoja de renglones del FR20: cada kit ocupa una fila y los diez
// elementos del kit son las columnas. Diez renglones, como el Excel.

export const FR116: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR116',
  version: '1',
  nombre: 'Formato de inspección a kit de derrames',
  tipo_recurso: 'kit_derrame',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque C, si Cumple con el criterio evaluado; NC si No '
    + 'cumple con el criterio evaluado y NA si No aplica para la condición '
    + 'o equipo inspeccionado',
  campos_elemento: [],
  orientacion: 'elementos-en-filas',
  filas_elemento: 10,
  revision: 9,
  cortes_f: {
    ...CORTES_CAMILLA_KIT,
    criterios: CRITERIOS_KIT,
    filas: { ...CORTES_CAMILLA_KIT.filas, indicaciones: 24.75 },
  },
  // La hoja pregunta dónde está el kit y nada más. El ancho es el del Excel
  // —las columnas B y C juntas—, en caracteres.
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Ubicación del kit', ancho: 25.4 },
      ],
    },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2026-08-19',
  fecha_revision: null,
  activo: true,
  // Lo que debe tener el kit, en el orden del Excel. Aquí cada criterio es
  // un elemento de la dotación: o está y sirve, o no.
  grupos: [
    {
      id: 'criterios',
      titulo: 'Criterios a evaluar',
      criterios: [
        { id: 'panos-tela', titulo: 'Paños en tela' },
        { id: 'barrera-absorbente', titulo: 'Barrera absorbente' },
        { id: 'material-granulado', titulo: 'Material absorbente granulado' },
        { id: 'recogedor', titulo: 'Recogedor de mano' },
        { id: 'masilla-desengrasante', titulo: 'Masilla Epóxica / Desengrasante' },
        { id: 'bolsa-roja', titulo: 'Bolsa Roja' },
        { id: 'maleta', titulo: 'Maleta' },
        { id: 'gafa', titulo: 'Gafa de seguridad' },
        { id: 'respirador', titulo: 'Respirador' },
        { id: 'guantes', titulo: 'Guantes' },
      ],
    },
  ],
}

/** Los cortes del AVC-FR21, que reparte el ancho a su manera. */
const CORTES_FR21: CortesHojaDePie = {
  total: 170.2,
  escala: 67,
  numero: 4.8,
  aspecto: 73.3,
  c: 79.8, nc: 86.2, na: 92.6,
  planActividad: 133.0, planResponsable: 153.2,
  doc: [24.0, 56.9, 86.2, 115.2, 140.0, 170.2],
  datos: [24.0, 79.8, 101.0, 129.4],
}

// ─── El formato AVC-FR21, inspección a reservorios ───────────────────────
// Esta hoja es vertical y lleva un solo reservorio: los criterios bajan por
// la izquierda con su casilla de C, NC y N/A y su observación al lado, cada
// grupo con su total, y al final el plan de acción.

export const FR21: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR21',
  version: '1',
  nombre: 'Inspección a reservorios',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Para evaluar un numeral en una inspección, primero determine si es '
    + 'Aplicable (X) o No Aplicable (X). 1. Si Aplica, evalúe si Cumple (C), '
    + 'No Cumple (NC) o No Aplica (NA) para ese numeral, marcando solo una '
    + 'opción; 2. Si No Aplica (en la columna inicial), marque la casilla y '
    + 'pase al siguiente numeral, indicando que el aspecto no es relevante '
    + 'para esa revisión específica.',
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  cortes_v: { ...CORTES_FR21 },
  // Un reservorio por hoja: la hoja entera es de uno solo.
  filas_elemento: 1,
  revision: 8,
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Lugar', ancho: 68.5 },
      ],
    },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-03-09',
  fecha_revision: null,
  activo: true,
  // Los cinco bloques del Excel, con sus criterios en el mismo orden.
  grupos: [
    {
      id: 'locativas',
      titulo: 'A. Condiciones locativas',
      criterios: [
        { id: 'locativas-1', titulo: 'El área del reservorio se encuentra libre de obstáculos que puedan generar riesgo de caída' },
        { id: 'locativas-2', titulo: 'Los bordes del reservorio se encuentran estables y sin erosión' },
        { id: 'locativas-3', titulo: 'Los accesos al reservorio son seguros y transitables' },
        { id: 'locativas-4', titulo: 'Existen superficies antideslizantes o condiciones seguras en zonas de tránsito' },
        { id: 'locativas-5', titulo: 'El área se mantiene en condiciones adecuadas de orden y aseo' },
      ],
    },
    {
      id: 'rescate',
      titulo: 'B. Equipos de rescate acuático',
      criterios: [
        { id: 'rescate-1', titulo: 'Existe aro salvavidas disponible' },
        { id: 'rescate-2', titulo: 'El aro salvavidas cuenta con cuerda flotante' },
        { id: 'rescate-3', titulo: 'El aro salvavidas se encuentra en buen estado' },
        { id: 'rescate-4', titulo: 'Existe pértiga o gancho de rescate' },
        { id: 'rescate-5', titulo: 'La pértiga se encuentra accesible y en buen estado' },
        { id: 'rescate-6', titulo: 'Existe chaleco salvavidas disponible' },
        { id: 'rescate-7', titulo: 'Los equipos de rescate se encuentran accesibles y señalizados' },
      ],
    },
    {
      id: 'senalizacion',
      titulo: 'C. Señalización y control de acceso',
      criterios: [
        { id: 'senalizacion-1', titulo: 'Existe señalización de peligro – riesgo de caída al agua' },
        { id: 'senalizacion-2', titulo: 'Existe señalización de prohibido nadar' },
        { id: 'senalizacion-3', titulo: 'La señalización es visible y legible' },
        { id: 'senalizacion-4', titulo: 'El reservorio cuenta con control de acceso o delimitación' },
        { id: 'senalizacion-5', titulo: 'La señalización se encuentra en buen estado' },
      ],
    },
    {
      id: 'emergencias',
      titulo: 'D. Recursos para atención de emergencias',
      criterios: [
        { id: 'emergencias-1', titulo: 'Existe acceso para atención de emergencias (botiquín, camillas)' },
        { id: 'emergencias-2', titulo: 'El área permite evacuación segura en caso de emergencia' },
        { id: 'emergencias-3', titulo: 'Existe disponibilidad de comunicación para reporte de emergencias' },
        { id: 'emergencias-4', titulo: 'El personal conoce el procedimiento de atención de emergencias' },
      ],
    },
    {
      id: 'ambientales',
      titulo: 'E. Condiciones ambientales del reservorio',
      criterios: [
        { id: 'ambientales-1', titulo: 'El reservorio se encuentra libre de residuos sólidos' },
        { id: 'ambientales-2', titulo: 'No se evidencian condiciones de contaminación del agua' },
        { id: 'ambientales-3', titulo: 'No existe proliferación excesiva de algas o vegetación' },
        { id: 'ambientales-4', titulo: 'Las condiciones del reservorio no generan riesgos adicionales' },
      ],
    },
  ],
}

// ─── Lo que comparten los cuatro «integrales de seguridad» ───────────────
// Son la misma hoja con distintos bloques: almacén, casetas, invernaderos y
// oficinas. Lo que cambia es qué se mira; cómo se mira es idéntico.

/** Lo que dice la hoja arriba, antes de empezar a marcar. */
/** El texto va tal cual está en el Excel, sin recortar ni reescribir. */
const INDICACIONES_INTEGRAL =
  'Para evaluar un numeral en una inspección, primero determine si es '
  + 'Aplicable (X) o No Aplicable (X). 1. Si Aplica, evalúe si Cumple (C), '
  + 'No Cumple (NC) o No Aplica (NA) para ese numeral, marcando solo una '
  + 'opción; 2. Si No Aplica (en la columna inicial), marque la casilla y '
  + 'pase al siguiente numeral, indicando que el aspecto no es relevante '
  + 'para esa revisión específica.'

/** Dónde termina cada columna de estas hojas, en caracteres de Excel. */
const CORTES_INTEGRAL: CortesHojaDePie = {
  total: 148.3,
  escala: 77,
  numero: 4.8,
  aspecto: 54.1,
  c: 59.7, nc: 65.2, na: 70.8,
  planActividad: 111.1, planResponsable: 131.3,
  doc: [24.0, 54.1, 79.1, 93.3, 118.1, 148.3],
  datos: [24.0, 54.1, 79.1, 107.5],
  // Las dos casillas del título de bloque: «Aplica» y «No aplica».
  aplicaDesde: 114.6, aplicaCasilla: 126.9,
  noAplicaDesde: 131.3, noAplicaCasilla: 143.7,
}


// ─── El formato AVC-FR25, inspección a elementos de protección personal ──

/**
 * Este va por trabajador, no por equipo: catorce renglones con su cédula,
 * su nombre y su labor. Las diez columnas de EPP están en blanco en el
 * Excel a propósito —se escriben los elementos que se revisaron ese día— y
 * cada una se marca con B de bueno o M de malo.
 */
export const FR25: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR25',
  version: '1',
  nombre: 'Inspección a elementos de protección personal',
  tipo_recurso: null,
  periodicidad: 'mensual',
  indicaciones: 'Marque con una X el criterio correspondiente. Utilice B '
    + '(Bueno) cuando el EPP se encuentre en óptimas condiciones y apto para '
    + 'su uso. Utilice M (Malo) cuando el EPP presente deterioro, '
    + 'vencimiento, daños visibles o no sea seguro para su utilización. En '
    + 'caso de marcar M, registre la observación y gestione la reposición '
    + 'inmediata.',
  campos_elemento: [],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-10-14',
  fecha_revision: null,
  orientacion: 'elementos-en-filas',
  filas_elemento: 14,
  revision: 8,
  criterios_nombrables: true,
  cortes_f: {
    total: 279.3,
    ident: [0, 3.7, 30.3, 69.6, 92.3],
    criterios: [92.3, 107.9, 123.5, 139.1, 154.7, 170.2, 185.8, 201.4, 216.9, 232.6, 248.2],
    observaciones: 279.3,
    girar: false,    indicacionesEnFila: true,
    encabezado: {
        rotulos: ['Versión', 'Código', 'Área', 'Fecha de Elaboración', 'Fecha de Revisión'],
        rotuloResponsable: 'RESPONSABLE INSPECCIÓN',
      logo: 30.4,
      doc: [69.9, 108.2, 154.9, 209.3, 279.3],
      campos: ['fecha', 'hora', 'lugar'],
      datos: [[0, 30.5, 92.8], [92.8, 108.5, 147.7], [147.7, 171.1, 210.3]],
      periodicidad: [209.3, 232.7, 248.2, 256.0, 271.5, 279.3],
    },
    filas: {
      titulo: 61, rotuloDoc: 34, valorDoc: 34, respiro: 12.5,
      datos1: 30.5, datos2: 33.5,
      // Las indicaciones van en dos filas unidas, y la banda de arriba es
      // alta porque ahí se escribe de qué es cada columna.
      // La banda del grupo, el espacio para escribir de qué es cada
      // columna, y debajo las dos casillas de bueno y malo.
      indicaciones: 40, bandas: 23, criterios: 90.5, casillas: 17,
      elemento: 54, respiro2: 5.5,
      observaciones: 58, blanco: 66, antesFirma: 0, firma: 30,
    },
  },
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'cedula', etiqueta: 'Cédula', ancho: 26.8 },
        { clave: 'nombre', etiqueta: 'Apellidos y nombres', ancho: 39.5 },
        { clave: 'labor', etiqueta: 'Labor', ancho: 22.8 },
      ],
    },
  ],
  grupos: [
    {
      id: 'epp',
      titulo: 'DESCRIPCIÓN DEL ELEMENTO DE PROTECCIÓN PERSONAL',
      respuesta: 'doble',
      opciones: ['B', 'M'],
      criterios: [
              {
                      "id": "epp-1",
                      "titulo": ""
              },
              {
                      "id": "epp-2",
                      "titulo": ""
              },
              {
                      "id": "epp-3",
                      "titulo": ""
              },
              {
                      "id": "epp-4",
                      "titulo": ""
              },
              {
                      "id": "epp-5",
                      "titulo": ""
              },
              {
                      "id": "epp-6",
                      "titulo": ""
              },
              {
                      "id": "epp-7",
                      "titulo": ""
              },
              {
                      "id": "epp-8",
                      "titulo": ""
              },
              {
                      "id": "epp-9",
                      "titulo": ""
              },
              {
                      "id": "epp-10",
                      "titulo": ""
              }
      ],
    },
  ],
  activo: true,
}

// ─── El formato AVC-FR26: inspección integral de seguridad en almacén ───
// Hoja de pie, un solo lugar por hoja, 8 bloques y plan de acción.

export const FR26: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR26',
  version: '1',
  nombre: 'Inspección integral de almacén',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'mensual',
  indicaciones: INDICACIONES_INTEGRAL,
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  filas_elemento: 1,
  revision: 8,
  aplica_por_grupo: true,
  cortes_v: CORTES_INTEGRAL,
  columnas_elemento: [
    { titulo: null, columnas: [{ clave: 'ubicacion', etiqueta: 'Lugar', ancho: 49.3 }] },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2026-02-19',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'infraestructura-y-acceso',
      titulo: 'A. INFRAESTRUCTURA Y ACCESO',
      criterios: [
        { id: 'infraestructura-y-acceso-1', titulo: 'Estructura física en buen estado (paredes, techo, columnas).' },
        { id: 'infraestructura-y-acceso-2', titulo: 'Piso en buen estado, sin grietas ni desniveles.' },
        { id: 'infraestructura-y-acceso-3', titulo: 'Piso antideslizante o seguro.' },
        { id: 'infraestructura-y-acceso-4', titulo: 'Iluminación suficiente y funcional.' },
        { id: 'infraestructura-y-acceso-5', titulo: 'Ventilación adecuada.' },
        { id: 'infraestructura-y-acceso-6', titulo: 'Señalización visible.' },
        { id: 'infraestructura-y-acceso-7', titulo: 'Rutas de evacuación demarcadas y despejadas.' },
        { id: 'infraestructura-y-acceso-8', titulo: 'Puertas funcionales y libres de obstrucción.' },
      ],
    },
    {
      id: 'instalaciones-electricas',
      titulo: 'B. INSTALACIONES ELÉCTRICAS',
      criterios: [
        { id: 'instalaciones-electricas-1', titulo: 'Tableros eléctricos cerrados y señalizados' },
        { id: 'instalaciones-electricas-2', titulo: 'Cableado canalizado y protegido' },
        { id: 'instalaciones-electricas-3', titulo: 'No hay extensiones improvisadas.' },
        { id: 'instalaciones-electricas-4', titulo: 'No hay sobrecarga de tomas.' },
        { id: 'instalaciones-electricas-5', titulo: 'Equipos eléctricos en buen estado.' },
      ],
    },
    {
      id: 'estanteria-y-apilado',
      titulo: 'C. ESTANTERIA Y APILADO',
      criterios: [
        { id: 'estanteria-y-apilado-1', titulo: 'Estanterías en buen estado estructural.' },
        { id: 'estanteria-y-apilado-2', titulo: 'Estanterias debidamente ancladas' },
        { id: 'estanteria-y-apilado-3', titulo: 'No hay sobrecarga visible.' },
        { id: 'estanteria-y-apilado-4', titulo: 'Altura de apilado segura. Maximo 1,50 mts' },
        { id: 'estanteria-y-apilado-5', titulo: 'No almacenamiento inestable.' },
        { id: 'estanteria-y-apilado-6', titulo: 'Material pesado ubicado en niveles inferiores.' },
      ],
    },
    {
      id: 'prevencion-y-control-de-ince',
      titulo: 'D. PREVENCIÓN Y CONTROL DE INCENDIOS',
      criterios: [
        { id: 'prevencion-y-control-de-ince-1', titulo: 'Extintores disponibles y vigentes.' },
        { id: 'prevencion-y-control-de-ince-2', titulo: 'Señalización de equipos contra incendio' },
        { id: 'prevencion-y-control-de-ince-3', titulo: 'Acceso libre a extintores.' },
        { id: 'prevencion-y-control-de-ince-4', titulo: 'No hay almacenamiento cerca de fuentes de calor.' },
        { id: 'prevencion-y-control-de-ince-5', titulo: 'Prohibición de fumar visible' },
      ],
    },
    {
      id: 'almacenamiento-de-sustancias',
      titulo: 'E. ALMACENAMIENTO DE SUSTANCIAS QUÍMICAS',
      criterios: [
        { id: 'almacenamiento-de-sustancias-1', titulo: 'Área señalizada.' },
        { id: 'almacenamiento-de-sustancias-2', titulo: 'Segregación por compatibilidad.' },
        { id: 'almacenamiento-de-sustancias-3', titulo: 'Etiquetas legibles conforme al SGA' },
        { id: 'almacenamiento-de-sustancias-4', titulo: 'No existen recipientes sin rotular.' },
        { id: 'almacenamiento-de-sustancias-5', titulo: 'Contención secundaria (110%).' },
        { id: 'almacenamiento-de-sustancias-6', titulo: 'Kit de derrames disponible.' },
        { id: 'almacenamiento-de-sustancias-7', titulo: 'Hojas de Seguridad disponibles y accesibles.' },
        { id: 'almacenamiento-de-sustancias-8', titulo: 'La matriz de inventario de sustancias está actualizada' },
      ],
    },
    {
      id: 'almacenamiento-de-combustibl',
      titulo: 'F. ALMACENAMIENTO DE COMBUSTIBLES',
      criterios: [
        { id: 'almacenamiento-de-combustibl-1', titulo: 'Área segregada de otras sustancias' },
        { id: 'almacenamiento-de-combustibl-2', titulo: 'Recipientes adecuados.para combustible' },
        { id: 'almacenamiento-de-combustibl-3', titulo: 'Contención secundaria suficiente' },
        { id: 'almacenamiento-de-combustibl-4', titulo: 'Extintor adecuado.' },
        { id: 'almacenamiento-de-combustibl-5', titulo: 'No hay fuentes de ignición cercanas.' },
      ],
    },
    {
      id: 'orden-y-aseo',
      titulo: 'F.ORDEN Y ASEO',
      criterios: [
        { id: 'orden-y-aseo-1', titulo: 'No hay acumulación de residuos.' },
        { id: 'orden-y-aseo-2', titulo: 'Pasillos despejados (mínimo 1 metro).' },
        { id: 'orden-y-aseo-3', titulo: 'Material almacenado en lugares designados.' },
        { id: 'orden-y-aseo-4', titulo: 'No se observan materiales fuera de estanterías.' },
        { id: 'orden-y-aseo-5', titulo: 'Separación adecuada entre áreas.' },
      ],
    },
    {
      id: 'control-ambiental-y-prevenci',
      titulo: 'G. CONTROL AMBIENTAL Y PREVENCIÓN DE CONTAMINACIÓN',
      criterios: [
        { id: 'control-ambiental-y-prevenci-1', titulo: 'No se evidencian derrames de sustancias, líquidos o materiales que puedan generar contaminación en el área' },
        { id: 'control-ambiental-y-prevenci-2', titulo: 'El área cuenta con Kit de derrames completo (pala, balde con arena, bolsa, etiqueta, marcador)' },
        { id: 'control-ambiental-y-prevenci-3', titulo: 'No se evidencian manchas, residuos o contaminación en el piso que puedan afectar el suelo o el ambiente' },
        { id: 'control-ambiental-y-prevenci-4', titulo: 'Los residuos generados en el área se depositan en recipientes adecuados y debidamente identificados' },
        { id: 'control-ambiental-y-prevenci-5', titulo: 'No se evidencian residuos contaminantes o materiales peligrosos dispuestos de forma inadecuada' },
        { id: 'control-ambiental-y-prevenci-6', titulo: 'Las luminarias, equipos eléctricos o sistemas del área se apagan cuando no están en uso para evitar consumo innecesario de energía' },
        { id: 'control-ambiental-y-prevenci-7', titulo: 'El área mantiene condiciones que previenen la contaminación del suelo o de las superficies durante las operaciones' },
      ],
    },
  ],
}

// ─── El formato AVC-FR27: inspección integral de seguridad en casetas ───
// Hoja de pie, un solo lugar por hoja, 6 bloques y plan de acción.

export const FR27: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR27',
  version: '1',
  nombre: 'Inspección integral de casetas de riego y fumigación',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'mensual',
  indicaciones: INDICACIONES_INTEGRAL,
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  filas_elemento: 1,
  revision: 9,
  aplica_por_grupo: true,
  cortes_v: CORTES_INTEGRAL,
  columnas_elemento: [
    { titulo: null, columnas: [{ clave: 'ubicacion', etiqueta: 'Lugar', ancho: 49.3 }] },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-22',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'infraestructura-y-acceso',
      titulo: 'A. INFRAESTRUCTURA Y ACCESO',
      criterios: [
        { id: 'infraestructura-y-acceso-1', titulo: 'Caseta en buen estado estructural' },
        { id: 'infraestructura-y-acceso-2', titulo: 'Puerta funcional y cerramiento adecuado' },
        { id: 'infraestructura-y-acceso-3', titulo: 'Acceso restringido a personal autorizado' },
        { id: 'infraestructura-y-acceso-4', titulo: 'Piso firme, antideslizante y limpio' },
        { id: 'infraestructura-y-acceso-5', titulo: 'Rejillas/ parrillas de cárcamos estables y ajustadas' },
        { id: 'infraestructura-y-acceso-6', titulo: 'Iluminación adecuada' },
      ],
    },
    {
      id: 'conexiones-electricas',
      titulo: 'B. CONEXIONES ELÉCTRICAS',
      criterios: [
        { id: 'infraestructura-y-acceso-2-1', titulo: 'Tableros eléctricos cerrados y señalizados' },
        { id: 'infraestructura-y-acceso-2-2', titulo: 'Cableado canalizado y protegido' },
        { id: 'infraestructura-y-acceso-2-3', titulo: 'Puesta a tierra evidenciada' },
        { id: 'infraestructura-y-acceso-2-4', titulo: 'Protección contra humedad' },
        { id: 'infraestructura-y-acceso-2-5', titulo: 'Señalización de riesgo eléctrico' },
      ],
    },
    {
      id: 'sistemas-hidraulicos-y-equip',
      titulo: 'C. SISTEMAS HIDRÁULICOS Y EQUIPOS',
      criterios: [
        { id: 'sistemas-hidraulicos-y-equip-1', titulo: 'Bombas y motores en buen estado' },
        { id: 'sistemas-hidraulicos-y-equip-2', titulo: 'Protecciones mecánicas instaladas' },
        { id: 'sistemas-hidraulicos-y-equip-3', titulo: 'Válvulas y tuberías sin fugas' },
        { id: 'sistemas-hidraulicos-y-equip-4', titulo: 'Mantenimiento evidenciado' },
      ],
    },
    {
      id: 'manejo-de-productos-quimicos',
      titulo: 'D. MANEJO DE PRODUCTOS QUÍMICOS',
      criterios: [
        { id: 'manejo-de-productos-quimicos-1', titulo: 'Área exclusiva para químicos' },
        { id: 'manejo-de-productos-quimicos-2', titulo: 'Productos rotulados y en envases originales' },
        { id: 'manejo-de-productos-quimicos-3', titulo: 'Separación de incompatibilidades (matriz de almacenamiento)' },
        { id: 'manejo-de-productos-quimicos-4', titulo: 'Hojas de seguridad disponibles' },
        { id: 'manejo-de-productos-quimicos-5', titulo: 'Área definida para preparación de mezclas' },
        { id: 'manejo-de-productos-quimicos-6', titulo: 'El área cuenta con un kit de derrames completo (pala, caneca, arena, bolsa, etiqueta, marcador)' },
      ],
    },
    {
      id: 'gestion-de-la-seguridad',
      titulo: 'E. GESTIÓN DE LA SEGURIDAD',
      criterios: [
        { id: 'gestion-de-la-seguridad-1', titulo: 'EPP completo y en buen estado' },
        { id: 'gestion-de-la-seguridad-2', titulo: 'Extintor disponible y señalizado' },
        { id: 'gestion-de-la-seguridad-3', titulo: 'Kit de derrames' },
        { id: 'gestion-de-la-seguridad-4', titulo: 'Ducha/lavaojos de emergencias' },
        { id: 'gestion-de-la-seguridad-5', titulo: 'Procedimientos visibles- fichas de seguridad disponibles y vigentes' },
        { id: 'gestion-de-la-seguridad-6', titulo: 'Botiquin disponible y de facil acceso' },
        { id: 'gestion-de-la-seguridad-7', titulo: 'Conocimiento del personal: sabe interpretar la etiqueta del producto y la ficha de seguridad' },
      ],
    },
    {
      id: 'orden-y-aseo',
      titulo: 'F.ORDEN Y ASEO',
      criterios: [
        { id: 'orden-y-aseo-1', titulo: 'Área libre de residuos visibles' },
        { id: 'orden-y-aseo-2', titulo: 'Envases vacios de quimicos gestionados adecuadamente' },
        { id: 'orden-y-aseo-3', titulo: 'No hay evidencia de derrames químicos' },
        { id: 'orden-y-aseo-4', titulo: 'Existe un punto ecologico en el lugar o cercano al lugar' },
        { id: 'orden-y-aseo-5', titulo: 'Residuos convencionales segregados correctamente' },
      ],
    },
    {
      id: 'control-ambiental-y-uso-efic',
      titulo: 'G. CONTROL AMBIENTAL Y USO EFICIENTE DE RECURSOS',
      criterios: [
        { id: 'control-ambiental-y-uso-efic-1', titulo: 'No se evidencian fugas de agua en conexiones, válvulas, mangueras o tuberías del sistema' },
        { id: 'control-ambiental-y-uso-efic-2', titulo: 'El uso del agua en el área se realiza sin desperdicios visibles durante las actividades' },
        { id: 'control-ambiental-y-uso-efic-3', titulo: 'No se evidencian vertimientos de agua contaminada, mezclas químicas o residuos líquidos al suelo o drenajes' },
        { id: 'control-ambiental-y-uso-efic-4', titulo: 'El suelo alrededor de la caseta no presenta manchas, contaminación o acumulación de sustancias que puedan generar impacto ambiental' },
        { id: 'control-ambiental-y-uso-efic-5', titulo: 'Los equipos eléctricos, bombas o sistemas se apagan cuando no están en uso para evitar consumo innecesario de energía' },
        { id: 'control-ambiental-y-uso-efic-6', titulo: 'No se evidencian residuos contaminados o materiales que puedan generar afectación ambiental fuera de los recipientes destinados' },
        { id: 'control-ambiental-y-uso-efic-7', titulo: 'El área cuenta con condiciones que previenen la contaminación del suelo o del agua durante las operaciones' },
      ],
    },
  ],
}

// ─── El formato AVC-FR28: inspección integral de seguridad en invernaderos ───
// Hoja de pie, un solo lugar por hoja, 7 bloques y plan de acción.

export const FR28: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR28',
  version: '1',
  nombre: 'Inspección integral de seguridad en invernaderos',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'mensual',
  indicaciones: INDICACIONES_INTEGRAL,
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  filas_elemento: 1,
  revision: 8,
  aplica_por_grupo: true,
  cortes_v: CORTES_INTEGRAL,
  columnas_elemento: [
    { titulo: null, columnas: [{ clave: 'ubicacion', etiqueta: 'Lugar', ancho: 49.3 }] },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-22',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'infraestructura-y-terreno',
      titulo: 'A. INFRAESTRUCTURA Y TERRENO',
      criterios: [
        { id: 'infraestructura-y-terreno-1', titulo: 'Terreno estable y sin hundimientos' },
        { id: 'infraestructura-y-terreno-2', titulo: 'Taludes protegidos o señalizados' },
        { id: 'infraestructura-y-terreno-3', titulo: 'Drenajes funcionales' },
        { id: 'infraestructura-y-terreno-4', titulo: 'Estructura estable, sin deformaciones' },
        { id: 'infraestructura-y-terreno-5', titulo: 'Anclajes firmes y en buen estado' },
        { id: 'infraestructura-y-terreno-6', titulo: 'Cubierta sin roturas o desprendimientos' },
        { id: 'infraestructura-y-terreno-7', titulo: 'Elementos cortopunzantes protegidos' },
      ],
    },
    {
      id: 'condiciones-del-piso-y-trans',
      titulo: 'B. CONDICIONES DEL PISO Y TRÁNSITO INTERNO',
      criterios: [
        { id: 'condiciones-del-piso-y-trans-1', titulo: 'Tela cubresuelos negra correctamente instalada' },
        { id: 'condiciones-del-piso-y-trans-2', titulo: 'Pasillos entre camas de cultivo despejados' },
        { id: 'condiciones-del-piso-y-trans-3', titulo: 'Ausencia de charcos o lodo' },
        { id: 'condiciones-del-piso-y-trans-4', titulo: 'Control de riesgo de resbalones' },
        { id: 'condiciones-del-piso-y-trans-5', titulo: 'Separación adecuada de zonas de trabajo' },
        { id: 'condiciones-del-piso-y-trans-6', titulo: 'Ausencia de obstáculos en zonas de tránsito' },
        { id: 'condiciones-del-piso-y-trans-7', titulo: 'Pasillos definidos y despejados' },
      ],
    },
    {
      id: 'sistema-de-riego-dentro-del-',
      titulo: 'C. SISTEMA DE RIEGO DENTRO DEL INVERNADERO',
      criterios: [
        { id: 'sistema-de-riego-dentro-del--1', titulo: 'Mangueras y tuberías bien sujetas' },
        { id: 'sistema-de-riego-dentro-del--2', titulo: 'No hay fugas de agua' },
        { id: 'sistema-de-riego-dentro-del--3', titulo: 'Válvulas accesibles y señalizadas' },
        { id: 'sistema-de-riego-dentro-del--4', titulo: 'Riesgo eléctrico controlado' },
      ],
    },
    {
      id: 'herramientas-equipos-y-ergon',
      titulo: 'D. HERRAMIENTAS, EQUIPOS Y ERGONOMÍA',
      criterios: [
        { id: 'herramientas-equipos-y-ergon-1', titulo: 'Herramientas en buen estado' },
        { id: 'herramientas-equipos-y-ergon-2', titulo: 'Herramientas almacenadas correctamente' },
        { id: 'herramientas-equipos-y-ergon-3', titulo: 'Altura de trabajo adecuada' },
        { id: 'herramientas-equipos-y-ergon-4', titulo: 'Posturas forzadas controladas' },
      ],
    },
    {
      id: 'gestion-de-la-seguridad',
      titulo: 'E. GESTIÓN DE LA SEGURIDAD',
      criterios: [
        { id: 'gestion-de-la-seguridad-1', titulo: 'Uso adecuado de EPP' },
        { id: 'gestion-de-la-seguridad-2', titulo: 'Hidratación disponible' },
        { id: 'gestion-de-la-seguridad-3', titulo: 'Señalización de seguridad visible' },
        { id: 'gestion-de-la-seguridad-4', titulo: 'Botiquín cercano y accesible' },
        { id: 'gestion-de-la-seguridad-5', titulo: 'Rutas de evacuación definidas' },
        { id: 'gestion-de-la-seguridad-6', titulo: 'Extintores en buen estado' },
      ],
    },
    {
      id: 'orden-y-aseo',
      titulo: 'F.ORDEN Y ASEO',
      criterios: [
        { id: 'orden-y-aseo-1', titulo: 'Área libre de residuos visibles' },
        { id: 'orden-y-aseo-2', titulo: 'Residuos vegetales gestionados' },
        { id: 'orden-y-aseo-3', titulo: 'Ausencia de residuos peligrosos' },
        { id: 'orden-y-aseo-4', titulo: 'Puntos ecológicos claramente identificados' },
        { id: 'orden-y-aseo-5', titulo: 'Residuos segregados correctamente' },
      ],
    },
    {
      id: 'control-ambiental-y-uso-efic',
      titulo: 'G. CONTROL AMBIENTAL Y USO EFICIENTE DE RECURSOS',
      criterios: [
        { id: 'control-ambiental-y-uso-efic-1', titulo: 'No se evidencian fugas de agua en mangueras, conexiones, válvulas o sistemas de riego dentro del invernadero' },
        { id: 'control-ambiental-y-uso-efic-2', titulo: 'El sistema de riego se utiliza sin generar desperdicios visibles de agua durante la operación' },
        { id: 'control-ambiental-y-uso-efic-3', titulo: 'El agua utilizada en el riego no genera acumulaciones o encharcamientos que puedan afectar el suelo o las condiciones del cultivo' },
        { id: 'control-ambiental-y-uso-efic-4', titulo: 'No se evidencian vertimientos de mezclas o soluciones hacia el suelo fuera de las áreas destinadas' },
        { id: 'control-ambiental-y-uso-efic-5', titulo: 'Las bombas, motores o equipos eléctricos asociados al riego se apagan cuando no están en uso' },
        { id: 'control-ambiental-y-uso-efic-6', titulo: 'El área del invernadero no presenta condiciones que puedan generar contaminación del suelo o del agua' },
      ],
    },
  ],
}

// ─── El formato AVC-FR29: inspección integral de seguridad en oficinas y zonas comunes ───
// Hoja de pie, un solo lugar por hoja, 7 bloques y plan de acción.

export const FR29: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR29',
  version: '1',
  nombre: 'Inspección integral de oficinas y zonas comunes',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'mensual',
  indicaciones: INDICACIONES_INTEGRAL,
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  filas_elemento: 1,
  revision: 8,
  aplica_por_grupo: true,
  cortes_v: CORTES_INTEGRAL,
  columnas_elemento: [
    { titulo: null, columnas: [{ clave: 'ubicacion', etiqueta: 'Lugar', ancho: 49.3 }] },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-22',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'condiciones-locativas-genera',
      titulo: 'A. CONDICIONES LOCATIVAS GENERALES',
      criterios: [
        { id: 'condiciones-locativas-genera-1', titulo: 'Pisos en buen estado, sin desniveles' },
        { id: 'condiciones-locativas-genera-2', titulo: 'Paredes y techos en buen estado' },
        { id: 'condiciones-locativas-genera-3', titulo: 'Puertas y ventanas funcionales' },
        { id: 'condiciones-locativas-genera-4', titulo: 'Iluminación adecuada' },
        { id: 'condiciones-locativas-genera-5', titulo: 'Ventilación natural o mecánica adecuada' },
        { id: 'condiciones-locativas-genera-6', titulo: 'Cableado eléctrico canalizado y protegido' },
        { id: 'condiciones-locativas-genera-7', titulo: 'Señalización de riesgo eléctrico' },
      ],
    },
    {
      id: 'ergonomia-oficinas',
      titulo: 'B. ERGONOMÍA (OFICINAS)',
      criterios: [
        { id: 'ergonomia-oficinas-1', titulo: 'Sillas en buen estado' },
        { id: 'ergonomia-oficinas-2', titulo: 'Altura adecuada de mesas' },
        { id: 'ergonomia-oficinas-3', titulo: 'Pantallas a altura correcta' },
        { id: 'ergonomia-oficinas-4', titulo: 'Espacio suficiente para movilidad' },
      ],
    },
    {
      id: 'comedores-y-zonas-de-descans',
      titulo: 'C. COMEDORES Y ZONAS DE DESCANSO',
      criterios: [
        { id: 'comedores-y-zonas-de-descans-1', titulo: 'Área limpia e higiénica' },
        { id: 'comedores-y-zonas-de-descans-2', titulo: 'Mesas y sillas en buen estado' },
        { id: 'comedores-y-zonas-de-descans-3', titulo: 'Disponibilidad de agua potable' },
        { id: 'comedores-y-zonas-de-descans-4', titulo: 'Manejo adecuado de residuos' },
      ],
    },
    {
      id: 'banos-y-vestidores',
      titulo: 'D. BAÑOS Y VESTIDORES',
      criterios: [
        { id: 'banos-y-vestidores-1', titulo: 'Limpieza adecuada' },
        { id: 'banos-y-vestidores-2', titulo: 'Disponibilidad de agua' },
        { id: 'banos-y-vestidores-3', titulo: 'Jabón y elementos de higiene' },
        { id: 'banos-y-vestidores-4', titulo: 'Iluminación y ventilación' },
        { id: 'banos-y-vestidores-5', titulo: 'Casilleros en buen estado' },
      ],
    },
    {
      id: 'emergencias',
      titulo: 'E. EMERGENCIAS',
      criterios: [
        { id: 'emergencias-1', titulo: 'Rutas de evacuación señalizadas' },
        { id: 'emergencias-2', titulo: 'Salidas de emergencia despejadas' },
        { id: 'emergencias-3', titulo: 'Botiquín disponible y abastecido' },
        { id: 'emergencias-4', titulo: 'Teléfonos de emergencia visibles' },
        { id: 'emergencias-5', titulo: 'Extintores disponibles y en buen estado' },
        { id: 'emergencias-6', titulo: 'Botiquin disponible y de fácil acceso' },
      ],
    },
    {
      id: 'orden-y-aseo',
      titulo: 'F.ORDEN Y ASEO',
      criterios: [
        { id: 'orden-y-aseo-1', titulo: 'Área libre de residuos visibles' },
        { id: 'orden-y-aseo-2', titulo: 'Pasillos y salidas despejadas' },
        { id: 'orden-y-aseo-3', titulo: 'Superficies en general limpias' },
        { id: 'orden-y-aseo-4', titulo: 'Existe un punto ecologio en el lugar' },
        { id: 'orden-y-aseo-5', titulo: 'Residuos convencionales segregados correctamente' },
      ],
    },
    {
      id: 'control-ambiental-y-uso-efic',
      titulo: 'G. CONTROL AMBIENTAL Y USO EFICIENTE DE RECURSOS',
      criterios: [
        { id: 'control-ambiental-y-uso-efic-1', titulo: 'Las luminarias del área se mantienen apagadas cuando no se requieren o cuando hay suficiente iluminación natural' },
        { id: 'control-ambiental-y-uso-efic-2', titulo: 'Los equipos eléctricos (computadores, impresoras u otros) se apagan cuando no están en uso' },
        { id: 'control-ambiental-y-uso-efic-3', titulo: 'No se evidencian conexiones eléctricas innecesarias que generen consumo energético adicional' },
        { id: 'control-ambiental-y-uso-efic-4', titulo: 'No se evidencian fugas de agua en lavamanos, grifos o instalaciones sanitarias' },
        { id: 'control-ambiental-y-uso-efic-5', titulo: 'Los grifos o válvulas permanecen cerrados cuando no están en uso' },
        { id: 'control-ambiental-y-uso-efic-6', titulo: 'Los residuos generados en el área se depositan en recipientes adecuados y debidamente identificados' },
        { id: 'control-ambiental-y-uso-efic-7', titulo: 'El área mantiene condiciones que previenen la generación de impactos ambientales durante su operación' },
      ],
    },
  ],
}



// ─── El formato AVC-FR22, inspección a tijeras de podar ──────────────────

/**
 * Una tijera por renglón y diez por hoja. Lo propio de este formato es que
 * no se califica con C, NC o NA: cada ítem tiene dos casillas y se pone una
 * X en la que corresponda, y las dos últimas columnas resumen el estado y
 * si la herramienta queda apta para usar.
 */
export const FR22: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR22',
  version: '1',
  nombre: 'Inspección de tijeras de podar',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Registre toda la información en el formato sin dejar campos '
    + 'en blanco. Evalúe cada ítem y marque con una X solo una opción: Cumple '
    + 'o No cumple, según el estado real de la tijera. Si algún ítem no cumple, '
    + 'no debe usar la herramienta y debe reportarla de inmediato.',
  campos_elemento: [],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2026-04-15',
  fecha_revision: null,
  orientacion: 'elementos-en-filas',
  filas_elemento: 10,
  revision: 8,
  cortes_f: {
    total: 323.6,
    // N°, código de la tijera y nombre del usuario responsable.
    ident: [0, 8.4, 39.8, 66.9],
    criterios: [66.9, 88.9, 110.9, 132.9, 154.9, 176.9, 198.9, 220.9, 242.9, 264.9],
    observaciones: 323.6,
    girar: false,
    encabezado: {
        rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
        rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 39.8,
      doc: [77.9, 132.9, 176.9, 253.9, 323.6],
      campos: ['fecha', 'lugar', 'hora'],
      datos: [[0, 39.8, 77.9], [77.9, 88.9, 165.9], [165.9, 209.9, 264.9]],
      periodicidad: [264.9, 285.0, 297.9, 304.3, 317.2, 323.6],
    },
    // La tabla de acciones correctivas cierra el formato, en su propia hoja.
    tablaFinal: {
      id: 'acciones',
      titulo: 'ACCIONES CORRECTIVAS',
      numerada: 8.4,
      columnas: [
        { clave: 'codigo', etiqueta: 'CÓDIGO DE LA HERRAMIENTA', x0: 8.4, x1: 39.8 },
        { clave: 'hallazgo', etiqueta: 'HALLAZGO', x0: 39.8, x1: 154.9 },
        { clave: 'accion', etiqueta: 'ACCIÓN REQUERIDA', x0: 154.9, x1: 231.9 },
        { clave: 'responsable', etiqueta: 'RESPONSABLE', x0: 231.9, x1: 285.0 },
        { clave: 'matriz', etiqueta: 'NÚMERO DE SEGUIMIENTO EN MATRIZ DE MEJORAS',
          x0: 285.0, x1: 323.6 },
      ],
      renglones: 10,
      altoFranja: 27.45, altoCabecera: 39.45, altoRenglon: 46.2,
    },
    // Esta hoja lleva dos firmas, no una.
    firmas: [
      { etiqueta: 'FIRMA DE QUIEN REALIZA INSPECCIÓN', x0: 39.8, x1: 143.9 },
      { etiqueta: 'FIRMA RESPONSABLE DEL ÁREA', x0: 176.9, x1: 285.0 },
    ],
    filas: {
      titulo: 70.05, rotuloDoc: 31.05, valorDoc: 31.05, respiro: 4.5,
      datos1: 28.2, datos2: 31.8,
      indicaciones: 28.2, bandas: 34.95, criterios: 54.45,
      elemento: 46.2, respiro2: 4,
      observaciones: 120, blanco: 15, antesFirma: 0, firma: 58,
    },
  },
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'codigo', etiqueta: 'Código de la tijera', ancho: 31.4 },
        { clave: 'responsable', etiqueta: 'Nombre del usuario responsable', ancho: 27.1 },
      ],
    },
  ],
  grupos: [
    {
      id: 'estado',
      titulo: 'Estado de la tijera',
      respuesta: 'doble',
      opciones: ['CUMPLE', 'NO CUMPLE'],
      criterios: [
        { id: 'estado-1', titulo: 'Cuchillas limpias y afiladas' },
        { id: 'estado-2', titulo: 'Sistema de seguro' },
        { id: 'estado-3', titulo: 'Sin oxido' },
        { id: 'estado-4', titulo: 'Alineadas' },
        { id: 'estado-5', titulo: 'Aperturay cierre' },
        { id: 'estado-6', titulo: 'Estado de mangos' },
        { id: 'estado-7', titulo: 'Lubricación' },
        // Las dos últimas resumen, y por eso llevan otras casillas.
        { id: 'estado-8', titulo: 'Estado general', opciones: ['BUENO', 'MALO'] },
        {
          id: 'estado-9', titulo: 'Resultado',
          opciones: ['APTA PARA USO', 'NO APTA PARA USO'],
        },
      ],
    },
  ],
  activo: true,
}


// ─── El formato AVC-FR23, inspección de señalización ─────────────────────

/**
 * Una señal por renglón y dieciocho por hoja. Es el único que va de pie:
 * la hoja es angosta y larga. Por cada señal se marca de qué tipo es
 * —prohibición, obligación, advertencia o informativa—, dónde está,
 * cuántas hay iguales, y si cumple.
 */
export const FR23: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR23',
  version: '1',
  nombre: 'Inspección a señalización',
  tipo_recurso: null,   // no sale del inventario: se llena a mano
  periodicidad: 'semestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque con una X según corresponda, tanto para la columna '
    + 'tipo de señal (prohibición, obligación, advertencia, informativa-haga '
    + 'uso de las tablas de la columna siguiente para orientarse) como para la '
    + 'columna estado,donde C, es Cumple, NC es No Cumple y NA es No Aplica',
  campos_elemento: [],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2025-12-09',
  fecha_revision: null,
  orientacion: 'elementos-en-filas',
  filas_elemento: 18,
  revision: 8,
  cortes_f: {
    total: 149.3,
    dePie: true,
    // N°, el tipo de señal con sus cuatro casillas, la ubicación y cuántas.
    ident: [0, 3.8, 48.5, 80.8, 91.6],
    // El estado, que es el único criterio: C, NC o NA.
    criterios: [91.6, 117],
    observaciones: 149.3,
    girar: false,
    indicacionesEnFila: true,
    // Las tablas de colores y ejemplos van a la derecha de las indicaciones.
    dibujoIndicaciones: 37.5,
    encabezado: {
        rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
        rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 16.1,
      doc: [37.7, 70.0, 91.6, 117.0, 149.3],
      campos: ['fecha', 'hora', 'lugar'],
      // Esta hoja parte los datos en tres filas, no en dos.
      filasDeDatos: 3,
      datos: [[0, 27.0, 59.5], [59.5, 81.2, 108.7], [0, 27.0, 59.5]],
      periodicidad: [108.2, 108.2, 117.0, 127.8, 138.5, 149.3],
      rotuloArriba: true,
    },
    filas: {
      titulo: 40, rotuloDoc: 23, valorDoc: 23, respiro: 6,
      datos1: 28, datos2: 28,
      // Las indicaciones llevan al lado las tablas de colores y ejemplos:
      // en el Excel ocupan dos filas, 49,2 y 69,45 puntos.
      indicaciones: 118.65, bandas: 14.55, criterios: 15,
      elemento: 44.5, respiro2: 3,
      observaciones: 80, blanco: 10, antesFirma: 0, firma: 50,
    },
  },
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        {
          clave: 'tipo_senal', etiqueta: 'Tipo de señal', ancho: 44.9,
          casillas: ['Prohibición', 'Obligación', 'Advertencia', 'Informativa'],
        },
      ],
    },
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Ubicación', ancho: 32.5 },
        { clave: 'cantidad', etiqueta: 'Cantidad', ancho: 10.8, numero: true },
      ],
    },
  ],
  grupos: [
    {
      id: 'estado',
      titulo: 'Estado',
      criterios: [
        { id: 'estado-1', titulo: 'Estado', enCasillas: true },
      ],
    },
  ],
  activo: true,
}

// ─── El formato AVC-FR24, inspección a duchas y lavaojos de emergencia ───

/**
 * La misma hoja del de puntos ecológicos: tres equipos en columnas y los
 * ítems en filas. Lo propio de este es que por cada equipo se apunta
 * también quién responde del área, no solo dónde está.
 */
export const FR24: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  cortes_t: {
    encabezado: {
      rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
      rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 45.3,
      doc: [58.2, 90.4, 116.2, 167.7, 225.7],
      campos: ['fecha', 'lugar', 'hora'],
      datos: [[0, 45.3, 84.0], [84.0, 96.9, 129.1], [129.1, 142.0, 174.2]],
      periodicidad: [174.2, 187.0, 199.9, 206.4, 219.3, 225.7],
      abajo: ['responsable', 'cargo', 'area'],
    },
    // Esta hoja no lleva banda lateral: la primera columna es el número.
    rotulo: 0, numero: 5.0, aspecto: 45.3, porElemento: 58.0,
    datosAlLado: true,
    fraccionMarca: 0.11,
  },
  codigo: 'AVC-FR24',
  version: '1',
  nombre: 'Inspección de duchas y lava ojos de emergencia',
  tipo_recurso: 'ducha',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'El formato permite verificar hasta tres equipos. Registre '
    + 'el lugar y el responsable del área y evalúe cada ítem marcando con una '
    + 'X para C (Cumple), NC (No cumple) o NA (No aplica).',
  campos_elemento: [],
  pie_imagen: null,
  pie_titulo: null,
  // La fecha que trae el Excel del formato.
  fecha_responsable: '2026-03-09',
  fecha_revision: null,
  orientacion: 'elementos-en-columnas',
  // Tres equipos por hoja: si hay más, se abre otra, como dice el formato.
  filas_elemento: 3,
  revision: 8,
  columnas_elemento: [
    {
      titulo: null,
      columnas: [
        { clave: 'ubicacion', etiqueta: 'Ubicación', ancho: 20 },
        { clave: 'responsable', etiqueta: 'Responsable', ancho: 20 },
      ],
    },
  ],
  grupos: [
    {
      id: 'items',
      titulo: 'Ítem verificar',
      criterios: [
        { id: 'items-1', titulo: 'El acceso al equipo se encuentra libre de obstáculos' },
        { id: 'items-2', titulo: 'El recorrido hacia el equipo es seguro y sin riesgos' },
        { id: 'items-3', titulo: 'El equipo se encuentra ubicado cerca del área de riesgo' },
        { id: 'items-4', titulo: 'Existe señalización que identifica la ducha o lavaojos' },
        { id: 'items-5', titulo: 'La señalización es visible y se encuentra en buen estado' },
        { id: 'items-6', titulo: 'El equipo se encuentra firmemente instalado' },
        { id: 'items-7', titulo: 'El equipo no presenta corrosión, fugas o daños estructurales' },
        { id: 'items-8', titulo: 'Las boquillas del lavaojos se encuentran limpias y sin obstrucciones' },
        { id: 'items-9', titulo: 'El sistema de activación funciona correctamente' },
        { id: 'items-10', titulo: 'El agua fluye de manera uniforme en el lavaojos' },
        { id: 'items-11', titulo: 'El sistema permanece activado sin necesidad de sostener el mecanismo' },
        { id: 'items-12', titulo: 'El equipo y área alrededor del equipo se encuentra limpia y ordenada' },
        { id: 'items-13', titulo: 'El drenaje permite evacuar el agua adecuadamente' },
        { id: 'items-14', titulo: 'El equipo se encuentra disponible para uso inmediato' },
      ],
    },
  ],
  activo: true,
}

// ─── El formato AVC-FR30, puntos ecológicos ──────────────────────────────
// La hoja de columnas, como la de botiquines: hasta tres puntos uno al lado
// del otro y los doce ítems bajando por la izquierda. Un solo bloque, así
// que va en una sola cara.

export const FR30: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR30',
  version: '1',
  nombre: 'Inspección a puntos ecológicos',
  tipo_recurso: 'punto_ecologico',
  periodicidad: 'bimensual',   // es la que viene marcada con X en el Excel
  indicaciones: 'El formato permite verificar hasta tres puntos. Registre el '
    + 'lugar y el responsable del área y evalúe cada ítem marcando con una X '
    + 'para C (Cumple), NC (No cumple) o NA (No aplica).',
  campos_elemento: [],
  orientacion: 'elementos-en-columnas',
  filas_elemento: 3,
  revision: 10,
  cortes_t: {
    encabezado: {
        rotulos: ['Versión', 'Código', 'Área', 'Fecha Elaboración', 'Fecha de Revisión'],
        rotuloResponsable: 'RESPONSABLE DE LA INSPECCIÓN',
      logo: 45.3,
      doc: [58.2, 90.4, 116.2, 167.7, 225.7],
      campos: ['fecha', 'lugar', 'hora'],
      datos: [[0, 45.3, 84.0], [84.0, 96.9, 129.1], [129.1, 142.0, 174.2]],
      periodicidad: [174.2, 187.0, 199.9, 206.4, 219.3, 225.7],
      abajo: ['responsable', 'cargo', 'area'],
    },
    // Esta hoja no lleva banda lateral: la primera columna es el número.
    rotulo: 0, numero: 5.0, aspecto: 45.3, porElemento: 58.0,
    datosAlLado: true,
    fraccionMarca: 0.11,
  },
  columnas_elemento: [
    { titulo: null, columnas: [{ clave: 'ubicacion', etiqueta: 'Ubicación', ancho: 40.3 }] },
  ],
  pie_imagen: null,
  pie_titulo: null,
  fecha_responsable: '2026-03-09',
  fecha_revision: null,
  activo: true,
  grupos: [
    {
      id: 'items',
      titulo: 'Ítem verificar',
      criterios: [
        { id: 'items-1', titulo: 'El punto ecológico se encuentra ubicado en un lugar visible' },
        { id: 'items-2', titulo: 'El acceso al punto ecológico se encuentra libre de obstáculos' },
        { id: 'items-3', titulo: 'El punto ecológico se encuentra limpio' },
        { id: 'items-4', titulo: 'Los recipientes cuentan con tapa cuando aplica' },
        { id: 'items-5', titulo: 'Los recipientes no presentan fisuras o daños' },
        { id: 'items-6', titulo: 'Los recipientes no presentan residuos en el exterior' },
        { id: 'items-7', titulo: 'Los residuos se encuentran correctamente segregados' },
        { id: 'items-8', titulo: 'No se evidencian residuos mezclados en los recipientes' },
        { id: 'items-9', titulo: 'Los residuos no sobresalen de los recipientes' },
        { id: 'items-10', titulo: 'Los recipientes están identificados según tipo de residuo' },
        { id: 'items-11', titulo: 'El punto ecológico cuenta con señalización visible' },
        { id: 'items-12', titulo: 'La señalización se encuentra en buen estado' },
      ],
    },
  ],
}
