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
export interface Criterio {
  id: string
  titulo: string
  /** Qué mirar exactamente. Sale al dejar el cursor encima. */
  ayuda?: string
}

/** Un grupo de criterios, como las dos bandas del FR20. */
export interface GrupoCriterios {
  id: string
  titulo: string
  criterios: Criterio[]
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
  return (f.grupos ?? []).flatMap(g => g.criterios)
}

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
): Cuenta {
  let c = 0, nc = 0, na = 0, faltan = 0
  for (const cr of criterios) {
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
  for (const it of items) {
    const p = contar(it.respuestas, criterios)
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
export function loQueFalta(items: ItemInspeccion[], criterios: Criterio[]): string[] {
  const faltas: string[] = []
  if (!items.length) faltas.push('No hay ningún elemento en la inspección.')
  for (const it of items) {
    const quien = it.codigo || `elemento ${it.orden + 1}`
    const p = contar(it.respuestas, criterios)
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
  // Revisión 2: los anchos pasaron a ser los del Excel, en caracteres.
  revision: 2,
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
