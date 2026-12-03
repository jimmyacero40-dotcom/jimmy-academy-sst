/**
 * Las reglas del Radar por asuntos, compartidas por la pantalla, el PDF y el
 * PowerPoint, para que los tres digan lo mismo.
 */

export type Nivel = 'decision' | 'apoyo' | 'seguimiento' | 'informativo'
export type EstadoAsunto = 'pendiente_definicion' | 'pendiente_decision' | 'en_gestion' | 'avance' | 'cerrado'
export type Prioridad = 'inmediata' | 'alta' | 'media' | 'baja'

export interface RegistroDeAsunto {
  numero: string
  descripcion: string | null
  zona: string | null
  estado: string | null
  responsable: string | null
  fecha_compromiso: string | null
  fecha_ejecucion: string | null
  evidencia_cierre: string | null
  movido_at: string | null
}

export interface Asunto {
  id: string
  codigo: string | null
  titulo: string
  prioridad: Prioridad
  nivel: Nivel
  estado: EstadoAsunto
  situacion: string | null
  /** Lo que ha hecho SST. Es lo que defiende al área cuando el tema lleva meses. */
  gestion_sst: string | null
  decision_requerida: string | null
  responsable: string | null
  fecha_apertura: string
  espera_desde: string | null
  fecha_cierre: string | null
  registros: RegistroDeAsunto[]
  reportes: { id: string; codigo: string | null; descripcion: string | null; estado: string }[]
  total_registros: number
  registros_abiertos: number
  registros_vencidos: number
  reportes_abiertos: number
  ultimo_movimiento_real: string | null
  dias_sin_movimiento: number | null
  dias_abierto: number | null
  dias_esperando: number | null
}

export const NIVELES: Record<Nivel, { label: string; corto: string; color: string; punto: string }> = {
  decision:    { label: 'Requiere decisión', corto: 'Decisión',    color: '#EF4444', punto: '🔴' },
  apoyo:       { label: 'Requiere apoyo',    corto: 'Apoyo',       color: '#F59E0B', punto: '🟠' },
  seguimiento: { label: 'En seguimiento',    corto: 'Seguimiento', color: '#EAB308', punto: '🟡' },
  informativo: { label: 'Informativo',       corto: 'Informativo', color: '#10B981', punto: '🟢' },
}

export const ESTADOS_ASUNTO: Record<EstadoAsunto, { label: string; color: string }> = {
  pendiente_definicion: { label: 'Pendiente de definición institucional', color: '#8B5CF6' },
  pendiente_decision:   { label: 'Pendiente de decisión',                 color: '#EF4444' },
  en_gestion:           { label: 'En gestión',                            color: '#F59E0B' },
  avance:               { label: 'Avance significativo',                  color: '#3B82F6' },
  cerrado:              { label: 'Cerrado',                               color: '#10B981' },
}

export const PRIORIDADES_ASUNTO: Record<Prioridad, { label: string; color: string; orden: number }> = {
  inmediata: { label: 'Inmediata', color: '#DC2626', orden: 0 },
  alta:      { label: 'Alta',      color: '#EA580C', orden: 1 },
  media:     { label: 'Media',     color: '#F59E0B', orden: 2 },
  baja:      { label: 'Baja',      color: '#64748B', orden: 3 },
}

/** Cuántos días sin movimiento se consideran «quieto». */
export const DIAS_QUIETO = 20

/**
 * Cuántos días un asunto cerrado sigue siendo noticia.
 *
 * Que algo se resolvió se presenta la semana en que pasa: es el logro del
 * área y gerencia tiene que verlo. De ahí en adelante ya no es noticia, es
 * constancia, y repetirlo lámina tras lámina le quita el lugar a lo que sigue
 * abierto.
 */
export const DIAS_CIERRE_RECIENTE = 7

