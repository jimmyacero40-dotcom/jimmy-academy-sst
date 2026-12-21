// ─── Recursos de emergencia ───────────────────────────────────────────────
// La definición que comparten el inventario, el formulario de alta y las
// inspecciones. Si se agrega un tipo de recurso, se agrega aquí y las tres
// pantallas lo entienden sin tocar la base de datos.
//
// Por qué un catálogo y no columnas: el extintor se mide en libras de agente
// y el botiquín en fecha de caducidad del contenido. Un formulario que le
// pida «capacidad en libras» a una camilla es un formulario que la gente
// llena con cualquier cosa. Cada tipo pide lo suyo y nada más.
// ──────────────────────────────────────────────────────────────────────────

export type TipoRecurso =
  | 'extintor' | 'botiquin' | 'camilla' | 'lavaojos' | 'ducha'
  | 'alarma' | 'kit_derrame' | 'senalizacion' | 'dea' | 'reservorio'
  // Los lugares que se inspeccionan enteros, no equipo por equipo.
  | 'almacen' | 'caseta' | 'invernadero' | 'oficina' | 'punto_ecologico'
  // Las herramientas de mano que se inspeccionan una por una.
  | 'tijera_podar'

/** Un campo propio de un tipo de recurso. */
export interface CampoPropio {
  clave: string
  etiqueta: string
  tipo: 'texto' | 'numero' | 'fecha' | 'opcion'
  opciones?: string[]
  /** Lo que sale al dejar el cursor encima. */
  ayuda?: string
  obligatorio?: boolean
  unidad?: string
  /** Qué escribir ahí, para la fila de ejemplo de la plantilla. */
  ejemplo?: string
}

export interface DefinicionTipo {
  id: TipoRecurso
  nombre: string
  /** El plural, para los conteos: «3 extintores». */
  plural: string
  /** Su género, para que la caja diga «de la camilla» y no «del camilla». */
  articulo: 'el' | 'la'
  /** Las tres primeras letras del código que se genera: EXT-001. */
  prefijo: string
  /** Un color para distinguirlo de un golpe en el inventario. */
  color: string
  /**
   * Cómo se llama su fecha de vencimiento, que todos guardan en la misma
   * columna. El extintor vence la recarga; el botiquín, el contenido. Nulo
   * = ese tipo no vence.
   */
  vencimiento: string | null
  /** Cada cuánto suele inspeccionarse. Es solo el valor que llega puesto. */
  periodicidadSugerida: Periodicidad
  campos: CampoPropio[]
}

