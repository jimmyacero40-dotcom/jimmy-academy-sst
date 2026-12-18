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
  divulgada: { label: 'Divulgada (sin firma)', color: '#8B5CF6' },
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

export type Vigencia = 'vigente' | 'por_vencer' | 'vencido' | 'sin_examen' | 'reemplazado'

export const VIGENCIA: Record<Vigencia, { label: string; color: string }> = {
  vigente: { label: 'Vigente', color: '#10B981' },
  por_vencer: { label: 'Por vencer', color: '#F59E0B' },
  vencido: { label: 'Vencido', color: '#EF4444' },
  sin_examen: { label: 'Sin examen', color: '#64748B' },
  reemplazado: { label: 'Reemplazado', color: '#6366F1' },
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
export function proximoExamen(
  fechaRealizado: string | null | undefined,
  vence: string | null | undefined,
  meses: number = MESES_POR_DEFECTO,
): string | null {
  if (vence) return vence.slice(0, 10)
  if (fechaRealizado) return sumarMesesISO(fechaRealizado, meses)
  return null
}

/** 2026-12-16 → 16/12/2026, como se escribe en el Excel. */
export function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export type NivelAlerta = 'vencido' | 'programar' | 'proximo' | 'vigente' | 'sin_fecha' | 'reemplazado'

export interface Alerta { dias: number | null; nivel: NivelAlerta; texto: string }

/**
 * Cada examen que llega reemplaza al anterior de la misma persona: el de
 * ingreso lo reemplaza el periódico, y el periódico el siguiente. Desde el día
 * en que llega el nuevo, el viejo ya no puede estar vencido ni vigente: su
 * contador se detiene ahí. Devuelve, por id del examen, la fecha del examen
 * que lo reemplaza. Los de tipo «otro» (por ejemplo una audiometría) son
 * exámenes aparte: solo se reemplazan entre ellos cuando tienen el mismo nombre.
 */
export interface ExamenParaReemplazo {
  id: string
  user_id?: string
  tipo: string
  nombre?: string | null
  estado: string
  fecha_realizado: string | null
}

export function reemplazosDeExamenes(examenes: ExamenParaReemplazo[]): Map<string, string> {
  const grupos = new Map<string, ExamenParaReemplazo[]>()
  for (const e of examenes) {
    if (e.estado !== 'realizado' || !e.fecha_realizado) continue
    const familia = e.tipo === 'otro' ? `otro:${(e.nombre ?? '').trim().toLowerCase()}` : 'general'
    const clave = `${e.user_id ?? ''}|${familia}`
    if (!grupos.has(clave)) grupos.set(clave, [])
    grupos.get(clave)!.push(e)
  }
  const reemplazos = new Map<string, string>()
  for (const g of grupos.values()) {
    g.sort((a, b) => a.fecha_realizado!.slice(0, 10).localeCompare(b.fecha_realizado!.slice(0, 10)))
    for (let i = 0; i < g.length - 1; i++) {
      const viejo = g[i].fecha_realizado!.slice(0, 10)
      const nuevo = g[i + 1].fecha_realizado!.slice(0, 10)
      if (nuevo > viejo) reemplazos.set(g[i].id, nuevo)
    }
  }
  return reemplazos
}

/**
 * La misma regla que la columna ALERTA de la matriz: vencido, programar ya
 * (30 días o menos), próximo (60 días o menos) o vigente. El texto es el mismo.
 * Si el examen ya fue reemplazado, no vence: queda congelado el día del reemplazo.
 */
export function alertaExamen(proximo: string | null, hoy: string = hoyBogota(), reemplazadoEl: string | null = null): Alerta {
  if (!proximo) return { dias: null, nivel: 'sin_fecha', texto: '' }
  if (reemplazadoEl) {
    return {
      dias: diasEntre(reemplazadoEl, proximo),
      nivel: 'reemplazado',
      texto: `REEMPLAZADO el ${ddmmyyyy(reemplazadoEl)} por el examen nuevo`,
    }
  }
  const dias = diasEntre(hoy, proximo)
  if (dias < 0) return { dias, nivel: 'vencido', texto: `VENCIDO hace ${Math.abs(dias)} días (venció ${ddmmyyyy(proximo)})` }
  if (dias <= DIAS_PROGRAMAR) return { dias, nivel: 'programar', texto: `PROGRAMAR YA - vence ${ddmmyyyy(proximo)}` }
  if (dias <= DIAS_AVISO) return { dias, nivel: 'proximo', texto: `Próximo examen ${ddmmyyyy(proximo)} (${dias} días)` }
  return { dias, nivel: 'vigente', texto: `Vigente hasta ${ddmmyyyy(proximo)}` }
}

/** Vigencia para las tarjetas de resumen, a partir de la misma alerta. */
export function vigencia(vence: string | null | undefined, hoy: string = hoyBogota(), reemplazadoEl: string | null = null): Vigencia {
  const nivel = alertaExamen(vence ?? null, hoy, reemplazadoEl).nivel
  if (nivel === 'reemplazado') return 'reemplazado'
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


/* ── Profesiograma ─────────────────────────────────────────────────────────
 * Cada cargo tiene su lista de exámenes por bloque. Las claves son las que
 * guarda la tabla salud_cargo_examenes; si se agrega un examen nuevo, va aquí
 * con su etiqueta para que aparezca en la pantalla. */

export const BLOQUES_CARGO: { id: string; label: string; corto: string }[] = [
  { id: 'ingreso', label: 'Ingreso (preingreso)', corto: 'Ingreso' },
  { id: 'periodico', label: 'Periódico', corto: 'Periódico' },
  { id: 'cambio_ocupacion', label: 'Cambio de ocupación', corto: 'Cambio' },
  { id: 'reintegro', label: 'Reintegro o posincapacidad', corto: 'Reintegro' },
  { id: 'egreso', label: 'Egreso', corto: 'Egreso' },
]

export const EXAMENES_CARGO: { id: string; label: string; grupo: 'evaluacion' | 'enfasis' | 'complementario' }[] = [
  { id: 'evaluacion_medica', label: 'Evaluación médica', grupo: 'evaluacion' },
  { id: 'enfasis_osteomuscular', label: 'Énfasis osteomuscular', grupo: 'enfasis' },
  { id: 'enfasis_cardiovascular', label: 'Énfasis cardiovascular', grupo: 'enfasis' },
  { id: 'enfasis_manipulacion_alimentos', label: 'Énfasis manipulación de alimentos', grupo: 'enfasis' },
  { id: 'enfasis_alturas', label: 'Énfasis alturas', grupo: 'enfasis' },
  { id: 'visiometria', label: 'Visiometría', grupo: 'complementario' },
  { id: 'optometria', label: 'Optometría', grupo: 'complementario' },
  { id: 'audiometria', label: 'Audiometría', grupo: 'complementario' },
  { id: 'espirometria', label: 'Espirometría', grupo: 'complementario' },
  { id: 'colinesterasa', label: 'Colinesterasa', grupo: 'complementario' },
  { id: 'glicemia', label: 'Glicemia', grupo: 'complementario' },
  { id: 'perfil_lipidico', label: 'Perfil lipídico', grupo: 'complementario' },
  { id: 'koh_frotis_coprologico', label: 'KOH uñas, frotis faríngeo, coprológico', grupo: 'complementario' },
  { id: 'ekg', label: 'EKG (mayores de 45 años)', grupo: 'complementario' },
  { id: 'test_psicologico', label: 'Test psicológico', grupo: 'complementario' },
  { id: 'psicosensometrica', label: 'Prueba psicosensométrica', grupo: 'complementario' },
]

export const ETIQUETA_EXAMEN_CARGO = Object.fromEntries(EXAMENES_CARGO.map(e => [e.id, e.label]))

/**
 * Las acciones que SST toma con el resultado de un examen. Cada una aplica una
 * regla: si implica comunicar con firma, marca «requiere firma»; si es sin firma,
 * la desmarca. `null` no cambia la casilla. `alias` son textos que ya están en
 * la matriz del Excel y se reconocen como esta misma acción.
 */
export const ACCIONES_EXAMEN: { id: string; etiqueta: string; requiereFirma: boolean | null; alias?: string[] }[] = [
  {
    id: 'sin_accion',
    etiqueta: 'Sin acción especial: no requiere comunicar; se refuerza en capacitaciones',
    requiereFirma: false,
    alias: ['Sin observación especial, no requiere comunicar, se refuerza en capacitaciones indicaciones ocupacionales'],
  },
  {
    id: 'comunicar_firma',
    etiqueta: 'Comunicar resultados al trabajador, con firma',
    requiereFirma: true,
    alias: ['Se notifica sobre resultado del examen para que el colaborador haga el respectivo seguimiento', 'Se notifica sobre resultado del examen para que el colaborador haga el respectivo segumiento'],
  },
  {
    id: 'comunicar_copia',
    etiqueta: 'Comunicar resultados y entregar copia de las órdenes médicas al trabajador (debe pasar por SST a reclamarlas)',
    requiereFirma: true,
    alias: ['Comunicar resultados y entregar copia de las órdenes médicas al trabajador, sin firma'],
  },
  {
    id: 'remitir_eps',
    etiqueta: 'Remitir a la EPS o ARL para tratamiento y seguimiento',
    requiereFirma: null,
  },
  {
    id: 'valoracion_especialista',
    etiqueta: 'Programar valoración con especialista',
    requiereFirma: null,
  },
  {
    id: 'restriccion_puesto',
    etiqueta: 'Restricción o reubicación del puesto: informar a jefe de área y a talento humano, con firma',
    requiereFirma: true,
  },
  {
    id: 'otra',
    etiqueta: 'Otra (escribir)',
    requiereFirma: null,
  },
]

/** A qué acción corresponde un texto guardado: la de la lista, o «otra» con su texto. */
export function idDeAccion(texto: string | null | undefined): string {
  const t = (texto ?? '').trim()
  if (!t) return ''
  const hallada = ACCIONES_EXAMEN.find(a => a.id !== 'otra' && (a.etiqueta === t || (a.alias ?? []).includes(t)))
  return hallada?.id ?? 'otra'
}