/**
 * Qué se movió en el asunto, contado desde sus registros.
 *
 * El Radar ya sumaba bien —cerrar un registro bajaba el conteo y actualizaba
 * la fecha—, pero no lo decía: los números cambiaban y nadie sabía cuál
 * cambió ni por qué. Esto lo narra solo, sin que nadie lo escriba: qué
 * registro se cerró, cuándo y con qué quedó cerrado.
 *
 * Va aparte de «qué ha hecho SST», que es redactado a mano para el comité.
 * Esto son los hechos; aquello es el relato.
 */
export function movimientosDe(a: Asunto, dias = 30) {
  const corte = Date.now() - dias * 86400000
  return a.registros
    .filter(r => {
      const f = r.fecha_ejecucion ?? r.movido_at
      return !!f && new Date(String(f).slice(0, 10) + 'T12:00:00').getTime() >= corte
    })
    .map(r => ({
      numero: r.numero,
      cerrado: estaCerradoReg(r.estado),
      fecha: (r.fecha_ejecucion ?? r.movido_at)!.slice(0, 10),
      que: estaCerradoReg(r.estado)
        ? (r.evidencia_cierre || r.descripcion || '').replace(/\s+/g, ' ').trim()
        : (r.descripcion || '').replace(/\s+/g, ' ').trim(),
    }))
    .sort((x, y) => y.fecha.localeCompare(x.fecha))
}

/** Un registro que ya no está pendiente. Igual que en la matriz. */
const estaCerradoReg = (estado: string | null) =>
  estado === 'CERRADA' || estado === 'NO VIABLE'

/** Hace cuántos días se cerró. Null si no está cerrado o no hay fecha. */
export function cerradoHace(a: Asunto): number | null {
  if (a.estado !== 'cerrado') return null
  const f = (a.fecha_cierre ?? a.ultimo_movimiento_real)?.slice(0, 10)
  if (!f) return null
  const dias = Math.floor((Date.now() - new Date(f + 'T12:00:00').getTime()) / 86400000)
  return dias < 0 ? 0 : dias
}

/** Se cerró esta semana: todavía se presenta con lámina propia. */
export const cerradoReciente = (a: Asunto) => {
  const d = cerradoHace(a)
  return d !== null && d <= DIAS_CIERRE_RECIENTE
}

/**
 * Lo resuelto que va al histórico del informe.
 *
 * Solo lo del año en curso: poniéndolo todo, en dos años esa lámina son
 * cuatro páginas que nadie lee, y lo de hace tres años ya no le dice nada a
 * nadie —queda en la plataforma, que para eso guarda todo—.
 */
export function historicoResuelto(asuntos: Asunto[]): Asunto[] {
  const anio = new Date().getFullYear()
  return asuntos
    .filter(a => a.estado === 'cerrado' && !cerradoReciente(a))
    .filter(a => {
      const f = a.fecha_cierre ?? a.ultimo_movimiento_real
      return f ? new Date(String(f).slice(0, 10)).getFullYear() === anio : false
    })
    .sort((x, y) => String(y.fecha_cierre ?? '').localeCompare(String(x.fecha_cierre ?? '')))
}

export interface Alerta { clave: string; label: string; color: string }

/**
 * Qué le pasa a un asunto, en orden de gravedad.
 *
 * Son las cuatro que pidió el profesional de SST. La de «esperando decisión»
 * es la que no existía: pone el cronómetro donde corresponde.
 */
