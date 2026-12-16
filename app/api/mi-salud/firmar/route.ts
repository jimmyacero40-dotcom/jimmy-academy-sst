import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { esFirmaValida } from '@/lib/salud'
import { createHash } from 'crypto'

/**
 * El trabajador firma una recomendación que SST le publicó.
 *
 * La firma la pone él, con su trazo, después de confirmar que leyó. La ruta
 * solo acepta sus propias recomendaciones pendientes, y una vez firmada no se
 * vuelve a firmar ni se sobreescribe: la condición de la consulta lo asegura.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== 'string') return NextResponse.json({ error: 'Falta la recomendación' }, { status: 400 })
  if (b.confirmo !== true) return NextResponse.json({ error: 'Confirme que leyó la recomendación' }, { status: 400 })
  if (!esFirmaValida(b.firma)) return NextResponse.json({ error: 'Dibuje su firma antes de firmar' }, { status: 400 })

  // Lo que se firma es el texto tal como lo vio: se guarda su huella y, con ella,
  // la cédula y la IP de quien firmó. Así la firma se puede demostrar después.
  const { data: pendiente } = await supabase.from('salud_recomendaciones').select('id, texto')
    .eq('id', b.id).eq('user_id', user.id).eq('estado', 'por_firmar').is('firma', null).maybeSingle()
  if (!pendiente) return NextResponse.json({ error: 'Esa recomendación ya no está pendiente de firma' }, { status: 409 })
  const huella = createHash('sha256').update(pendiente.texto, 'utf8').digest('hex')
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null

  const { data, error } = await supabase.from('salud_recomendaciones')
    .update({
      estado: 'firmada',
      firma: b.firma,
      firmada_at: new Date().toISOString(),
      firmada_nombre: user.name ?? null,
      firma_huella: huella,
      firma_ip: ip,
      firma_cedula: user.cedula ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', b.id)
    .eq('user_id', user.id)
    .eq('estado', 'por_firmar')
    .is('firma', null)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) {
    return NextResponse.json({ error: 'Esa recomendación ya no está pendiente de firma' }, { status: 409 })
  }
  return NextResponse.json({ ok: true })
}
