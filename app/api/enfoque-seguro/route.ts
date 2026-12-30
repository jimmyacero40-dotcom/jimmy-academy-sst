import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'

/**
 * Las observaciones de comportamiento de la propia persona que las pide: su
 * inspección, sus puntajes y lo que debe mejorar, y si ya firmó. No devuelve las
 * de nadie más, ni la firma de quien observó, ni el PDF: la hoja es de SST.
 */
const CAMPOS = [
  'id', 'consecutivo', 'fecha', 'hora', 'descripcion_actividad', 'observador_nombre', 'observador_cargo',
  'puntajes', 'observaciones', 'total', 'nivel', 'intervenciones', 'mensaje_clave', 'respuesta_compromiso',
  'firmada_at', 'firmada_nombre', 'created_at',
].join(', ')

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.id || !user.company_id) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { data, error } = await supabase.from('obc_observaciones')
    .select(CAMPOS)
    .eq('company_id', user.company_id)
    .eq('observado_user_id', user.id)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Su firma registrada, para firmar con un clic. Es la suya: no la de nadie más.
  const { data: registrada } = await supabase.from('signatures').select('signature_data')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()

  return NextResponse.json({
    observaciones: data ?? [],
    firma_registrada: registrada?.signature_data ?? null,
  })
}
