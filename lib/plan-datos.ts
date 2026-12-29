// Lectura del plan para la matriz, el informe y su descarga. Solo servidor:
// usa la clave de servicio para leer las inscripciones de todo el plan en una
// sola consulta, igual que el endpoint de cobertura.

import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { asistio } from '@/lib/plan-asistencia'
import type { ItemMatriz, ConteoItem } from '@/lib/plan-matriz'

export interface DatosPlan {
  items: ItemMatriz[]
  conteos: Record<string, ConteoItem>
}

/** Los ítems del plan con sus inscripciones: asignados, asistieron, evaluados y aprobados. */
export async function cargarDatosPlan(planId: string): Promise<DatosPlan> {
  const { data: items, error } = await supabase
    .from('plan_items')
    .select(`
      id, month, scheduled_date, estado, periodicity, observaciones, responsable, recursos,
      trainings(id, title),
      plan_item_targets(target_type, target_id)
    `)
    .eq('plan_id', planId)
    .order('month')
  if (error) throw new Error(error.message)

  const lista = (items ?? []) as unknown as ItemMatriz[]
  const conteos: Record<string, ConteoItem> = {}
  for (const i of lista) conteos[i.id] = { asignados: 0, asistieron: 0, evaluados: 0, aprobados: 0 }
  if (lista.length) {
    const { data: inscritos, error: eIns } = await supabase
      .from('enrollments')
      .select('plan_item_id, asistencia, score, status')
      .in('plan_item_id', lista.map(i => i.id))
    if (eIns) throw new Error(eIns.message)
    for (const e of inscritos ?? []) {
      const c = conteos[e.plan_item_id as string]
      if (!c) continue
      c.asignados++
      if (asistio(e)) c.asistieron++
      if (e.score !== null && e.score !== undefined) {
        c.evaluados = (c.evaluados ?? 0) + 1
        if (Number(e.score) >= 70) c.aprobados = (c.aprobados ?? 0) + 1
      }
    }
  }
  return { items: lista, conteos }
}
