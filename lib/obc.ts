// ─── Observación basada en el comportamiento (AVC-FR32) ──────────────────
// La hoja se copia del Excel original, celda por celda: sus textos, sus
// combinaciones y sus colores salen de lib/obc-formato.json, que se leyó del
// archivo con exceljs. Aquí solo están las reglas que la hoja no dice con
// palabras: qué puntaje da cada nivel y qué casillas son opciones.
// ─────────────────────────────────────────────────────────────────────────

/** Los seis grupos de comportamiento. Cada uno se califica una sola vez, con 0, 1 o 2. */
export const CATEGORIAS: { nombre: string; aspectos: string[] }[] = [
  { nombre: 'Uso de EPPs', aspectos: [
    'Utiliza todos los EPP requeridos para la tarea',
    'Los usa durante toda la actividad',
    'Los tiene correctamente ajustados',
    'Los mantiene en condiciones adecuadas',
  ] },
  { nombre: 'Postura y manejo de cargas', aspectos: [
    'Mantiene posturas ergonómicas',
    'Realiza levantamiento seguro de cargas',
    'Evita sobreesfuerzos y movimientos bruscos',
    'Utiliza ayudas mecánicas cuando aplica',
  ] },
  { nombre: 'Uso de herramientas y equipos', aspectos: [
    'Usa la herramienta adecuada para la tarea',
    'No improvisa ni fuerza equipos',
    'Mantiene protecciones y dispositivos de seguridad',
    'Opera conforme a las instrucciones básicas',
  ] },
  { nombre: 'Cumplimiento de procedimientos', aspectos: [
    'Sigue la secuencia definida',
    'Aplica instrucciones y permisos cuando corresponde',
    'Evita atajos',
    'Consulta cuando tiene dudas',
  ] },
  { nombre: 'Atención y autocuidado', aspectos: [
    'Está atento a la tarea',
    'Evita distracciones (celular, conversaciones ajenas)',
    'Mantiene orden durante la ejecución',
    'Se detiene ante condiciones inseguras',
  ] },
  { nombre: 'Comunicación y trabajo en equipo', aspectos: [
    'Se comunica de forma clara y oportuna',
    'Coordina acciones con compañeros',
    'Respeta señales y advertencias',
    'Advierte riesgos a otros',
  ] },
]

export const TIPOS_ACTIVIDAD = [
  { id: 'operativa', nombre: 'OPERATIVA' },
  { id: 'administrativa', nombre: 'ADMINISTRATIVA' },
  { id: 'mantenimiento', nombre: 'MANTENIMIENTO' },
  { id: 'otra', nombre: 'OTRA:' },
] as const

export const INTERVENCIONES = [
  { id: 'refuerzo_positivo', nombre: 'Refuerzo positivo' },
  { id: 'correccion_sitio', nombre: 'Corrección en sitio' },
  { id: 'ajuste_tarea', nombre: 'Ajuste de la tarea' },
  { id: 'pausa_segura', nombre: 'Pausa segura' },
  { id: 'no_requiere', nombre: 'No requiere' },
] as const

export type TipoActividad = typeof TIPOS_ACTIVIDAD[number]['id']
export type Intervencion = typeof INTERVENCIONES[number]['id']
export type Puntaje = 0 | 1 | 2

/** El total va de 0 a 12: seis categorías de hasta 2 puntos. */
export const PUNTAJE_MAXIMO = 12

/** Los niveles del Excel: 10 a 12, 7 a 9 y 0 a 6. */
export function nivelDe(total: number): { id: 'adecuado' | 'oportunidad' | 'intervencion'; nombre: string } {
  if (total >= 10) return { id: 'adecuado', nombre: 'Comportamiento seguro adecuado' }
  if (total >= 7) return { id: 'oportunidad', nombre: 'Oportunidad de mejora' }
  return { id: 'intervencion', nombre: 'Requiere Intervención inmediata' }
}

export function totalDe(puntajes: (number | null | undefined)[]): number | null {
  if (puntajes.length !== CATEGORIAS.length) return null
  if (puntajes.some(p => p === null || p === undefined || p < 0 || p > 2)) return null
  return puntajes.reduce<number>((s, p) => s + (p as number), 0)
}

/** El código tal como lo escribe la matriz de inspecciones (AVC-FR32). */
export const CODIGO_OBC = 'AVC-FR32'
/** Donde se registra la observación (superadmin). */
export const RUTA_OBC = '/dashboard/observacion-comportamiento'
/** Lo que ve el trabajador de sus observaciones: su propio módulo. */
export const RUTA_ENFOQUE_SEGURO = '/dashboard/enfoque-seguro'

/** Los datos de una hoja, ya revisados. Los que están vacíos salen en blanco en el PDF. */
export interface ObservacionOBC {
  consecutivo: string
  fecha: string
  hora: string | null
  tipo_actividad: TipoActividad | null
  otra_actividad: string | null
  descripcion_actividad: string
  observado_nombre: string
  observado_cargo: string | null
  area_proceso: string | null
  lugar_exacto: string | null
  observador_nombre: string
  observador_cargo: string | null
  puntajes: (Puntaje | null)[]
  observaciones: string[]
  total: number | null
  nivel: string | null
  intervenciones: Intervencion[]
  mensaje_clave: string | null
  respuesta_compromiso: string | null
  firma_observador: string | null
  firma_observado: string | null
}

/** La hoja en blanco, para verla o imprimirla. */
export function hojaEnBlanco(): ObservacionOBC {
  return {
    consecutivo: '', fecha: '', hora: null, tipo_actividad: null, otra_actividad: null,
    descripcion_actividad: '', observado_nombre: '', observado_cargo: null, area_proceso: null,
    lugar_exacto: null, observador_nombre: '', observador_cargo: null,
    puntajes: CATEGORIAS.map(() => null), observaciones: CATEGORIAS.map(() => ''),
    total: null, nivel: null, intervenciones: [], mensaje_clave: null, respuesta_compromiso: null,
    firma_observador: null, firma_observado: null,
  }
}

/** Revisa lo que manda la pantalla. Devuelve el primer problema, o null si está bien. */
export function revisarObservacion(b: Record<string, any>): string | null {
  if (!b.descripcion_actividad?.trim()) return 'Describa la actividad que se observó'
  if (!b.observado_nombre?.trim()) return 'Escoja al trabajador observado'
  if (!b.fecha) return 'Indique la fecha de la observación'
  if (!b.observador_nombre?.trim()) return 'Indique quién observa'
  if (!Array.isArray(b.puntajes) || totalDe(b.puntajes) === null) {
    return 'Califique las seis categorías con 0, 1 o 2'
  }
  if (b.tipo_actividad === 'otra' && !b.otra_actividad?.trim()) return 'Escriba el tipo de actividad en «OTRA»'
  return null
}
