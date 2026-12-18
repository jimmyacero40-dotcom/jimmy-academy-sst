/**
 * Consultas de entregas que comparten la lista, el kardex y el formato por
 * trabajador: el periodo y el paginado.
 */

/** 'YYYY-MM-DD' en orden: un rango que sí se puede consultar. */
export function rangoValido(desde: string, hasta: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(desde)
    && /^\d{4}-\d{2}-\d{2}$/.test(hasta)
    && desde <= hasta
}

/** Los instantes que cubre un periodo, en hora de Colombia. */
export function ventana(desde: string, hasta: string): { desde: string; hasta: string } {
  return { desde: `${desde}T00:00:00-05:00`, hasta: `${hasta}T23:59:59-05:00` }
}

/**
 * Supabase devuelve como mucho 1000 filas por consulta. Un kardex de un año
 * pasa de ahí, y sin esto saldría cortado sin avisar. `armar` debe devolver la
 * consulta con su orden completo, con un desempate por id, para que una tanda
 * no repita ni se salte filas de la siguiente.
 */
export async function todasLasFilas(armar: () => any): Promise<{ data: any[]; error: string | null }> {
  const TANDA = 1000
  const out: any[] = []
  for (let inicio = 0; ; inicio += TANDA) {
    const { data, error } = await armar().range(inicio, inicio + TANDA - 1)
    if (error) return { data: [], error: error.message }
    out.push(...(data ?? []))
    if ((data ?? []).length < TANDA) break
  }
  return { data: out, error: null }
}
