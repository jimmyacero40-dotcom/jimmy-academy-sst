import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { DIAS_POR_DEFECTO } from '@/lib/ventana'

export const dynamic = 'force-dynamic'

const PERIODICIDADES = ['once', 'monthly', 'quarterly', 'biannual', 'annual']
const RESPONSABLES = ['lider_sst', 'analista_sst', 'recurso_externo', 'eps', 'arl']
/** Cada cuántos meses cae una sesión según la frecuencia. Una vez no repite. */
const PASO_MESES: Record<string, number> = { monthly: 1, quarterly: 3, biannual: 6, annual: 12 }

const SELECT_ITEM = `
  id, month, scheduled_date, end_date, dias_vigencia, cerrado_at, periodicity, required, valid_days, estado, reinduccion, observaciones, modalidad, responsable, recursos, created_at,
  trainings(id, title, duration, category),
  plan_item_targets(id, target_type, target_id)
`

/**
 * Cambia frecuencia, responsable o recursos de una fila de la matriz. La fila
 * agrupa varios ítems (uno por mes), así que el cambio cae en todos ellos.
 *
 * Si la frecuencia es mensual, trimestral, semestral o anual, se proponen las
 * sesiones que faltan desde el primer mes de la fila: mensual llena todos los
 * meses que siguen; trimestral cada tres; y así. Lo que ya está en la fila no
 * se duplica. Devuelve los ítems nuevos para que la pantalla los muestre sin
 * recargar el plan.
 *
 * Solo se tocan ítems de este plan; un id ajeno hace fallar toda la petición.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const autorizacion = await requierePermiso('plan.editar')
  if (!autorizacion.authorized || !autorizacion.companyId) {
    return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const ids: unknown = body?.item_ids
  if (!Array.isArray(ids) || !ids.length || !ids.every(i => typeof i === 'string')) {
    return NextResponse.json({ error: 'item_ids es requerido' }, { status: 400 })
  }
  const itemIds = ids as string[]

  const cambios: Record<string, unknown> = {}
  if (body.periodicity !== undefined) {
    if (!PERIODICIDADES.includes(body.periodicity)) return NextResponse.json({ error: 'Frecuencia no válida' }, { status: 400 })
    cambios.periodicity = body.periodicity
  }
  if (body.responsable !== undefined) {
    if (body.responsable !== null && !RESPONSABLES.includes(body.responsable)) {
      return NextResponse.json({ error: 'Responsable no válido' }, { status: 400 })
    }
    cambios.responsable = body.responsable
  }
  if (body.recursos !== undefined) {
    const texto = body.recursos === null ? '' : String(body.recursos).trim().slice(0, 300)
    cambios.recursos = texto || null
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })

  // Los ítems de la fila, comprobando que sean de este plan y de la empresa.
  const { data: filas, error: errBusqueda } = await supabase
    .from('plan_items')
    .select('id, month, estado, training_id, periodicity, required, valid_days, modalidad, reinduccion, dias_vigencia, responsable, recursos, annual_plans!inner(company_id), plan_item_targets(target_type, target_id)')
    .eq('plan_id', params.id)
    .in('id', itemIds)
    .eq('annual_plans.company_id', autorizacion.companyId)
  if (errBusqueda) return NextResponse.json({ error: errBusqueda.message }, { status: 500 })
  if ((filas ?? []).length !== new Set(itemIds).size) {
    return NextResponse.json({ error: 'Algún ítem no pertenece a este plan' }, { status: 400 })
  }
  const fila = (filas ?? []) as any[]

  const { error } = await supabase.from('plan_items').update(cambios).in('id', itemIds)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // ── Sesiones que faltan según la frecuencia ──
  let creados: unknown[] = []
  const paso = cambios.periodicity !== undefined ? PASO_MESES[cambios.periodicity as string] : undefined
  const activos = fila.filter(i => i.estado !== 'cancelada')
  if (paso && activos.length) {
    const base = activos.reduce((a, b) => (b.month < a.month ? b : a))
    const ocupados = new Set(activos.map(i => i.month))
    const meses: number[] = []
    for (let m = base.month; m <= 12; m += paso) if (!ocupados.has(m)) meses.push(m)

    if (meses.length) {
      const dias = base.dias_vigencia ?? DIAS_POR_DEFECTO
      const { data: nuevos, error: eNuevos } = await supabase
        .from('plan_items')
        .insert(meses.map(month => ({
          plan_id: params.id,
          training_id: base.training_id,
          month,
          scheduled_date: null,
          end_date: null,
          dias_vigencia: dias,
          periodicity: cambios.periodicity,
          required: base.required,
          valid_days: base.valid_days,
          estado: 'pendiente',
          modalidad: base.modalidad,
          reinduccion: base.reinduccion,
          observaciones: null,
          responsable: cambios.responsable !== undefined ? cambios.responsable : base.responsable,
          recursos: cambios.recursos !== undefined ? cambios.recursos : base.recursos,
        })))
        .select('id')
      if (eNuevos) return NextResponse.json({ error: eNuevos.message }, { status: 500 })

      const publico = (base.plan_item_targets ?? [])[0] ?? { target_type: 'all', target_id: null }
      const { error: eTargets } = await supabase.from('plan_item_targets').insert(
        (nuevos ?? []).map(n => ({ plan_item_id: n.id, target_type: publico.target_type, target_id: publico.target_id ?? null })),
      )
      if (eTargets) return NextResponse.json({ error: eTargets.message }, { status: 500 })

      const { data: completos } = await supabase
        .from('plan_items').select(SELECT_ITEM).in('id', (nuevos ?? []).map(n => n.id)).order('month')
      creados = completos ?? []
    }
  }

  return NextResponse.json({ ok: true, actualizados: itemIds.length, creados })
}
