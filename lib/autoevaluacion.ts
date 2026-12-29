/**
 * Metodología de la autoevaluación de Estándares Mínimos (Resolución 0312 de 2019).
 *
 * Esto no sale del cliente ni de la base: es el único lugar donde se calcula el
 * puntaje, para que la pantalla, el cierre y el historial digan lo mismo.
 *
 * Reglas (las mismas del anexo técnico y de la hoja «Tabla de valores»):
 *  - Cada ítem tiene un valor fijo. Entre todos suman 100 puntos.
 *  - Cumple totalmente: obtiene el valor del ítem.
 *  - No cumple: obtiene 0.
 *  - No aplica: solo si se justifica, y entonces obtiene el valor del ítem
 *    («se calificará con el porcentaje indicado para cada numeral»).
 *  - Un ítem sin resultado está pendiente. Mientras haya pendientes no hay
 *    resultado definitivo: se muestra el parcial, sin nivel.
 *  - Nada de promedios simples: el puntaje es la suma ponderada.
 */

export type Resultado = 'cumple' | 'no_cumple' | 'no_aplica'

export interface CriterioCatalogo {
  codigo: string
  ciclo_orden: number
  ciclo: string
  estandar_orden: number
  estandar: string
  estandar_peso: number
  subestandar_orden: number
  subestandar: string
  item: string
  criterio: string
  modo_verificacion: string
  valor: number
  orden: number
}

export interface RespuestaCriterio {
  codigo: string
  resultado: Resultado | null
  justificacion?: string | null
}

export type Nivel = 'critico' | 'moderado' | 'aceptable'

export const ETIQUETA_RESULTADO: Record<Resultado, string> = {
  cumple: 'Cumple totalmente',
  no_cumple: 'No cumple',
  no_aplica: 'No aplica',
}

export const ETIQUETA_NIVEL: Record<Nivel, string> = {
  critico: 'Crítico',
  moderado: 'Moderadamente aceptable',
  aceptable: 'Aceptable',
}

/** Lo que sale de cada ítem. `null` significa pendiente. */
export function puntajeDe(valor: number, resultado: Resultado | null): number | null {
  if (resultado === null) return null
  if (resultado === 'no_cumple') return 0
  return valor
}

/**
 * Nivel de cumplimiento según el puntaje total (0 a 100).
 * Menor de 60: crítico. Entre 60 y 85, ambos inclusive: moderadamente aceptable.
 * Mayor de 85: aceptable.
 */
export function nivelDe(total: number): Nivel {
  if (total < 60) return 'critico'
  if (total <= 85) return 'moderado'
  return 'aceptable'
}

const redondear = (n: number) => Math.round(n * 100) / 100

export interface GrupoResultado {
  orden: number
  nombre: string
  obtenido: number
  maximo: number
  porcentaje: number
}

export interface ResultadosEvaluacion {
  /** Suma de puntajes de los ítems ya calificados (parcial mientras haya pendientes). */
  total: number
  maximo: number
  pendientes: number
  distribucion: { cumple: number; no_cumple: number; no_aplica: number; pendiente: number }
  /** Solo existe cuando no queda ningún ítem pendiente. */
  nivel: Nivel | null
  completa: boolean
  ciclos: GrupoResultado[]
  estandares: GrupoResultado[]
}

/**
 * Calcula todo lo que muestra el panel. `respuestas` puede venir incompleta:
 * lo que falte cuenta como pendiente.
 */
export function calcularResultados(
  criterios: CriterioCatalogo[],
  respuestas: RespuestaCriterio[],
): ResultadosEvaluacion {
  const porCodigo = new Map(respuestas.map(r => [r.codigo, r.resultado ?? null]))
  const ciclos = new Map<number, GrupoResultado>()
  const estandares = new Map<number, GrupoResultado>()
  const distribucion = { cumple: 0, no_cumple: 0, no_aplica: 0, pendiente: 0 }
  let total = 0
  let maximo = 0
  let pendientes = 0

  for (const c of criterios) {
    const resultado = porCodigo.get(c.codigo) ?? null
    const puntaje = puntajeDe(c.valor, resultado)
    maximo += c.valor
    if (resultado === null) {
      pendientes++
      distribucion.pendiente++
    } else {
      distribucion[resultado]++
    }
    if (puntaje !== null) total += puntaje

    const acumular = (mapa: Map<number, GrupoResultado>, orden: number, nombre: string) => {
      const g = mapa.get(orden) ?? { orden, nombre, obtenido: 0, maximo: 0, porcentaje: 0 }
      g.maximo += c.valor
      g.obtenido += puntaje ?? 0
      mapa.set(orden, g)
    }
    acumular(ciclos, c.ciclo_orden, c.ciclo)
    acumular(estandares, c.estandar_orden, c.estandar)
  }

  const cerrar = (g: GrupoResultado): GrupoResultado => ({
    ...g,
    obtenido: redondear(g.obtenido),
    maximo: redondear(g.maximo),
    porcentaje: g.maximo ? Math.round((g.obtenido / g.maximo) * 1000) / 10 : 0,
  })

  const completa = pendientes === 0 && criterios.length > 0
  const totalRedondeado = redondear(total)
  return {
    total: totalRedondeado,
    maximo: redondear(maximo),
    pendientes,
    distribucion,
    nivel: completa ? nivelDe(totalRedondeado) : null,
    completa,
    ciclos: [...ciclos.values()].sort((a, b) => a.orden - b.orden).map(cerrar),
    estandares: [...estandares.values()].sort((a, b) => a.orden - b.orden).map(cerrar),
  }
}

export interface EntradaRespuesta {
  resultado?: unknown
  justificacion?: unknown
  plan_fecha?: unknown
}

/** Revisa lo que llega antes de guardar un criterio. Devuelve el mensaje de error o null. */
export function errorDeRespuesta(entrada: EntradaRespuesta): string | null {
  const r = entrada.resultado
  if (r !== null && r !== undefined && r !== '' && !['cumple', 'no_cumple', 'no_aplica'].includes(String(r))) {
    return 'Resultado no válido'
  }
  if (r === 'no_aplica') {
    const j = typeof entrada.justificacion === 'string' ? entrada.justificacion.trim() : ''
    if (!j) return 'Para marcar «No aplica» hay que escribir la justificación'
  }
  if (entrada.plan_fecha !== null && entrada.plan_fecha !== undefined && entrada.plan_fecha !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(entrada.plan_fecha))) return 'La fecha objetivo no es válida'
  }
  return null
}