export const TIPOS: DefinicionTipo[] = [
  {
    id: 'extintor', nombre: 'Extintor', plural: 'extintores', articulo: 'el', prefijo: 'EXT',
    color: '#DC2626', vencimiento: 'Vencimiento de la recarga',
    periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'agente', etiqueta: 'Tipo de agente extintor', tipo: 'opcion',
        opciones: ['Multipropósito ABC', 'CO₂', 'Agua a presión', 'Espuma AFFF',
                   'Polvo químico seco BC', 'Solkaflam 123', 'Acetato de potasio (K)'],
        obligatorio: true,
        ayuda: 'El agente decide qué fuego apaga. Un ABC sirve para casi todo; '
             + 'uno de agua junto a un tablero eléctrico es un peligro.' },
      { clave: 'capacidad', etiqueta: 'Capacidad', tipo: 'numero', unidad: 'libras', ejemplo: '20',
        obligatorio: true, ayuda: 'En libras, como viene marcado en el cilindro.' },
      { clave: 'fecha_recarga', etiqueta: 'Fecha de la última recarga', tipo: 'fecha', ejemplo: '15/06/2026',
        ayuda: 'La que dice la etiqueta de la empresa que recargó.' },
      { clave: 'empresa_recarga', etiqueta: 'Empresa que realiza la recarga', tipo: 'texto',
        ejemplo: 'Extintores del Oriente',
        ayuda: 'A quién reclamarle si la recarga salió mala.' },
      { clave: 'prueba_hidrostatica', etiqueta: 'Última prueba hidrostática', tipo: 'fecha', ejemplo: '15/06/2023',
        ayuda: 'Se le hace al cilindro cada cinco años. Sin ella el extintor no '
             + 'es confiable aunque esté recargado.' },
    ],
  },
  {
    id: 'botiquin', nombre: 'Botiquín', plural: 'botiquines', articulo: 'el', prefijo: 'BOT',
    color: '#059669', vencimiento: 'Caducidad más próxima del contenido',
    periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'clase', etiqueta: 'Clase de botiquín', tipo: 'opcion',
        opciones: ['Fijo', 'Portátil', 'De vehículo'], obligatorio: true },
      { clave: 'dotacion', etiqueta: 'Dotación de referencia', tipo: 'texto', ejemplo: 'Resolución 0705 de 2007',
        ayuda: 'Contra qué lista se revisa el contenido. Por ejemplo: '
             + '«Resolución 0705 de 2007».' },
      { clave: 'sellado', etiqueta: '¿Queda sellado?', tipo: 'opcion',
        opciones: ['Sí', 'No'],
        ayuda: 'Un botiquín sellado se sabe si lo abrieron. Uno abierto hay que '
             + 'revisarlo más seguido porque le sacan cosas.' },
    ],
  },
  {
    id: 'camilla', nombre: 'Camilla', plural: 'camillas', articulo: 'la', prefijo: 'CAM',
    color: '#2563EB', vencimiento: null, periodicidadSugerida: 'trimestral',
    campos: [
      { clave: 'clase', etiqueta: 'Clase de camilla', tipo: 'opcion',
        opciones: ['Rígida (tipo FEL)', 'Plegable', 'Canastilla', 'Miller'],
        obligatorio: true },
      { clave: 'inmovilizadores', etiqueta: '¿Tiene inmovilizador de cabeza?', tipo: 'opcion',
        opciones: ['Sí', 'No'],
        ayuda: 'Sin inmovilizador no se debe mover a alguien con sospecha de '
             + 'lesión en la columna.' },
      { clave: 'correas', etiqueta: 'Número de correas de sujeción', tipo: 'numero',
        ejemplo: '3',
        ayuda: 'Las que de verdad tiene puestas, no las que debería tener. Lo que falte es un hallazgo.' },
    ],
  },
  {
    id: 'reservorio', nombre: 'Reservorio', plural: 'reservorios', articulo: 'el',
    prefijo: 'RES',
    color: '#0EA5E9', vencimiento: null, periodicidadSugerida: 'trimestral',
    campos: [
      { clave: 'capacidad', etiqueta: 'Capacidad aproximada (m³)', tipo: 'numero',
        ejemplo: '1500',
        ayuda: 'Sirve para dimensionar el riesgo: no es lo mismo caer a un '
             + 'tanque de riego que a un reservorio de miles de metros cúbicos.' },
      { clave: 'profundidad', etiqueta: 'Profundidad máxima (m)', tipo: 'numero',
        ejemplo: '3.5' },
      { clave: 'cerramiento', etiqueta: '¿Tiene cerramiento o control de acceso?',
        tipo: 'opcion', opciones: ['Sí', 'No', 'Parcial'],
        ayuda: 'Un reservorio sin cerramiento es el riesgo de ahogamiento más '
             + 'grande que tiene una finca.' },
    ],
  },
  {
    id: 'almacen', nombre: 'Almacén', plural: 'almacenes', articulo: 'el', prefijo: 'ALM',
    color: '#B45309', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'que_guarda', etiqueta: '¿Qué se guarda aquí?', tipo: 'texto',
        ejemplo: 'Insumos agrícolas y herramienta menor' },
      { clave: 'quimicos', etiqueta: '¿Almacena sustancias químicas?', tipo: 'opcion',
        opciones: ['Sí', 'No'],
        ayuda: 'Si no guarda químicos, ese bloque de la inspección se marca '
             + '«No aplica» y no hay que responderlo.' },
      { clave: 'combustibles', etiqueta: '¿Almacena combustibles?', tipo: 'opcion',
        opciones: ['Sí', 'No'] },
    ],
  },
  {
    id: 'caseta', nombre: 'Caseta', plural: 'casetas', articulo: 'la', prefijo: 'CAS',
    color: '#65A30D', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'uso', etiqueta: '¿Para qué se usa?', tipo: 'texto',
        ejemplo: 'Bombeo y mezcla de fertilizantes' },
      { clave: 'quimicos', etiqueta: '¿Se manejan productos químicos?', tipo: 'opcion',
        opciones: ['Sí', 'No'] },
    ],
  },
  {
    id: 'invernadero', nombre: 'Invernadero', plural: 'invernaderos', articulo: 'el',
    prefijo: 'INV',
    color: '#16A34A', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'cultivo', etiqueta: 'Cultivo', tipo: 'texto', ejemplo: 'Rosa' },
      { clave: 'area', etiqueta: 'Área aproximada (m²)', tipo: 'numero', ejemplo: '4000' },
      { clave: 'bloque', etiqueta: 'Bloque', tipo: 'texto', ejemplo: '7' },
    ],
  },
  {
    id: 'oficina', nombre: 'Oficina o zona común', plural: 'oficinas y zonas comunes',
    articulo: 'la', prefijo: 'OFI',
    color: '#4F46E5', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'que_es', etiqueta: '¿Qué es este lugar?', tipo: 'opcion',
        opciones: ['Oficina', 'Comedor', 'Zona de descanso', 'Baños y vestidores', 'Otra'],
        obligatorio: true },
      { clave: 'puestos', etiqueta: 'Puestos de trabajo', tipo: 'numero', ejemplo: '6' },
    ],
  },
  {
    id: 'punto_ecologico', nombre: 'Punto ecológico', plural: 'puntos ecológicos',
    articulo: 'el', prefijo: 'PEC',
    color: '#059669', vencimiento: null, periodicidadSugerida: 'bimensual',
    campos: [
      { clave: 'recipientes', etiqueta: 'Número de recipientes', tipo: 'numero',
        ejemplo: '4' },
      { clave: 'tipos', etiqueta: '¿Qué residuos recibe?', tipo: 'texto',
        ejemplo: 'Aprovechable, orgánico, no aprovechable y peligroso' },
    ],
  },
  {
    id: 'tijera_podar', nombre: 'Tijera de podar', plural: 'tijeras de podar',
    articulo: 'la', prefijo: 'TIJ',
    color: '#65A30D', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'responsable', etiqueta: 'Nombre del usuario responsable', tipo: 'texto',
        ejemplo: 'Jose Cartagena' },
      { clave: 'marca', etiqueta: 'Marca', tipo: 'texto', ejemplo: 'Felco' },
    ],
  },
  {
    id: 'lavaojos', nombre: 'Lavaojos', plural: 'lavaojos', articulo: 'el', prefijo: 'LAV',
    color: '#0891B2', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'clase', etiqueta: 'Clase', tipo: 'opcion',
        opciones: ['Fijo a la red', 'Portátil con solución', 'Combinado con ducha'] },
      { clave: 'caducidad_solucion', etiqueta: 'Caducidad de la solución', tipo: 'fecha', ejemplo: '15/06/2027',
        ayuda: 'Solo en los portátiles. El fijo va a la red y no tiene solución.' },
    ],
  },
  {
    id: 'ducha', nombre: 'Ducha de emergencia', plural: 'duchas', articulo: 'la', prefijo: 'DUC',
    color: '#0284C7', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'accionamiento', etiqueta: 'Accionamiento', tipo: 'opcion',
        opciones: ['Cadena', 'Palanca', 'Pedal'],
        ayuda: 'Cómo se abre. Importa porque alguien con los ojos cerrados tiene que encontrarlo a tientas.' },
    ],
  },
  {
    id: 'alarma', nombre: 'Alarma', plural: 'alarmas', articulo: 'la', prefijo: 'ALA',
    color: '#EA580C', vencimiento: null, periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'clase', etiqueta: 'Clase', tipo: 'opcion',
        opciones: ['Sonora', 'Sonora y luminosa', 'Pulsador manual',
                   'Detector de humo', 'Campana o silbato'] },
      { clave: 'alimentacion', etiqueta: 'Alimentación', tipo: 'opcion',
        opciones: ['Red eléctrica', 'Batería', 'Red con respaldo de batería', 'Manual'],
        ayuda: 'Una alarma que solo funciona con la red no suena cuando el '
             + 'incendio tumbó la luz.' },
    ],
  },
  {
    id: 'kit_derrame', nombre: 'Kit de derrame', plural: 'kits de derrame', articulo: 'el', prefijo: 'KIT',
    color: '#CA8A04', vencimiento: null, periodicidadSugerida: 'trimestral',
    campos: [
      { clave: 'para', etiqueta: '¿Para qué sustancia?', tipo: 'texto', ejemplo: 'Agroquímicos',
        ayuda: 'Agroquímicos, combustible, aceite. El absorbente no es el mismo '
             + 'para todo.' },
      { clave: 'contenido', etiqueta: 'Contenido de referencia', tipo: 'texto',
        ejemplo: 'Absorbente, pala, bolsa roja, guantes',
        ayuda: 'Contra qué lista se revisa que esté completo.' },
    ],
  },
  {
    id: 'senalizacion', nombre: 'Señalización', plural: 'señales', articulo: 'la', prefijo: 'SEN',
    color: '#7C3AED', vencimiento: null, periodicidadSugerida: 'semestral',
    campos: [
      { clave: 'clase', etiqueta: 'Clase de señal', tipo: 'opcion',
        ayuda: 'Qué dice la señal.',
        opciones: ['Ruta de evacuación', 'Salida de emergencia', 'Punto de encuentro',
                   'Ubicación de extintor', 'Ubicación de botiquín', 'Prohibición',
                   'Obligación', 'Advertencia'] },
      { clave: 'fotoluminiscente', etiqueta: '¿Fotoluminiscente?', tipo: 'opcion',
        opciones: ['Sí', 'No'],
        ayuda: 'Se ve en oscuridad. En rutas de evacuación es lo que se exige.' },
      // Los dos datos que pide la hoja de inspección del formato AVC-FR23.
      { clave: 'tipo_senal', etiqueta: 'Tipo de señal', tipo: 'opcion',
        ayuda: 'El que va marcado con X en el formato de inspección.',
        opciones: ['Prohibición', 'Obligación', 'Advertencia', 'Informativa'] },
      { clave: 'cantidad', etiqueta: 'Cantidad', tipo: 'numero',
        ayuda: 'Cuántas señales iguales hay en ese punto.', ejemplo: '2' },
    ],
  },
  {
    id: 'dea', nombre: 'Desfibrilador (DEA)', plural: 'desfibriladores', articulo: 'el', prefijo: 'DEA',
    color: '#BE123C', vencimiento: 'Vencimiento de parches o batería',
    periodicidadSugerida: 'mensual',
    campos: [
      { clave: 'marca', etiqueta: 'Marca y modelo', tipo: 'texto',
        ejemplo: 'Zoll AED Plus',
        ayuda: 'Los parches y la batería son por marca: sin esto no se sabe cuál repuesto pedir.' },
      { clave: 'vence_parches', etiqueta: 'Vencimiento de los parches', tipo: 'fecha',
        ejemplo: '15/06/2027',
        ayuda: 'Un parche vencido no pega y el aparato no descarga.' },
      { clave: 'vence_bateria', etiqueta: 'Vencimiento de la batería', tipo: 'fecha',
        ejemplo: '15/06/2028',
        ayuda: 'Se vence aunque nunca se haya usado el aparato.' },
    ],
  },
]

