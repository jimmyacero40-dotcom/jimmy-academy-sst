/**
 * Las reglas de quien gestiona una tarea de la Matriz de Mejoras.
 *
 * Valen para toda cuenta que gestione tareas —mantenimiento, el jefe de
 * campo, gerencia—, no solo para mantenimiento: la pantalla es la misma y
 * las reglas también.
 *
 * Están aquí y no dentro de la ruta porque la pantalla necesita las mismas
 * respuestas para saber qué mostrar. Si la regla viviera solo en el servidor,
 * la pantalla ofrecería botones que el servidor después rechaza.
 */

/** Cuántas veces puede mover la fecha quien gestiona, una vez puesta. */
export const CAMBIOS_PERMITIDOS = 1

/** Cuántos días antes de la fecha una tarea ya pide atención. */
export const DIAS_POR_VENCER = 7

/** Hoy en Colombia, como fecha suelta. */
export const hoy = () => new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10)

/** Cuántos días faltan (o sobran, en negativo) para una fecha. */
export function diasPara(fecha: string | null | undefined): number | null {
  if (!fecha) return null
  const f = Date.parse(String(fecha).slice(0, 10) + 'T12:00:00')
  const h = Date.parse(hoy() + 'T12:00:00')
  return isNaN(f) ? null : Math.round((f - h) / 864e5)
}

export const estaAbierta = (estado: string | null | undefined) =>
  String(estado ?? '').toUpperCase() !== 'CERRADA'

/**
 * Si una tarea es crítica.
 *
 * No es solo la prioridad escrita: una tarea de prioridad media que lleva
 * tres semanas vencida es más urgente que una alta que vence el mes entrante.
 * Crítica es lo que hay que mirar hoy.
 */
export function esCritica(t: {
  estado?: string | null; prioridad?: string | null; fecha_compromiso?: string | null
}): boolean {
  if (!estaAbierta(t.estado)) return false
  const alta = /^(ALTA|CRITIC|CRÍTIC|URGENTE)/i.test(String(t.prioridad ?? ''))
  const dias = diasPara(t.fecha_compromiso)
  if (dias !== null && dias < 0) return true          // vencida, sea cual sea
  if (alta && (dias === null || dias <= DIAS_POR_VENCER)) return true
  return false
}

export type EstadoFecha = 'sin_fecha' | 'vencida' | 'por_vencer' | 'a_tiempo'

export function estadoDeFecha(t: {
  estado?: string | null; fecha_compromiso?: string | null
}): EstadoFecha {
  if (!t.fecha_compromiso) return 'sin_fecha'
  if (!estaAbierta(t.estado)) return 'a_tiempo'
  const dias = diasPara(t.fecha_compromiso)
  if (dias === null) return 'sin_fecha'
  if (dias < 0) return 'vencida'
  if (dias <= DIAS_POR_VENCER) return 'por_vencer'
  return 'a_tiempo'
}

export interface Indicadores {
  abiertas: number
  criticas: number
  vencidas: number
  porVencer: number
  sinFecha: number
  enProceso: number
  cerradas: number
  /** Cumplimiento: de las que ya vencieron, cuántas se cerraron a tiempo. */
  aTiempo: number | null
}

export function indicadores(tareas: {
  estado?: string | null; prioridad?: string | null
  fecha_compromiso?: string | null; fecha_ejecucion?: string | null
}[]): Indicadores {
  const abiertas = tareas.filter(t => estaAbierta(t.estado))
  // De las cerradas con fecha de compromiso, cuántas se ejecutaron antes.
  const juzgables = tareas.filter(t =>
    !estaAbierta(t.estado) && t.fecha_compromiso && t.fecha_ejecucion)
  const cumplidas = juzgables.filter(t =>
    String(t.fecha_ejecucion).slice(0, 10) <= String(t.fecha_compromiso).slice(0, 10))
  return {
    abiertas: abiertas.length,
    criticas: abiertas.filter(esCritica).length,
    vencidas: abiertas.filter(t => estadoDeFecha(t) === 'vencida').length,
    porVencer: abiertas.filter(t => estadoDeFecha(t) === 'por_vencer').length,
    sinFecha: abiertas.filter(t => !t.fecha_compromiso).length,
    enProceso: tareas.filter(t => String(t.estado ?? '').toUpperCase() === 'EN PROCESO').length,
    cerradas: tareas.filter(t => !estaAbierta(t.estado)).length,
    aTiempo: juzgables.length
      ? Math.round((cumplidas.length / juzgables.length) * 100)
      : null,
  }
}

/** Un renglón del rastro de la fecha. */
export interface CambioDeFecha {
  fecha: string
  anterior: string | null
  por: string
  por_id: string | null
  at: string
  motivo: string | null
}

export interface Derivacion {
  de: string
  a: string
  a_id: string
  por_id: string | null
  at: string
  motivo: string
}

export type PuedeFecha =
  | { puede: true; esPrimera: boolean }
  | { puede: false; porque: string }

/**
 * Si quien gestiona puede escribir la fecha de compromiso.
 *
 * Ponerla la primera vez es libre. Cambiarla, una sola vez. Después se
 * cierra: una fecha que se puede correr indefinidamente no es un compromiso,
 * es una intención, y lo que la auditoría mira es el compromiso. Para moverla
 * otra vez hay que hablar con SST, que sí puede cambiarla desde la matriz y
 * deja su nombre en el rastro.
 */
export function puedeFijarFecha(t: {
  estado?: string | null
  fecha_compromiso?: string | null
  compromiso_cambios?: number | null
}): PuedeFecha {
  if (!estaAbierta(t.estado)) {
    return { puede: false, porque: 'La tarea ya está cerrada por SST.' }
  }
  if (!t.fecha_compromiso) return { puede: true, esPrimera: true }
  if ((t.compromiso_cambios ?? 0) < CAMBIOS_PERMITIDOS) {
    return { puede: true, esPrimera: false }
  }
  return {
    puede: false,
    porque: 'Ya cambió esta fecha una vez. Para moverla otra vez hay que '
      + 'hablar con SST, que la cambia desde la Matriz de Mejoras.',
  }
}
