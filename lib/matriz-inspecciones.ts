// La matriz de inspecciones: en qué meses toca cada inspección, con qué
// frecuencia y con qué formato. Es la única fuente: lo que se muestra al
// entrar a Inspecciones, la periodicidad de cada recurso del inventario y la
// X de la tarjeta salen todos de aquí.

import { MATRIZ_SEMILLA } from './matriz-inspecciones-datos'

export type FrecuenciaId = 'semanal' | 'quincenal' | 'mensual' | 'bimensual' | 'trimestral' | 'semestral' | 'aleatoria'

/** Cada frecuencia y cada cuántos meses cae. «Aleatoria» no tiene meses fijos. */
export const FRECUENCIAS: { id: FrecuenciaId; nombre: string; paso: number | null }[] = [
  { id: 'semanal', nombre: 'Semanal', paso: 1 },
  { id: 'quincenal', nombre: 'Quincenal', paso: 1 },
  { id: 'mensual', nombre: 'Mensual', paso: 1 },
  { id: 'bimensual', nombre: 'Bimensual', paso: 2 },
  { id: 'trimestral', nombre: 'Trimestral', paso: 3 },
  { id: 'semestral', nombre: 'Semestral', paso: 6 },
  { id: 'aleatoria', nombre: 'Aleatoria', paso: null },
]

export interface FilaMatriz {
  /** El número de la inspección en el Excel. No es consecutivo. */
  n: number
  inspeccion: string
  /** Lo que se lee: el del Excel, o el nombre de la frecuencia si la cambiaron. */
  frecuencia: string
  frecuencia_id: FrecuenciaId | null
  /** El formato asociado, con el nombre de archivo del Excel. Puede estar en blanco. */
  formato: string
  aplicado_a: string
  /** Meses en que toca, de 1 (enero) a 12 (diciembre). */
  meses: number[]
}

/** Lo que se guarda en la base por cada fila que se haya cambiado. */
export interface FilaGuardada {
  n: number
  meses: number[]
  frecuencia_id?: FrecuenciaId | null
}

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const

export const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/**
 * Los años que se programan. 2026 y 2027 vienen del Excel. 2028 a 2030 empiezan
 * como copia de la programación de 2027, y cada año se cambia por separado.
 */
export const ANIOS_MATRIZ = [2026, 2027, 2028, 2029, 2030] as const

const ANIO_BASE = 2027

export const esFrecuencia = (valor: unknown): valor is FrecuenciaId =>
  FRECUENCIAS.some(f => f.id === valor)

export const nombreFrecuencia = (id: FrecuenciaId): string =>
  FRECUENCIAS.find(f => f.id === id)?.nombre ?? id

/** La frecuencia que dice un texto del Excel («Bimensual», «Mensual (invernaderos…)»…). */
export function frecuenciaIdDe(texto: string): FrecuenciaId | null {
  const f = texto.trim().toLowerCase()
  const hit = FRECUENCIAS.find(x => f.startsWith(x.id))
  if (hit) return hit.id
  if (f.startsWith('bimestral')) return 'bimensual'
  return null
}

/** Los meses que caen con una frecuencia, empezando en `inicio`. */
export function mesesDeFrecuencia(id: FrecuenciaId, inicio: number): number[] {
  const paso = FRECUENCIAS.find(f => f.id === id)?.paso
  if (!paso) return []
  const meses: number[] = []
  for (let m = inicio; m <= 12; m += paso) meses.push(m)
  return meses
}

/** El primer mes en que toca una inspección; si no tiene ninguno, enero. */
export const inicioDe = (meses: number[]): number => (meses.length ? Math.min(...meses) : 1)

/** La matriz de fábrica de un año: la del Excel, o la de 2027 proyectada. */
export function matrizSemilla(anio: number): FilaMatriz[] {
  if (!(ANIOS_MATRIZ as readonly number[]).includes(anio)) return []
  const origen = anio > ANIO_BASE ? ANIO_BASE : anio
  const base = (MATRIZ_SEMILLA as Record<number, Omit<FilaMatriz, 'frecuencia_id'>[]>)[origen] ?? []
  return base.map(f => ({ ...f, frecuencia_id: frecuenciaIdDe(f.frecuencia) }))
}

/** La matriz de un año con los cambios guardados encima. */
export function combinarMatriz(anio: number, guardadas: FilaGuardada[] | null): FilaMatriz[] {
  const semilla = matrizSemilla(anio)
  if (!guardadas) return semilla
  const porN = new Map(guardadas.map(g => [g.n, g]))
  return semilla.map(f => {
    const g = porN.get(f.n)
    if (!g) return f
    const id = g.frecuencia_id ?? f.frecuencia_id
    const cambio = id !== f.frecuencia_id
    return {
      ...f,
      meses: g.meses,
      frecuencia_id: id,
      frecuencia: cambio && id ? nombreFrecuencia(id) : f.frecuencia,
    }
  })
}

/** El código del formato, sin el nombre de archivo: «AVC-FR20». */
export function codigoDeFormato(formato: string): string | null {
  const m = formato.match(/AVC-FR\d+/)
  return m ? m[0] : null
}

/** La frecuencia como sale en la tarjeta. Las que no caben en ella no marcan ninguna casilla. */
export function frecuenciaDeTarjeta(id: FrecuenciaId | null): 'Mensual' | 'Bimestral' | 'Trimestral' | 'Semestral' | null {
  switch (id) {
    case 'mensual': return 'Mensual'
    case 'bimensual': return 'Bimestral'
    case 'trimestral': return 'Trimestral'
    case 'semestral': return 'Semestral'
    default: return null
  }
}

/** La periodicidad del inventario que corresponde a una frecuencia de la matriz. */
export function periodicidadDeFrecuencia(id: FrecuenciaId | null): string | null {
  return id === 'mensual' || id === 'bimensual' || id === 'trimestral' || id === 'semestral' ? id : null
}

/**
 * Qué fila de la matriz le toca a cada tipo de recurso de emergencia. Los
 * tipos sin fila (alarma, DEA) no tienen programación: quedan como estaban.
 */
export const FILA_DE_TIPO: Record<string, number> = {
  botiquin: 1,
  camilla: 2,
  extintor: 3,
  ducha: 14,
  lavaojos: 14,
  senalizacion: 15,
  tijera_podar: 16,
  reservorio: 17,
  kit_derrame: 18,
  punto_ecologico: 8,
  oficina: 9,
  invernadero: 10,
  caseta: 11,
  almacen: 12,
}

/** La fila del año que corresponde a un número de inspección. */
export function filaDe(filas: FilaMatriz[], n: number): FilaMatriz | undefined {
  return filas.find(f => f.n === n)
}

/** Las inspecciones que tocan en un mes, en el orden del Excel. */
export function pendientesDelMes(filas: FilaMatriz[], mes: number): FilaMatriz[] {
  return filas.filter(f => f.meses.includes(mes))
}

/** El año en curso en Colombia, que es la hora con la que trabaja la empresa. */
export function anioEnCurso(): number {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric' }).format(new Date()))
}

/** La periodicidad del inventario de cada tipo de recurso, según una matriz ya leída. */
export function periodicidadPorTipo(filas: FilaMatriz[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [tipo, n] of Object.entries(FILA_DE_TIPO)) {
    const p = periodicidadDeFrecuencia(filaDe(filas, n)?.frecuencia_id ?? null)
    if (p) out[tipo] = p
  }
  return out
}
