/**
 * Las listas del catálogo de entregas: los tiempos (vida útil y cada cuánto),
 * las unidades y cómo se entienden los valores guardados.
 *
 * Un tiempo se guarda como días: «dias:15», «dias:30»... La periodicidad vieja
 * («diaria», «semanal», «mensual») sigue valiendo con los mismos días que ya
 * usaba la ventana de «ya recibió»: 1, 7 y 30.
 */

export const TIEMPOS: { dias: number; etiqueta: string }[] = [
  { dias: 1, etiqueta: '1 día' },
  { dias: 7, etiqueta: '1 semana' },
  { dias: 15, etiqueta: '15 días' },
  { dias: 30, etiqueta: '1 mes' },
  { dias: 60, etiqueta: '2 meses' },
  { dias: 90, etiqueta: '3 meses' },
  { dias: 120, etiqueta: '4 meses' },
  { dias: 150, etiqueta: '5 meses' },
  { dias: 180, etiqueta: '6 meses' },
  { dias: 210, etiqueta: '7 meses' },
  { dias: 240, etiqueta: '8 meses' },
  { dias: 270, etiqueta: '9 meses' },
  { dias: 300, etiqueta: '10 meses' },
  { dias: 330, etiqueta: '11 meses' },
  { dias: 360, etiqueta: '12 meses' },
  { dias: 540, etiqueta: '18 meses' },
  { dias: 720, etiqueta: '24 meses' },
]

export const UNIDADES = [
  'unidad', 'par', 'caja', 'paquete', 'rollo', 'frasco', 'galón', 'litro', 'kit',
  'bolsa', 'botella', 'tubo', 'juego', 'pieza', 'metro', 'sobre', 'tableta',
]

const LEGADO: Record<string, number> = { diaria: 1, semanal: 7, mensual: 30 }

/** Los días que cubre una periodicidad. Null si es «sin periodicidad» o no se reconoce. */
export function periodicidadDias(valor: string | null | undefined): number | null {
  if (!valor) return null
  if (LEGADO[valor] !== undefined) return LEGADO[valor]
  const m = /^dias:(\d+)$/.exec(valor)
  return m ? Number(m[1]) : null
}

/** El valor que se guarda para una cantidad de días escogida en la lista. */
export function valorDePeriodicidad(dias: number): string {
  return `dias:${dias}`
}

/** Lo que se ve en el formulario para un valor guardado (los viejos salen como su tiempo). */
export function valorDeSelect(valor: string | null | undefined): string {
  if (!valor || valor === 'ninguna') return 'ninguna'
  const dias = periodicidadDias(valor)
  return dias === null ? 'ninguna' : valorDePeriodicidad(dias)
}

/** El texto de un tiempo, para decirlo en una frase: «15 días», «1 mes». */
export function etiquetaDeDias(dias: number): string {
  return TIEMPOS.find(t => t.dias === dias)?.etiqueta ?? `${dias} días`
}

/** Si un valor de periodicidad es uno que el servidor debe aceptar. */
export function periodicidadValida(valor: unknown): boolean {
  if (typeof valor !== 'string') return false
  if (valor === 'ninguna' || LEGADO[valor] !== undefined) return true
  const dias = periodicidadDias(valor)
  return dias !== null && TIEMPOS.some(t => t.dias === dias)
}
