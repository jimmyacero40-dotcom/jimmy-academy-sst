import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { cargarDatosPlan } from '@/lib/plan-datos'
import { informeDeRango, exportarInforme } from '@/lib/plan-informe'

export const dynamic = 'force-dynamic'

/**
 * Informe del plan por rango de fechas. Sin `formato` responde los datos (JSON)
 * para la pantalla; con `formato=xlsx` responde el archivo para bajar.
 * Solo el plan de la propia empresa.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('plan.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const desde = searchParams.get('desde') ?? ''
  const hasta = searchParams.get('hasta') ?? ''

  const { data: plan, error: errPlan } = await supabase
    .from('annual_plans')
    .select('id, name, year')
    .eq('id', params.id)
    .eq('company_id', companyId)
    .maybeSingle()
  if (errPlan) return NextResponse.json({ error: errPlan.message }, { status: 500 })
  if (!plan) return NextResponse.json({ error: 'Plan no encontrado' }, { status: 404 })

  let datos
  try {
    datos = await cargarDatosPlan(plan.id)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }

  let informe
  try {
    informe = informeDeRango(datos.items, datos.conteos, desde, hasta)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }

  if (searchParams.get('formato') !== 'xlsx') return NextResponse.json(informe)

  const buffer = await exportarInforme(informe, `${plan.name} ${plan.year}`)
  const nombre = `INFORME_FORMACION_${desde}_A_${hasta}.xlsx`
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
