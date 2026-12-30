import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { esFirmaValida } from '@/lib/salud'
import { createHash } from 'crypto'

/**
 * El trabajador firma su observación de comportamiento (AVC-FR32).
 *
 * La firma la pone él, después de confirmar que leyó lo observado. Puede usar la
 * firma que ya tiene registrada en su perfil (un clic) o dibujar una. Queda
 * guardada con la huella de lo que firmó, la fecha y la IP, para poder demostrar
 * después que la aceptó. Solo firma sus propias observaciones pendientes; una vez
 * firmada no se vuelve a firmar ni se sobreescribe.
 */

/** Lo que el trabajador lee y firma. Si cambia después, la huella ya no coincide. */
function contenidoFirmado(o: Record<string, unknown>): string {
  return JSON.stringify({
    consecutivo: o.consecutivo, fecha: o.fecha, hora: o.hora,
    descripcion_actividad: o.descripcion_actividad, observador_nombre: o.observador_nombre,
    puntajes: o.puntajes, observaciones: o.observaciones, total: o.total, nivel: o.nivel,
    intervenciones: o.intervenciones, mensaje_clave: o.mensaje_clave, respuesta_compromiso: o.respuesta_compromiso,
  })
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user?.id || !user.company_id) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== 'string') return NextResponse.json({ error: 'Falta la observación' }, { status: 400 })
  if (b.confirmo !== true) return NextResponse.json({ error: 'Confirme que leyó lo observado' }, { status: 400 })

  const { data: pendiente } = await supabase.from('obc_observaciones').select('*')
    .eq('id', b.id).eq('company_id', user.company_id).eq('observado_user_id', user.id)
    .is('firmada_at', null).maybeSingle()
  if (!pendiente) return NextResponse.json({ error: 'Esa observación ya no está pendiente de su firma' }, { status: 409 })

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

  const huella = createHash('sha256').update(contenidoFirmado(pendiente), 'utf8').digest('hex')
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null

  const { data, error } = await supabase.from('obc_observaciones')
    .update({
      firma_observado: imagen,
      firma_observado_origen: origen,
      firmada_at: new Date().toISOString(),
      firmada_nombre: user.name ?? null,
      firma_huella: huella,
      firma_ip: ip,
    })
    .eq('id', b.id)
    .eq('observado_user_id', user.id)
    .is('firmada_at', null)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Esa observación ya no está pendiente de su firma' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
