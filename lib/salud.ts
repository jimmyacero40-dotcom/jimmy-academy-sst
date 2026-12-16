/**
 * Salud ocupacional: lo que comparten la matriz del administrador, la pantalla
 * del trabajador y la API. Sin dependencias de servidor, para que sirva en los
 * dos lados.
 */

export const TIPOS_EXAMEN: { id: string; label: string }[] = [
  { id: 'ingreso', label: 'Ingreso' },
  { id: 'periodico', label: 'Periódico' },
  { id: 'retiro', label: 'Retiro' },
  { id: 'post_incapacidad', label: 'Post-incapacidad' },
  { id: 'reintegro', label: 'Reintegro' },
  { id: 'cambio_ocupacion', label: 'Cambio de ocupación' },
  { id: 'otro', label: 'Otro' },
]

export const CONCEPTOS: { id: string; label: string; color: string }[] = [
  { id: 'apto', label: 'Apto', color: '#10B981' },
  { id: 'apto_con_restricciones', label: 'Apto con restricciones', color: '#F59E0B' },
  { id: 'aplazado', label: 'Aplazado', color: '#8B5CF6' },
  { id: 'no_apto', label: 'No apto', color: '#EF4444' },
]

export const TIPOS_RECOMENDACION: { id: string; label: string }[] = [
  { id: 'restriccion', label: 'Restricción' },
  { id: 'recomendacion', label: 'Recomendación' },
  { id: 'remision', label: 'Remisión a especialista' },
  { id: 'seguimiento', label: 'Control de seguimiento' },
]

export const ESTADOS_RECOMENDACION: Record<string, { label: string; color: string }> = {
  borrador: { label: 'Borrador', color: '#94A3B8' },
  por_firmar: { label: 'Por firmar', color: '#F59E0B' },
  firmada: { label: 'Firmada', color: '#3B82F6' },
  cumplida: { label: 'Cumplida', color: '#10B981' },
  no_aplica: { label: 'No aplica', color: '#64748B' },
}

export const ESTADOS_CITA: Record<string, { label: string; color: string }> = {
  programada: { label: 'Programada', color: '#3B82F6' },
  asistio: { label: 'Asistí', color: '#10B981' },
  no_asistio: { label: 'No asistí', color: '#EF4444' },
  cancelada: { label: 'Cancelada', color: '#64748B' },
}

/** Con cuántos días de anticipación se avisa que un examen está por vencer. */
export const DIAS_AVISO = 60

export type Vigencia = 'vigente' | 'por_vencer' | 'vencido' | 'sin_examen'

export const VIGENCIA: Record<Vigencia, { label: string; color: string }> = {
  vigente: { label: 'Vigente', color: '#10B981' },
  por_vencer: { label: 'Por vencer', color: '#F59E0B' },
  vencido: { label: 'Vencido', color: '#EF4444' },
  sin_examen: { label: 'Sin examen', color: '#64748B' },
}

/** Hoy en Colombia como 'YYYY-MM-DD', sin que la zona horaria del navegador lo corra. */
export function hoyBogota(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Suma días a una fecha 'YYYY-MM-DD' y devuelve otra en el mismo formato. */
export function sumarDiasISO(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

/**
 * En qué estado está un examen según su vencimiento. Como las fechas van en
 * 'YYYY-MM-DD', comparar el texto da el orden correcto sin pasar por Date.
 */
export function vigencia(vence: string | null | undefined, hoy: string = hoyBogota()): Vigencia {
  if (!vence) return 'vigente'
  if (vence < hoy) return 'vencido'
  if (vence <= sumarDiasISO(hoy, DIAS_AVISO)) return 'por_vencer'
  return 'vigente'
}

/** 2026-12-16 → 16 dic 2026, sin el corrimiento de un día que da new Date(texto). */
export function fmtFecha(fecha: string | null | undefined): string {
  if (!fecha) return '—'
  const [y, m, d] = fecha.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return '—'
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Una fecha de timestamp (con hora) en formato corto, en hora de Colombia. */
export function fmtFechaHora(ts: string | null | undefined): string {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'America/Bogota',
  })
}

/** Lo que cabe en la firma del trabajador: imagen PNG o JPG, con un tamaño razonable. */
export const FIRMA_MAX_CARACTERES = 400000
export const esFirmaValida = (f: unknown): f is string =>
  typeof f === 'string' && /^data:image\/(png|jpe?g);base64,/.test(f) && f.length < FIRMA_MAX_CARACTERES