/** «del extintor», «de la camilla». */
export const deDe = (t: DefinicionTipo) =>
  (t.articulo === 'la' ? 'de la ' : 'del ') + t.nombre.toLowerCase()

export const tipoDe = (id: string): DefinicionTipo =>
  TIPOS.find(t => t.id === id) ?? TIPOS[0]

// ─── Periodicidad ─────────────────────────────────────────────────────────
// Las mismas opciones que trae el formato AVC-FR20 en su esquina, más la
// anual y la de los que no se inspeccionan con calendario.

export type Periodicidad =
  | 'mensual' | 'bimensual' | 'trimestral' | 'semestral' | 'anual' | 'ninguna'

export interface DefinicionPeriodo {
  id: Periodicidad
  nombre: string
  /** Cuántos meses pasan entre una inspección y la siguiente. */
  meses: number | null
}

export const PERIODICIDADES: DefinicionPeriodo[] = [
  { id: 'mensual',    nombre: 'Mensual',    meses: 1 },
  { id: 'bimensual',  nombre: 'Bimensual',  meses: 2 },
  { id: 'trimestral', nombre: 'Trimestral', meses: 3 },
  { id: 'semestral',  nombre: 'Semestral',  meses: 6 },
  { id: 'anual',      nombre: 'Anual',      meses: 12 },
  { id: 'ninguna',    nombre: 'Sin programar', meses: null },
]

