// La matriz del plan anual: una fila por actividad y población, y en cada mes
// una marca. Lo usan la pantalla y la descarga en Excel, así que las dos
// cuentan igual.
//
//   P = propuesta: la actividad está asignada a ese mes y todavía no tiene fecha.
//   E = ejecutada: ya tiene fecha o sesión programada, o está completada.
//
// Una actividad cancelada no entra en la matriz.

export const POBLACION_TODOS = 'TODOS LOS COLABORADORES'
export const POBLACION_SELECCION = 'POBLACIÓN SELECCIONADA'

export const FRECUENCIA_TEXTO: Record<string, string> = {
  once: 'ÚNICA',
  monthly: 'MENSUAL',
  quarterly: 'TRIMESTRAL',
  biannual: 'SEMESTRAL',
  annual: 'ANUAL',
}

/** Lo mínimo que la matriz necesita de cada ítem del plan. */
export interface ItemMatriz {
  id: string
  month: number
  scheduled_date: string | null
  estado: string
  periodicity: string
  observaciones: string | null
  trainings: { id: number; title: string }
  plan_item_targets: { target_type: string; target_id: string | null }[]
}

export type Marca = 'P' | 'E'

export function marcaDe(item: Pick<ItemMatriz, 'estado' | 'scheduled_date'>): Marca | null {
  if (item.estado === 'cancelada') return null
  if (item.scheduled_date || ['programada', 'completada', 'cerrada'].includes(item.estado)) return 'E'
  return 'P'
}

export function poblacionDe(targets: ItemMatriz['plan_item_targets']): string {
  if (!targets.length || targets.some(t => t.target_type === 'all')) return POBLACION_TODOS
  return POBLACION_SELECCION
}

export interface CeldaMes {
  P: number
  E: number
  ids: string[]
}

export interface FilaMatriz {
  clave: string
  poblacion: string
  trainingId: number
  actividad: string
  frecuencia: string
  observaciones: string
  /** Para proponer la actividad en otro mes con el mismo público. */
  targets: { target_type: string; target_id: string | null }[]
  meses: Record<number, CeldaMes>
}

export interface BloqueMatriz {
  poblacion: string
  filas: FilaMatriz[]
  totales: Record<number, { P: number; E: number }>
}

function celdasVacias(): Record<number, CeldaMes> {
  const meses: Record<number, CeldaMes> = {}
  for (let m = 1; m <= 12; m++) meses[m] = { P: 0, E: 0, ids: [] }
  return meses
}

/** Agrupa los ítems en bloques por población, con sus filas y totales por mes. */
export function construirMatriz(items: ItemMatriz[]): BloqueMatriz[] {
  const bloques = new Map<string, Map<number, FilaMatriz>>()

  for (const item of items) {
    const marca = marcaDe(item)
    if (!marca) continue
    const poblacion = poblacionDe(item.plan_item_targets)
    if (!bloques.has(poblacion)) bloques.set(poblacion, new Map())
    const filas = bloques.get(poblacion)!
    const tid = item.trainings.id

    let fila = filas.get(tid)
    if (!fila) {
      fila = {
        clave: `${poblacion}|${tid}`,
        poblacion,
        trainingId: tid,
        actividad: item.trainings.title,
        frecuencia: FRECUENCIA_TEXTO[item.periodicity] ?? '',
        observaciones: '',
        targets: item.plan_item_targets.map(t => ({ target_type: t.target_type, target_id: t.target_id })),
        meses: celdasVacias(),
      }
      filas.set(tid, fila)
    }
    if (!fila.observaciones && item.observaciones) fila.observaciones = item.observaciones

    const celda = fila.meses[item.month]
    if (!celda) continue
    celda[marca] += 1
    celda.ids.push(item.id)
  }

  const orden = [POBLACION_TODOS, POBLACION_SELECCION]
  return [...bloques.entries()]
    .sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b))
    .map(([poblacion, filas]) => {
      const lista = [...filas.values()].sort((a, b) => a.actividad.localeCompare(b.actividad, 'es'))
      const totales: Record<number, { P: number; E: number }> = {}
      for (let m = 1; m <= 12; m++) {
        totales[m] = { P: 0, E: 0 }
        for (const f of lista) {
          totales[m].P += f.meses[m].P
          totales[m].E += f.meses[m].E
        }
      }
      return { poblacion, filas: lista, totales }
    })
}
