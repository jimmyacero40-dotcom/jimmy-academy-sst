import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

const PERIODICIDADES = ['once', 'monthly', 'quarterly', 'biannual', 'annual']
const RESPONSABLES = ['lider_sst', 'analista_sst', 'recurso_externo', 'eps', 'arl']

/**
 * Cambia frecuencia, responsable o recursos de una fila de la matriz. La fila
 * agrupa varios ítems (uno por mes), así que el cambio cae en todos ellos.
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

  const { data: propios, error: errBusqueda } = await supabase
    .from('plan_items')
    .select('id, annual_plans!inner(company_id)')
    .eq('plan_id', params.id)
    .in('id', ids as string[])
    .eq('annual_plans.company_id', autorizacion.companyId)
  if (errBusqueda) return NextResponse.json({ error: errBusqueda.message }, { status: 500 })
  if ((propios ?? []).length !== new Set(ids as string[]).size) {
    return NextResponse.json({ error: 'Algún ítem no pertenece a este plan' }, { status: 400 })
  }

  const { error } = await supabase.from('plan_items').update(cambios).in('id', ids as string[])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, actualizados: ids.length })
}