export const periodicidadDe = (id: string): DefinicionPeriodo =>
  PERIODICIDADES.find(p => p.id === id) ?? PERIODICIDADES[0]

/**
 * Cuándo toca la próxima inspección, contando desde la última.
 * Sin última inspección toca ya: un recurso que nunca se ha revisado está
 * vencido, no al día.
 */
export function proximaInspeccion(
  periodicidad: string, ultima: string | null
): string | null {
  const meses = periodicidadDe(periodicidad).meses
  if (meses === null) return null
  if (!ultima) return null
  const d = new Date(ultima + 'T12:00:00')
  if (isNaN(d.getTime())) return null
  d.setMonth(d.getMonth() + meses)
  return d.toISOString().slice(0, 10)
}

// ─── Estado del recurso ───────────────────────────────────────────────────

export type EstadoRecurso = 'activo' | 'mantenimiento' | 'fuera_servicio' | 'baja'

export const ESTADOS: { id: EstadoRecurso; nombre: string; color: string; ayuda: string }[] = [
  { id: 'activo', nombre: 'Activo', color: '#10B981',
    ayuda: 'Está en su sitio y sirve. Entra en el programa de inspecciones.' },
  { id: 'mantenimiento', nombre: 'En mantenimiento', color: '#F59E0B',
    ayuda: 'Salió del sitio por recarga o arreglo. No se inspecciona mientras '
         + 'esté afuera, pero sigue siendo suyo.' },
  { id: 'fuera_servicio', nombre: 'Fuera de servicio', color: '#EF4444',
    ayuda: 'Está en el sitio pero no sirve. Es un hallazgo, no un recurso: '
         + 'cuenta como faltante en la cobertura de la finca.' },
  { id: 'baja', nombre: 'Dado de baja', color: '#6B7280',
    ayuda: 'Ya no existe. Se conserva para el histórico y no se cuenta en nada.' },
]

