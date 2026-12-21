// Lectura de la matriz guardada de una empresa, para las rutas de la API.
// Vive aparte de lib/matriz-inspecciones.ts porque habla con la base.

import { combinarMatriz, type FilaGuardada, type FilaMatriz } from './matriz-inspecciones'

export interface MatrizLeida {
  filas: FilaMatriz[]
  personalizada: boolean
  actualizado_por_nombre: string | null
  updated_at: string | null
}

/** La matriz de un año como queda después de los cambios de la empresa. */
export async function leerMatriz(supabase: any, companyId: string, anio: number): Promise<MatrizLeida> {
  const { data } = await supabase.from('inspeccion_matriz')
    .select('filas, actualizado_por_nombre, updated_at')
    .eq('company_id', companyId).eq('anio', anio).maybeSingle()
  return {
    filas: combinarMatriz(anio, (data?.filas as FilaGuardada[] | null) ?? null),
    personalizada: !!data,
    actualizado_por_nombre: data?.actualizado_por_nombre ?? null,
    updated_at: data?.updated_at ?? null,
  }
}
