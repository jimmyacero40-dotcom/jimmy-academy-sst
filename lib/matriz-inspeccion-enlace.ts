import { supabaseAdmin as supabase } from '@/lib/supabase-admin'

/**
 * Cuando un registro de la Matriz de Mejoras viene de una inspección (origen
 * "AVC-FR25 FR25-2026-002", o varios unidos con " · "), tiene dos enlaces que
 * hay que soltar al borrarlo:
 *
 *  - el hallazgo de la revisión que lo creó: queda DESCARTADO, para que no
 *    aparezca como "En la matriz" con un número que ya no existe. Se puede
 *    restaurar desde Hallazgos de inspecciones.
 *  - el número de la matriz en el campo "registro" de cada elemento inspeccionado.
 */
export async function liberarRegistroDeInspeccion(
  companyId: string,
  reg: { id: string; numero: string; origen: string | null },
) {
  const itemIds = new Set<string>()

  const { data: enlazados } = await supabase.from('inspeccion_hallazgos')
    .select('id, inspeccion_item_id').eq('company_id', companyId).eq('matriz_registro_id', reg.id)
  if (enlazados && enlazados.length) {
    await supabase.from('inspeccion_hallazgos').update({
      estado: 'descartado', matriz_numero: null, matriz_registro_id: null,
      grupo: null, revisado_at: new Date().toISOString(),
    }).in('id', enlazados.map((e: any) => e.id)).eq('company_id', companyId)
    for (const e of enlazados as any[]) if (e.inspeccion_item_id) itemIds.add(e.inspeccion_item_id)
  }

  // Los que vienen de antes de la revisión no tienen fila: se busca la inspección por su consecutivo.
  if (reg.origen?.startsWith('AVC-')) {
    const consecutivos = reg.origen.split(' · ')
      .map(p => p.replace(/^AVC-/, '').trim().split(/\s+/).pop())
      .filter(Boolean) as string[]
    if (consecutivos.length) {
      const { data: insp } = await supabase.from('inspecciones')
        .select('id').eq('company_id', companyId).in('consecutivo', consecutivos)
      const inspIds = (insp ?? []).map((x: any) => x.id)
      if (inspIds.length) {
        const { data: its } = await supabase.from('inspeccion_items').select('id').in('inspeccion_id', inspIds)
        for (const it of (its ?? []) as any[]) itemIds.add(it.id)
      }
    }
  }

  await quitarRegistroDeItems(reg.numero, [...itemIds])
}

/** Quita el número de la matriz del campo "registro" de los elementos indicados. */
export async function quitarRegistroDeItems(numero: string, itemIds: string[]) {
  if (!itemIds.length) return
  const { data: items } = await supabase.from('inspeccion_items').select('id, plan').in('id', itemIds)
  for (const it of (items ?? []) as any[]) {
    const plan: Record<string, any> = { ...(it.plan ?? {}) }
    let cambio = false
    for (const k of Object.keys(plan)) {
      if (plan[k]?.registro === numero) {
        const { registro, ...resto } = plan[k]
        plan[k] = resto
        cambio = true
      }
    }
    if (cambio) await supabase.from('inspeccion_items').update({ plan }).eq('id', it.id)
  }
}
