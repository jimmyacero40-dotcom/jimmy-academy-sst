import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'

/**
 * El trabajador escoge su cargo al entrar a la empresa. Solo se escoge una vez:
 * si se equivocó, lo corrige talento humano o SST desde el profesiograma.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { data: yo } = await supabase.from('users').select('id, cargo_id, company_id').eq('id', user.id).single()
  if (yo?.cargo_id) {
    return NextResponse.json({
      error: 'Su cargo ya está registrado. Si no es el correcto, escriba a talento humano o a SST.',
    }, { status: 409 })
  }

  const b = await req.json().catch(() => ({}))
  const cargoId = String(b.cargo_id ?? '')
  if (!cargoId) return NextResponse.json({ error: 'Escoja su cargo' }, { status: 400 })

  const { data: cargo } = await supabase.from('salud_cargos').select('id, nombre')
    .eq('id', cargoId).eq('company_id', yo?.company_id ?? '').eq('activo', true).maybeSingle()
  if (!cargo) return NextResponse.json({ error: 'Ese cargo no está en el profesiograma de la empresa' }, { status: 400 })

  const { error } = await supabase.from('users')
    .update({ cargo_id: cargo.id, cargo: cargo.nombre }).eq('id', user.id).is('cargo_id', null)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, cargo: cargo.nombre })
}