export const estadoDe = (id: string) =>
  ESTADOS.find(e => e.id === id) ?? ESTADOS[0]

/** ¿Este recurso entra en el programa de inspecciones? */
export const seInspecciona = (estado: string, periodicidad: string) =>
  estado === 'activo' && periodicidadDe(periodicidad).meses !== null

// ─── Los registros ────────────────────────────────────────────────────────

export interface Sitio {
  id: string
  company_id?: string
  finca_id: string | null
  nombre: string
  descripcion: string | null
  responsable_id: string | null
  activo: boolean
  created_at?: string
  /** Puestos por la consulta, no almacenados. */
  finca_nombre?: string | null
  responsable_nombre?: string | null
  recursos?: number
}

export interface Recurso {
  id: string
  company_id?: string
  sitio_id: string | null
  codigo: string
  tipo: TipoRecurso
  ubicacion: string | null
  estado: EstadoRecurso
  cantidad: number
  /** La fecha que el tipo llama `vencimiento`. */
  vence_at: string | null
  foto: string | null
  datos: Record<string, any>
  periodicidad: Periodicidad
  observaciones: string | null
  created_at?: string
  updated_at?: string
  /** Puestos por la consulta. */
  sitio_nombre?: string | null
  finca_id?: string | null
  finca_nombre?: string | null
}

