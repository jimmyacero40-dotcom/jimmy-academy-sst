import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { esFirmaValida } from '@/lib/salud'
import { createHash } from 'crypto'

/**
 * El trabajador firma una recomendación que SST le publicó.
 *
 * La firma la pone él, después de confirmar que leyó. Puede usar la firma que
 * ya tiene registrada en su perfil (un clic) o dibujar una. Lo que firma se
 * guarda como texto y como imagen, pero la imagen se guarda una sola vez por
 * cada versión de firma (salud_firmas_imagen): la recomendación apunta a ella
 * por su huella. La ruta solo acepta sus propias recomendaciones pendientes, y
 * una vez firmada no se vuelve a firmar ni se sobreescribe.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== 'string') return NextResponse.json({ error: 'Falta la recomendación' }, { status: 400 })
  if (b.confirmo !== true) return NextResponse.json({ error: 'Confirme que leyó la recomendación' }, { status: 400 })

  const { data: pendiente } = await supabase.from('salud_recomendaciones').select('id, texto, company_id')
    .eq('id', b.id).eq('user_id', user.id).eq('estado', 'por_firmar').is('firmada_at', null).maybeSingle()
  if (!pendiente) return NextResponse.json({ error: 'Esa recomendación ya no está pendiente de firma' }, { status: 409 })

  // La imagen con que firma: la registrada en su perfil, o la que dibuja ahora.
  let imagen: string
  let origen: 'registrada' | 'dibujada'
  if (b.usarRegistrada === true) {
    const { data: registrada } = await supabase.from('signatures').select('signature_data')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!esFirmaValida(registrada?.signature_data)) {
      return NextResponse.json({ error: 'Todavía no tiene una firma registrada. Dibuje su firma' }, { status: 400 })
    }
    imagen = registrada!.signature_data
    origen = 'registrada'
  } else {
    if (!esFirmaValida(b.firma)) return NextResponse.json({ error: 'Dibuje su firma antes de firmar' }, { status: 400 })
    imagen = b.firma
    origen = 'dibujada'
  }

  // Lo que se firma es el texto tal como lo vio: se guarda su huella y, con ella,
  // la cédula y la IP de quien firmó. Así la firma se puede demostrar después.
  const huella = createHash('sha256').update(pendiente.texto, 'utf8').digest('hex')
  const huellaImagen = createHash('sha256').update(imagen, 'utf8').digest('hex')
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null

  const { error: errImagen } = await supabase.from('salud_firmas_imagen').upsert({
    huella: huellaImagen, company_id: pendiente.company_id, user_id: user.id, imagen,
  }, { onConflict: 'huella', ignoreDuplicates: true })
  if (errImagen) return NextResponse.json({ error: errImagen.message }, { status: 500 })

  const { data, error } = await supabase.from('salud_recomendaciones')
    .update({
      estado: 'firmada',
      firma_imagen_huella: huellaImagen,
      firma_origen: origen,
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
    .is('firmada_at', null)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) {
    return NextResponse.json({ error: 'Esa recomendación ya no está pendiente de firma' }, { status: 409 })
  }
  return NextResponse.json({ ok: true })
}
