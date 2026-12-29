import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { construirMatriz, type ItemMatriz } from '@/lib/plan-matriz'
import { exportarPlanMatriz } from '@/lib/plan-matriz-excel'

export const dynamic = 'force-dynamic'

/**
 * El plan anual en Excel, en la misma hoja de siempre. Solo el plan de la
 * propia empresa: un id de otra empresa responde como si no existiera.
 */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('plan.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { data: plan, error: errPlan } = await supabase
    .from('annual_plans')
    .select('id, name, year')
    .eq('id', params.id)
    .eq('company_id', companyId)
    .maybeSingle()
  if (errPlan) return NextResponse.json({ error: errPlan.message }, { status: 500 })
  if (!plan) return NextResponse.json({ error: 'Plan no encontrado' }, { status: 404 })

  const { data, error } = await supabase
    .from('plan_items')
    .select(`
      id, month, scheduled_date, estado, periodicity, observaciones,
      trainings(id, title),
      plan_item_targets(target_type, target_id)
    `)
    .eq('plan_id', plan.id)
    .order('month')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const bloques = construirMatriz((data ?? []) as unknown as ItemMatriz[])
  const buffer = await exportarPlanMatriz({ anio: plan.year, bloques })
  const nombre = `PLAN_DE_FORMACION_SST_${plan.year}.xlsx`

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
