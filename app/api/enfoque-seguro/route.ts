import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'

/**
 * Las observaciones de comportamiento de la propia persona que las pide: su
 * inspección, sus puntajes y lo que debe mejorar. No devuelve las de nadie más.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user?.id || !user.company_id) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { data, error } = await supabase.from('obc_observaciones')
    .select('*')
    .eq('company_id', user.company_id)
    .eq('observado_user_id', user.id)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ observaciones: data ?? [] })
}
