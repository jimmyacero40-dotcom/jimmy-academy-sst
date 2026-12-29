// La matriz del plan anual: una fila por actividad y población, con sus marcas
// por mes y sus indicadores. La usan la pantalla y la descarga en Excel, así
// que las dos cuentan igual.
//
//   P = propuesta: la actividad está asignada a ese mes (cualquiera que sea su
//       estado, salvo cancelada).
//   E = ejecutada: ya tiene fecha o sesión, o está en curso, completada o cerrada.
//
// Una actividad propuesta y ejecutada lleva las dos marcas. Una cancelada no
// cuenta. Una postergada sigue propuesta pero no ejecutada.
//
// Indicadores (sobre las inscripciones de cada actividad):
//   Cobertura = asistieron / programados (personas que se programaron).
//   Cohesión  = evaluaciones aprobadas / evaluaciones tomadas
//               (aprobada = puntaje de 70 o más, el mismo corte de la plataforma).

export const POBLACION_TODOS = 'TODOS LOS COLABORADORES'
export const POBLACION_SELECCION = 'POBLACIÓN SELECCIONADA'

export const PUNTAJE_APROBACION = 70

export const FRECUENCIA_TEXTO: Record<string, string> = {
  once: 'ÚNICA',
  monthly: 'MENSUAL',
  quarterly: 'TRIMESTRAL',
  biannual: 'SEMESTRAL',
  annual: 'ANUAL',
}

export const RESPONSABLE_TEXTO: Record<string, string> = {
  lider_sst: 'Líder SST',
  analista_sst: 'Analista SST',
  recurso_externo: 'Recurso externo',
  eps: 'EPS',
  arl: 'ARL',
}

/** De dónde sale el dinero: la columna de la hoja que lleva la X. */
export type Fuente = 'PROPIOS' | 'ARL' | 'EPS' | 'OTROS'

export function fuenteDe(responsable: string | null | undefined): Fuente | null {
  switch (responsable) {
    case 'lider_sst':
    case 'analista_sst': return 'PROPIOS'
    case 'arl': return 'ARL'
    case 'eps': return 'EPS'
    case 'recurso_externo': return 'OTROS'
    default: return null
  }
}

/** Lo que la matriz necesita de cada ítem del plan. */
export interface ItemMatriz {
  id: string
  month: number
  scheduled_date: string | null
  estado: string
  periodicity: string
  observaciones: string | null
  responsable?: string | null
  recursos?: string | null
  trainings: { id: number; title: string }
  plan_item_targets: { target_type: string; target_id: string | null }[]
}

/** Inscripciones de un ítem: cuántos se programaron, asistieron, se evaluaron y aprobaron. */
export interface ConteoItem {
  asignados: number
  asistieron: number
  evaluados?: number
  aprobados?: number
}

export type Marca = 'P' | 'E'

/**
 * P = lo planeado para ese mes: propuesta, programada o ya dictada.
 * E = que se hizo y quedó registrado: estado completada, o ronda cerrada con
 * al menos una asistencia. Programar una fecha no es ejecutar: la E solo llega
 * con el registro.
 */
export function marcasDe(item: Pick<ItemMatriz, 'estado'>, asistieron = 0): { P: boolean; E: boolean } {
  if (item.estado === 'cancelada') return { P: false, E: false }
  const E = item.estado === 'completada' || (item.estado === 'cerrada' && asistieron > 0)
  return { P: true, E }
}

export function poblacionDe(targets: ItemMatriz['plan_item_targets']): string {
  if (!targets.length || targets.some(t => t.target_type === 'all')) return POBLACION_TODOS
  return POBLACION_SELECCION
}

/** Porcentaje de dos conteos, o null si no hay base para calcularlo. */
export function porcentaje(parte: number, total: number): number | null {
  if (!total) return null
  return parte / total
}

export interface CeldaMes {
  P: number
  E: number
  ids: string[]
  /** Programados y asistieron de las actividades de ese mes. */
  C: number
  A: number
}

