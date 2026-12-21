// La matriz de inspecciones: en qué meses toca cada inspección, con qué
// frecuencia y con qué formato. Lo que se muestra al entrar a Inspecciones
// («este mes le toca») y lo que lleva la tarjeta de cada recurso salen de aquí.

import { MATRIZ_SEMILLA } from './matriz-inspecciones-datos'

export interface FilaMatriz {
  /** El número de la inspección en el Excel. No es consecutivo. */
  n: number
  inspeccion: string
  /** Tal cual lo escribió el Excel: «Bimensual», «Mensual (invernaderos al azar)»… */
  frecuencia: string
  /** El formato asociado, con el nombre de archivo del Excel. Puede estar en blanco. */
  formato: string
  aplicado_a: string
  /** Meses en que toca, de 1 (enero) a 12 (diciembre). */
  meses: number[]
}

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const

export const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/** Los años que trae el Excel. Cualquier otro año empieza vacío. */
export const ANIOS_MATRIZ = [2026, 2027] as const

/** La matriz de fábrica de un año (lo que trae el Excel). */
export function matrizSemilla(anio: number): FilaMatriz[] {
  return (MATRIZ_SEMILLA as Record<number, FilaMatriz[]>)[anio] ?? []
}

/** El código del formato, sin el nombre de archivo: «AVC-FR20». */
export function codigoDeFormato(formato: string): string | null {
  const m = formato.match(/AVC-FR\d+/)
  return m ? m[0] : null
}

/**
 * La frecuencia tal como sale en la tarjeta de inspección. La tarjeta dice
 * «Bimestral» donde el Excel dice «Bimensual» (cada dos meses), y no marca
 * frecuencias que no caben en ella (semanal, quincenal, aleatoria).
 */
export function frecuenciaDeTarjeta(frecuencia: string): 'Mensual' | 'Bimestral' | 'Trimestral' | 'Semestral' | null {
  const f = frecuencia.trim().toLowerCase()
  if (f.startsWith('mensual')) return 'Mensual'
  if (f.startsWith('bimensual') || f.startsWith('bimestral')) return 'Bimestral'
  if (f.startsWith('trimestral')) return 'Trimestral'
  if (f.startsWith('semestral')) return 'Semestral'
  return null
}

/**
 * Qué fila de la matriz le toca a cada tipo de recurso de emergencia. Los
 * tipos sin fila (alarma, DEA) no tienen tarjeta: el Excel no los programa.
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

/** La fila del Excel que corresponde a un año y un número de inspección. */
export function filaDe(filas: FilaMatriz[], n: number): FilaMatriz | undefined {
  return filas.find(f => f.n === n)
}

/** Las inspecciones que tocan en un mes, en el orden del Excel. */
export function pendientesDelMes(filas: FilaMatriz[], mes: number): FilaMatriz[] {
  return filas.filter(f => f.meses.includes(mes))
}
