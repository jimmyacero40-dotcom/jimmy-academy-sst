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
export type TipoRespuesta = 'calificacion' | 'inventario'

export interface Criterio {
  id: string
  titulo: string
  /** Qué mirar exactamente. Sale al dejar el cursor encima. */
  ayuda?: string
  /** Lo hereda del grupo al aplanarlos; no se escribe a mano. */
  respuesta?: TipoRespuesta
}

/** Un grupo de criterios, como las dos bandas del FR20. */
export interface GrupoCriterios {
  id: string
  titulo: string
  criterios: Criterio[]
  /** Qué se responde en este grupo. Si no se dice, se califica. */
  respuesta?: TipoRespuesta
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
  tipo_recurso: string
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
    g.criterios.map(cr => ({ ...cr, respuesta: g.respuesta ?? 'calificacion' as TipoRespuesta })))
}

/** Si de este criterio se anota inventario en vez de calificarlo. */
export const esInventario = (cr: Criterio) => cr.respuesta === 'inventario'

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
    else if (m === 'NA') na++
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
    const p = contar(it.respuestas, criterios, it.inventario)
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
  const p = contar(it.respuestas, criterios, it.inventario)
  return p.faltan === criterios.length
    && !String(it.hallazgo ?? '').trim()
    && !it.foto
}

/** Los renglones donde sí se inspeccionó algo. */
export function usados(items: ItemInspeccion[], criterios: Criterio[]): ItemInspeccion[] {
  return items.filter(it => !sinUsar(it, criterios))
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
    const p = contar(it.respuestas, criterios, it.inventario)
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
  indicaciones: 'Marque de la siguiente forma: C, si cumple el criterio; '
    + 'NC, si no cumple el criterio y NA: cuando no aplique',
  campos_elemento: ['agente', 'capacidad', 'fecha_recarga', 'empresa_recarga'],
  orientacion: 'elementos-en-filas',
  filas_elemento: 13,
  // Revisión 3: cada formato dice cuántos renglones trae su hoja.
  revision: 3,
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

// ─── El formato AVC-FR34, de camillas ────────────────────────────────────
// Tiene la misma forma que el FR20: una camilla por renglón y los criterios
// en columnas. Lo que cambia es que la identificación es una sola columna
// —dónde está la camilla— y que los criterios no van girados, porque en el
// Excel caben de frente.

export const FR34: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR34',
  version: '1',
  nombre: 'Inspección a camillas de emergencia',
  tipo_recurso: 'camilla',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque C, si Cumple con el criterio evaluado; NC si No '
    + 'cumple con el criterio evaluado y NA si No Aplica',
  campos_elemento: [],
  orientacion: 'elementos-en-filas',
  filas_elemento: 10,
  // Revisión 2: la hoja dice cuántos renglones trae.
  revision: 2,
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
  revision: 3,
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
  nombre: 'Inspección a kit de derrames',
  tipo_recurso: 'kit_derrame',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Marque C, si Cumple con el criterio evaluado; NC si No '
    + 'cumple con el criterio evaluado y NA si No aplica para la condición '
    + 'o equipo inspeccionado',
  campos_elemento: [],
  orientacion: 'elementos-en-filas',
  filas_elemento: 10,
  revision: 1,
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
  fecha_responsable: '2026-08-18',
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

// ─── El formato AVC-FR21, inspección a reservorios ───────────────────────
// Esta hoja es vertical y lleva un solo reservorio: los criterios bajan por
// la izquierda con su casilla de C, NC y N/A y su observación al lado, cada
// grupo con su total, y al final el plan de acción.

export const FR21: Omit<Formato, 'id' | 'company_id' | 'created_at'> = {
  codigo: 'AVC-FR21',
  version: '1',
  nombre: 'Inspección a reservorios',
  tipo_recurso: 'reservorio',
  periodicidad: 'trimestral',   // es la que viene marcada con X en el Excel
  indicaciones: 'Para evaluar un numeral en una inspección, primero '
    + 'determine si es Aplicable (X) o No Aplicable (X). 1. Si Aplica, '
    + 'evalúe si Cumple (C), No Cumple (NC) o No Aplica (NA) para ese '
    + 'numeral.',
  campos_elemento: [],
  orientacion: 'un-elemento-por-hoja',
  // Un reservorio por hoja: la hoja entera es de uno solo.
  filas_elemento: 1,
  revision: 1,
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
  fecha_responsable: '2025-03-08',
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
