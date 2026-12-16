/**
 * Salud ocupacional: lo que comparten la matriz del administrador, la pantalla
 * del trabajador, la API y el Excel. Sin dependencias de servidor, para que
 * sirva en los dos lados.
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

/** Periodicidad por defecto: el próximo examen es un año después si nadie escribe otro. */
export const MESES_POR_DEFECTO = 12
/** A partir de cuántos días se avisa «próximo» (la matriz del Excel usa 60). */
export const DIAS_AVISO = 60
/** Dentro de cuántos días es «programar ya» (la matriz del Excel usa 30). */
export const DIAS_PROGRAMAR = 30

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

const aUTC = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Días de `desde` a `hasta` (ambas 'YYYY-MM-DD'). Negativo si `hasta` ya pasó. */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUTC(hasta) - aUTC(desde)) / 86400000)
}

/** Suma días a una fecha 'YYYY-MM-DD' y devuelve otra en el mismo formato. */
export function sumarDiasISO(fecha: string, dias: number): string {
  return new Date(aUTC(fecha) + dias * 86400000).toISOString().slice(0, 10)
}

/** EDATE de Excel: mismo día del mes siguiente; si no existe (30 de febrero), el último día. */
export function sumarMesesISO(fecha: string, meses: number): string {
  const [y, m, d] = fecha.slice(0, 10).split('-').map(Number)
  const total = (m - 1) + meses
  const ny = y + Math.floor(total / 12)
  const nm = ((total % 12) + 12) % 12
  const ultimo = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  return new Date(Date.UTC(ny, nm, Math.min(d, ultimo))).toISOString().slice(0, 10)
}

/**
 * Cuándo toca el próximo examen: la fecha que escribió el médico, o si no hay,
 * la periodicidad por defecto sobre la fecha en que se hizo. Es lo mismo que
 * la columna PRÓXIMO EXAMEN del Excel.
 */
export function proximoExamen(fechaRealizado: string | null | undefined, vence: string | null | undefined): string | null {
  if (vence) return vence.slice(0, 10)
  if (fechaRealizado) return sumarMesesISO(fechaRealizado, MESES_POR_DEFECTO)
  return null
}

/** 2026-12-16 → 16/12/2026, como se escribe en el Excel. */
export function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export type NivelAlerta = 'vencido' | 'programar' | 'proximo' | 'vigente' | 'sin_fecha'

export interface Alerta { dias: number | null; nivel: NivelAlerta; texto: string }

/**
 * La misma regla que la columna ALERTA de la matriz: vencido, programar ya
 * (30 días o menos), próximo (60 días o menos) o vigente. El texto es el mismo.
 */
export function alertaExamen(proximo: string | null, hoy: string = hoyBogota()): Alerta {
  if (!proximo) return { dias: null, nivel: 'sin_fecha', texto: '' }
  const dias = diasEntre(hoy, proximo)
  if (dias < 0) return { dias, nivel: 'vencido', texto: `VENCIDO hace ${Math.abs(dias)} días (venció ${ddmmyyyy(proximo)})` }
  if (dias <= DIAS_PROGRAMAR) return { dias, nivel: 'programar', texto: `PROGRAMAR YA - vence ${ddmmyyyy(proximo)}` }
  if (dias <= DIAS_AVISO) return { dias, nivel: 'proximo', texto: `Próximo examen ${ddmmyyyy(proximo)} (${dias} días)` }
  return { dias, nivel: 'vigente', texto: `Vigente hasta ${ddmmyyyy(proximo)}` }
}

/** Vigencia para las tarjetas de resumen, a partir de la misma alerta. */
export function vigencia(vence: string | null | undefined, hoy: string = hoyBogota()): Vigencia {
  const nivel = alertaExamen(vence ?? null, hoy).nivel
  if (nivel === 'vencido') return 'vencido'
  if (nivel === 'programar' || nivel === 'proximo') return 'por_vencer'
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
