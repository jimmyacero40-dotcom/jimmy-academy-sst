import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

/** Una observación completa, con sus firmas, para descargar la hoja en PDF. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('inspecciones.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { data, error } = await supabase.from('obc_observaciones')
    .select('*').eq('id', params.id).eq('company_id', companyId).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Esa observación no existe' }, { status: 404 })
  return NextResponse.json(data)
}

/**
 * Borra una observación, con el mismo permiso que borrar una inspección. Es un
 * registro de lo que se vio; por eso solo lo puede quitar quien tiene
 * inspecciones.eliminar (el superadministrador, siempre).
 */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('inspecciones.eliminar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })

  const { data: obs } = await supabase.from('obc_observaciones')
    .select('consecutivo').eq('id', params.id).eq('company_id', companyId).maybeSingle()
  if (!obs) return NextResponse.json({ error: 'Esa observación no existe' }, { status: 404 })

  const { error } = await supabase.from('obc_observaciones').delete().eq('id', params.id).eq('company_id', companyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, consecutivo: obs.consecutivo })
}
