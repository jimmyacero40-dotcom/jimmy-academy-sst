/**
 * Radar: las acciones de mejora, vengan de donde vengan.
 *
 * Una acción es algo que hay que hacer y que alguien tiene que responder. Da
 * igual si nació de un reporte de acto inseguro, de una inspección o de la
 * matriz: lo que a gerencia le importa es qué está pendiente, desde cuándo, de
 * quién es y en qué va.
 *
 * Aquí viven las reglas comunes —cómo se llama cada estado, cuándo algo está
 * vencido, cuánto lleva esperando— para que el tablero, el PDF y el API digan
 * lo mismo.
 */

export type EstadoAccion = 'abierta' | 'en_gestion' | 'ejecutada' | 'cerrada'
export type Prioridad = 'alta' | 'media' | 'baja'
export type Fuente = 'reportal' | 'manual'

export interface AccionRadar {
  id: string
  fuente: Fuente
  /** Para abrir el reporte original cuando viene de RePortal. */
  reporte_id?: string | null
  codigo: string | null
  titulo: string
  descripcion?: string | null
  origen: string
  origen_detalle?: string | null
  area: string | null
  lugar?: string | null
  prioridad: Prioridad
  fecha_deteccion: string
  fecha_compromiso: string | null
  responsable_id: string | null
  responsable_nombre: string | null
  estado: EstadoAccion
  gestion?: string | null
  fecha_cierre?: string | null
}

export const ORIGENES: { id: string; label: string }[] = [
  { id: 'reportal',     label: 'Reporte de acto, condición o sugerencia' },
  { id: 'inspeccion',   label: 'Inspección planeada' },
  { id: 'auditoria',    label: 'Auditoría' },
  { id: 'copasst',      label: 'COPASST' },
  { id: 'accidente',    label: 'Investigación de accidente o incidente' },
  { id: 'matriz',       label: 'Matriz de mejoras' },
  { id: 'capacitacion', label: 'Capacitación o simulacro' },
  { id: 'otro',         label: 'Otro' },
]

export const NOMBRE_ORIGEN = (id: string) =>
  ORIGENES.find(o => o.id === id)?.label ?? 'Otro'

export const ESTADOS: Record<EstadoAccion, { label: string; color: string }> = {
  abierta:    { label: 'Sin empezar', color: '#EF4444' },
  en_gestion: { label: 'En gestión',  color: '#F59E0B' },
  ejecutada:  { label: 'Ejecutada',   color: '#6366F1' },
  cerrada:    { label: 'Cerrada',     color: '#10B981' },
}

export const PRIORIDADES: Record<Prioridad, { label: string; color: string }> = {
  alta:  { label: 'Alta',  color: '#EF4444' },
  media: { label: 'Media', color: '#F59E0B' },
  baja:  { label: 'Baja',  color: '#64748B' },
}

/** Hoy en Colombia, 'YYYY-MM-DD'. */
export function hoyCol(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function aDias(fecha: string): number {
  const d = new Date(fecha.length <= 10 ? fecha + 'T12:00:00' : fecha)
  return Math.floor(d.getTime() / 86400000)
}

/** Cuántos días lleva abierta. Si ya cerró, cuántos tardó. */
export function diasAbierta(a: AccionRadar): number {
  const hasta = a.estado === 'cerrada' && a.fecha_cierre ? a.fecha_cierre : hoyCol()
  return Math.max(0, aDias(hasta) - aDias(a.fecha_deteccion))
}

/**
 * Vencida es haberse pasado de la fecha comprometida sin cerrar.
 *
 * Sin fecha comprometida no se puede decir que algo esté vencido —no había
 * plazo—, pero tampoco se puede dejar pasar: eso se cuenta aparte, como
 * «sin plazo», que es su propio problema.
 */
export function estaVencida(a: AccionRadar): boolean {
  if (a.estado === 'cerrada' || !a.fecha_compromiso) return false
  return aDias(a.fecha_compromiso) < aDias(hoyCol())
}

export function diasDeVencida(a: AccionRadar): number {
  if (!estaVencida(a) || !a.fecha_compromiso) return 0
  return aDias(hoyCol()) - aDias(a.fecha_compromiso)
}

/** Vence dentro de los próximos siete días. */
export function venceEstaSemana(a: AccionRadar): boolean {
  if (a.estado === 'cerrada' || !a.fecha_compromiso || estaVencida(a)) return false
  return aDias(a.fecha_compromiso) - aDias(hoyCol()) <= 7
}

/** Los tramos de antigüedad con los que se lee el envejecimiento. */
export const TRAMOS: { label: string; min: number; max: number }[] = [
  { label: '0 a 15 días',   min: 0,  max: 15 },
  { label: '16 a 30 días',  min: 16, max: 30 },
  { label: '31 a 60 días',  min: 31, max: 60 },
  { label: 'Más de 60 días', min: 61, max: Infinity },
]

export function tramoDe(dias: number): string {
  return (TRAMOS.find(t => dias >= t.min && dias <= t.max) ?? TRAMOS[TRAMOS.length - 1]).label
}

/** Cómo se traduce el estado de un reporte de RePortal al del Radar. */
export function estadoDesdeReporte(estado: string | null | undefined, ejecutado: boolean): EstadoAccion {
  if (estado === 'cerrado') return 'cerrada'
  if (ejecutado) return 'ejecutada'
  if (estado === 'en_gestion') return 'en_gestion'
  return 'abierta'
}
