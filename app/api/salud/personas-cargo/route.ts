import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

/**
 * Asigna a una persona su cargo del profesiograma. De ese cargo salen sus
 * exámenes y sus alertas. El texto de cargo de la ficha se mantiene igual, para
 * que Personal y la matriz digan lo mismo.
 */
export async function PATCH(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.cargos.editar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No tiene permiso para asignar cargos' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  const userId = String(b.user_id ?? '')
  if (!userId) return NextResponse.json({ error: 'Falta la persona' }, { status: 400 })

  const { data: persona } = await supabase.from('users').select('id')
    .eq('id', userId).eq('company_id', companyId).eq('role', 'worker').maybeSingle()
  if (!persona) return NextResponse.json({ error: 'Persona no encontrada en esta empresa' }, { status: 404 })

  if (b.cargo_id === null || b.cargo_id === '') {
    const { error } = await supabase.from('users').update({ cargo_id: null }).eq('id', userId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  const { data: cargo } = await supabase.from('salud_cargos').select('id, nombre')
    .eq('id', String(b.cargo_id)).eq('company_id', companyId).maybeSingle()
  if (!cargo) return NextResponse.json({ error: 'Cargo no encontrado en el profesiograma' }, { status: 404 })

  const { error } = await supabase.from('users')
    .update({ cargo_id: cargo.id, cargo: cargo.nombre }).eq('id', userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
