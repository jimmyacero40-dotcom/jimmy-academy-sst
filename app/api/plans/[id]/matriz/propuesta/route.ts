import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

/**
 * Quita una propuesta (la P) de la matriz. Solo si todavía no se programó y
 * nadie está asignado: una propuesta que ya tiene gente no se borra con un clic,
 * porque sería cambiarle el plan a personas que ya fueron convocadas.
 */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const autorizacion = await requierePermiso('plan.editar')
  if (!autorizacion.authorized || !autorizacion.companyId) {
    return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const itemId: unknown = body?.item_id
  if (typeof itemId !== 'string' || !itemId) {
    return NextResponse.json({ error: 'item_id es requerido' }, { status: 400 })
  }

  const { data: item, error: errBusqueda } = await supabase
    .from('plan_items')
    .select('id, estado, scheduled_date, annual_plans!inner(company_id, id)')
    .eq('id', itemId)
    .eq('plan_id', params.id)
    .eq('annual_plans.company_id', autorizacion.companyId)
    .maybeSingle()
  if (errBusqueda) return NextResponse.json({ error: errBusqueda.message }, { status: 500 })
  if (!item) return NextResponse.json({ error: 'La propuesta no existe en este plan' }, { status: 404 })

  if (item.estado !== 'pendiente' || item.scheduled_date) {
    return NextResponse.json({ error: 'Ya está programada. Ábrala para cambiarla.' }, { status: 409 })
  }

  const { count, error: errInscritos } = await supabase
    .from('enrollments')
    .select('id', { count: 'exact', head: true })
    .eq('plan_item_id', itemId)
  if (errInscritos) return NextResponse.json({ error: errInscritos.message }, { status: 500 })
  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: 'Ya tiene personas asignadas. Ábrala para cambiarla.' }, { status: 409 })
  }

  await supabase.from('plan_item_targets').delete().eq('plan_item_id', itemId)
  const { error } = await supabase.from('plan_items').delete().eq('id', itemId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