export function alertasDe(a: Asunto): Alerta[] {
  if (a.estado === 'cerrado') return []
  const salida: Alerta[] = []

  if (a.registros_vencidos > 0) {
    salida.push({
      clave: 'vencidas',
      label: `${a.registros_vencidos} ${a.registros_vencidos === 1 ? 'acción vencida' : 'acciones vencidas'}`,
      color: '#DC2626',
    })
  }
  if (a.nivel === 'decision' && (a.dias_esperando ?? 0) > 0) {
    salida.push({
      clave: 'esperando',
      label: `${a.dias_esperando} días esperando decisión`,
      color: '#EF4444',
    })
  }
  if ((a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO) {
    salida.push({
      clave: 'quieto',
      label: `${a.dias_sin_movimiento} días sin movimiento`,
      color: '#F59E0B',
    })
  }
  if (a.prioridad === 'inmediata') {
    salida.push({ clave: 'critico', label: 'Prioridad inmediata', color: '#DC2626' })
  }
  return salida
}

/** Lo más grave primero: es el orden en que se presenta a gerencia. */
/**
 * Por número, que es como se lee el Radar.
 *
 * RAD-01, RAD-02, RAD-03… Viéndolo salteado —2, 16, 20, 17— uno no sabe si
 * falta alguno ni dónde buscar el que tiene en la cabeza. La urgencia se
 * resuelve aparte, con el top de gerencia y los filtros, no desordenando la
 * lista.
 */
export function ordenPorCodigo(a: Asunto, b: Asunto): number {
  const n = (x: Asunto) => Number(String(x.codigo ?? '').replace(/\D/g, '')) || 9999
  return n(a) - n(b)
}

/**
 * Qué tan urgente es, en un solo número, para poder decir por qué.
 *
 * Gerencia no puede atender veintidós temas: atiende cinco. El puntaje suma lo
 * que de verdad aprieta —que esté esperando una decisión, que sea inmediato,
 * que haya acciones vencidas, que lleve semanas quieto y que lleve meses
 * abierto— y cada sumando queda escrito, para que el orden no sea un
 * veredicto sin explicación.
 */
export function urgenciaDe(a: Asunto): { puntos: number; porque: string[] } {
  if (a.estado === 'cerrado') return { puntos: 0, porque: [] }
  const porque: string[] = []
  let puntos = 0

  if (a.nivel === 'decision') { puntos += 40; porque.push('espera una decisión de Gerencia') }
  else if (a.nivel === 'apoyo') { puntos += 20; porque.push('necesita apoyo de Gerencia') }

  if (a.prioridad === 'inmediata') { puntos += 30; porque.push('prioridad inmediata') }
  else if (a.prioridad === 'alta') { puntos += 15; porque.push('prioridad alta') }

  if (a.registros_vencidos > 0) {
    puntos += Math.min(25, 10 + a.registros_vencidos * 3)
    porque.push(`${a.registros_vencidos} ${a.registros_vencidos === 1 ? 'acción vencida' : 'acciones vencidas'}`)
  }

  const quieto = a.dias_sin_movimiento ?? 0
  if (quieto >= DIAS_QUIETO) { puntos += Math.min(20, 10 + Math.floor(quieto / 10)); porque.push(`${quieto} días sin movimiento`) }

  const esperando = a.dias_esperando ?? 0
  if (esperando >= 30) { puntos += Math.min(20, Math.floor(esperando / 10)); porque.push(`${esperando} días esperando`) }

  return { puntos, porque }
}

/** Los pocos que gerencia tiene que mirar hoy, con el porqué de cada uno. */
export function topGerencial(asuntos: Asunto[], cuantos = 5) {
  return asuntos
    .filter(a => a.estado !== 'cerrado')
    .map(a => ({ asunto: a, ...urgenciaDe(a) }))
    .sort((x, y) => y.puntos - x.puntos || ordenPorCodigo(x.asunto, y.asunto))
    .slice(0, cuantos)
}

export function ordenGerencial(a: Asunto, b: Asunto): number {
  const peso = (x: Asunto) => {
    if (x.estado === 'cerrado') return 1000
    const nivel = { decision: 0, apoyo: 10, seguimiento: 20, informativo: 30 }[x.nivel]
    return nivel + PRIORIDADES_ASUNTO[x.prioridad].orden
  }
  const d = peso(a) - peso(b)
  if (d !== 0) return d
  return (b.dias_sin_movimiento ?? 0) - (a.dias_sin_movimiento ?? 0)
}

export function dia(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function hoyCol(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
