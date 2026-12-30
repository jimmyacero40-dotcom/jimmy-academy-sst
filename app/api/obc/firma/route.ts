import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

/**
 * La firma que una persona tiene registrada en su perfil. Sirve para firmar
 * la observación sin dibujarla. Solo entrega firmas de personas de la empresa.
 */
export async function GET(req: NextRequest) {
  const { authorized, companyId, user } = await requierePermiso('inspecciones.crear')
  if (!authorized || !companyId || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const pedido = req.nextUrl.searchParams.get('user_id') ?? user.id
  const { data: persona } = await supabase.from('users').select('id')
    .eq('id', pedido).eq('company_id', companyId).maybeSingle()
  if (!persona) return NextResponse.json({ error: 'Esa persona no está en la empresa' }, { status: 404 })

  const { data } = await supabase.from('signatures').select('signature_data')
    .eq('user_id', pedido).order('created_at', { ascending: false }).limit(1).maybeSingle()
  return NextResponse.json({ firma: data?.signature_data ?? null })
}