export interface FilaMatriz {
  clave: string
  poblacion: string
  trainingId: number
  actividad: string
  periodicidad: string
  frecuencia: string
  responsable: string | null
  recursos: string
  observaciones: string
  /** Ids de todos los ítems de la fila, para cambiar sus datos de una vez. */
  itemIds: string[]
  /** Para proponer la actividad en otro mes con el mismo público. */
  targets: { target_type: string; target_id: string | null }[]
  meses: Record<number, CeldaMes>
  /** Totales de la fila: convocados, asistentes, evaluados, aprobados. */
  C: number
  A: number
  evaluados: number
  aprobados: number
}

export interface BloqueMatriz {
  poblacion: string
  filas: FilaMatriz[]
  totales: Record<number, { P: number; E: number; C: number; A: number }>
  C: number
  A: number
  evaluados: number
  aprobados: number
}

function celdasVacias(): Record<number, CeldaMes> {
  const meses: Record<number, CeldaMes> = {}
  for (let m = 1; m <= 12; m++) meses[m] = { P: 0, E: 0, ids: [], C: 0, A: 0 }
  return meses
}

/** Agrupa los ítems en bloques por población, con sus filas, marcas e indicadores. */
export function construirMatriz(items: ItemMatriz[], conteos: Record<string, ConteoItem> = {}): BloqueMatriz[] {
  const bloques = new Map<string, Map<number, FilaMatriz>>()

  for (const item of items) {
    const marca = marcasDe(item, conteos[item.id]?.asistieron ?? 0)
    if (!marca.P) continue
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
        periodicidad: item.periodicity,
        frecuencia: FRECUENCIA_TEXTO[item.periodicity] ?? '',
        responsable: null,
        recursos: '',
        observaciones: '',
        itemIds: [],
        targets: item.plan_item_targets.map(t => ({ target_type: t.target_type, target_id: t.target_id })),
        meses: celdasVacias(),
        C: 0, A: 0, evaluados: 0, aprobados: 0,
      }
      filas.set(tid, fila)
    }
    if (!fila.responsable && item.responsable) fila.responsable = item.responsable
    if (!fila.recursos && item.recursos) fila.recursos = item.recursos
    if (!fila.observaciones && item.observaciones) fila.observaciones = item.observaciones
    fila.itemIds.push(item.id)

    const c = conteos[item.id] ?? { asignados: 0, asistieron: 0, evaluados: 0, aprobados: 0 }
    const celda = fila.meses[item.month]
    if (!celda) continue
    if (marca.P) celda.P += 1
    if (marca.E) celda.E += 1
    celda.ids.push(item.id)
    celda.C += c.asignados
    celda.A += c.asistieron
    fila.C += c.asignados
    fila.A += c.asistieron
    fila.evaluados += c.evaluados ?? 0
    fila.aprobados += c.aprobados ?? 0
  }

  const orden = [POBLACION_TODOS, POBLACION_SELECCION]
  return [...bloques.entries()]
    .sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b))
    .map(([poblacion, filas]) => {
      const lista = [...filas.values()].sort((a, b) => a.actividad.localeCompare(b.actividad, 'es'))
      const totales: BloqueMatriz['totales'] = {}
      for (let m = 1; m <= 12; m++) {
        totales[m] = { P: 0, E: 0, C: 0, A: 0 }
        for (const f of lista) {
          totales[m].P += f.meses[m].P
          totales[m].E += f.meses[m].E
          totales[m].C += f.meses[m].C
          totales[m].A += f.meses[m].A
        }
      }
      return {
        poblacion,
        filas: lista,
        totales,
        C: lista.reduce((s, f) => s + f.C, 0),
        A: lista.reduce((s, f) => s + f.A, 0),
        evaluados: lista.reduce((s, f) => s + f.evaluados, 0),
        aprobados: lista.reduce((s, f) => s + f.aprobados, 0),
      }
    })
}