/**
 * ¿Está vencido, o por vencerse? Mide contra hoy y con un aviso de 30 días:
 * un extintor cuya recarga vence la semana entrante ya hay que mandarlo, no
 * el día que se venza.
 */
export const DIAS_DE_AVISO = 30

export type Vigencia = 'vencido' | 'por_vencer' | 'al_dia' | 'sin_fecha'

export function vigenciaDe(vence: string | null | undefined): Vigencia {
  if (!vence) return 'sin_fecha'
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const d = new Date(vence + 'T12:00:00')
  if (isNaN(d.getTime())) return 'sin_fecha'
  const dias = Math.round((d.getTime() - hoy.getTime()) / 86400000)
  if (dias < 0) return 'vencido'
  if (dias <= DIAS_DE_AVISO) return 'por_vencer'
  return 'al_dia'
}

/** El código que sigue para un tipo, mirando los que ya existen. */
export function codigoSiguiente(tipo: string, codigosUsados: string[]): string {
  const pre = tipoDe(tipo).prefijo
  let tope = 0
  for (const c of codigosUsados) {
    const m = /^([A-Z]{3})-(\d+)$/.exec(String(c).trim().toUpperCase())
    if (m && m[1] === pre) tope = Math.max(tope, parseInt(m[2], 10))
  }
  return `${pre}-${String(tope + 1).padStart(3, '0')}`
}

/** Normaliza para comparar nombres escritos a mano. */
export function normaliza(s: string): string {
  return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .trim().toUpperCase().replace(/\s+/g, ' ')
}

// ─── Las columnas de la carga masiva ──────────────────────────────────────
// Un solo orden para el pegado desde Excel y para la plantilla que se baja.
// Si cada uno tuviera el suyo, el día que se agregue un campo la plantilla
// diría una cosa y el pegado entendería otra, y la carga entraría corrida
// sin que nadie se dé cuenta.

export interface ColumnaCarga {
  clave: string
  titulo: string
  /** Dónde va a parar: campo del recurso o campo propio del tipo. */
  donde: 'recurso' | 'datos'
  tipo: 'texto' | 'numero' | 'fecha' | 'opcion'
  opciones?: string[]
  /** Qué escribir ahí, para la fila de ejemplo de la plantilla. */
  ejemplo?: string
  /** La instrucción que va en la nota de la celda del encabezado. */
  instruccion?: string
}

export function columnasDeCarga(tipo: string): ColumnaCarga[] {
  const def = tipoDe(tipo)
  const cols: ColumnaCarga[] = [
    {
      clave: 'codigo', titulo: 'Código', donde: 'recurso', tipo: 'texto',
      ejemplo: `${def.prefijo}-001`,
      instruccion: `La placa del recurso. Si la deja vacía, la plataforma asigna `
        + `${def.prefijo}-001 y los que sigan. No puede repetirse.`,
    },
    {
      clave: 'sitio', titulo: 'Sitio', donde: 'recurso', tipo: 'texto',
      ejemplo: 'Bodega de agroquímicos',
      instruccion: 'Escójalo de la lista. Tiene que existir ya en Emergencias › '
        + 'Sitios: una fila con un sitio que no existe no entra, porque el '
        + 'recurso quedaría sin lugar.',
    },
    {
      clave: 'ubicacion', titulo: 'Ubicación exacta', donde: 'recurso', tipo: 'texto',
      ejemplo: 'Pared norte, junto a la puerta',
      instruccion: 'Lo que le diría a alguien para que lo encuentre sin preguntar.',
    },
  ]
  if (def.vencimiento) {
    cols.push({
      clave: 'vence_at', titulo: def.vencimiento, donde: 'recurso', tipo: 'fecha',
      ejemplo: '15/06/2027',
      instruccion: 'Día/mes/año. La plataforma avisa 30 días antes y sigue '
        + 'avisando mientras siga vencida.',
    })
  }
  for (const c of def.campos) {
    cols.push({
      clave: c.clave,
      titulo: c.etiqueta + (c.unidad ? ` (${c.unidad})` : ''),
      donde: 'datos', tipo: c.tipo, opciones: c.opciones,
      ejemplo: c.ejemplo
        ?? (c.tipo === 'opcion' ? (c.opciones ?? [])[0]
          : c.tipo === 'fecha' ? '15/06/2027' : ''),
      instruccion: c.tipo === 'opcion'
        ? (c.ayuda ? c.ayuda + ' ' : '') + 'Solo valores de la lista.'
        : c.ayuda,
    })
  }
  return cols
}

/**
 * Los insumos del botiquín, cada uno con su cantidad y su fecha de vencimiento
 * («lo que haya ahora y hasta cuándo sirve»). Solo entran los insumos del
 * formato, y solo los que tengan cantidad o vencimiento.
 */
export function limpiarInsumosBotiquin(crudos: any, idsDelFormato: string[]): Record<string, { cantidad?: number; vence?: string }> | null {
  if (!crudos || typeof crudos !== 'object') return null
  const permitidos = new Set(idsDelFormato)
  const limpio: Record<string, { cantidad?: number; vence?: string }> = {}
  for (const [id, d] of Object.entries(crudos)) {
    if (!permitidos.has(id) || !d || typeof d !== 'object') continue
    const crudo: any = d
    const n = crudo.cantidad === undefined || crudo.cantidad === null || String(crudo.cantidad).trim() === ''
      ? NaN : Number(String(crudo.cantidad).replace(',', '.'))
    const vence = String(crudo.vence ?? '').trim().slice(0, 10)
    const entrada: { cantidad?: number; vence?: string } = {}
    if (!isNaN(n)) entrada.cantidad = n
    if (vence) entrada.vence = vence
    if (Object.keys(entrada).length) limpio[id] = entrada
  }
  return Object.keys(limpio).length ? limpio : null
}

/** Lo que lleva cada punto de emergencia de un reservorio. */
export const EQUIPO_POR_PUNTO = [
  { id: 'aro_salvavidas', titulo: 'Aro salvavidas' },
  { id: 'cuerda_30m', titulo: 'Cuerda de 30 metros' },
  { id: 'chaleco', titulo: 'Chaleco' },
  { id: 'pertiga_rescate', titulo: 'Pertiga de rescate' },
] as const

/**
 * Cuántos puntos de emergencia tiene el reservorio y cuánto equipo lleva cada uno.
 * Solo entran números válidos; lo que se deje en blanco no se guarda.
 */
export function limpiarPuntosReservorio(crudos: any): { puntos_emergencia?: number; equipo_por_punto?: Record<string, number> } {
  const out: { puntos_emergencia?: number; equipo_por_punto?: Record<string, number> } = {}
  const pts = crudos?.puntos_emergencia
  if (pts !== undefined && pts !== null && String(pts).trim() !== '') {
    const n = Number(String(pts).replace(',', '.'))
    if (Number.isFinite(n) && n >= 0) out.puntos_emergencia = Math.floor(n)
  }
  const equipo: Record<string, number> = {}
  for (const e of EQUIPO_POR_PUNTO) {
    const v = crudos?.equipo_por_punto?.[e.id]
    if (v === undefined || v === null || String(v).trim() === '') continue
    const n = Number(String(v).replace(',', '.'))
    if (Number.isFinite(n) && n >= 0) equipo[e.id] = n
  }
  if (Object.keys(equipo).length) out.equipo_por_punto = equipo
  return out
}
