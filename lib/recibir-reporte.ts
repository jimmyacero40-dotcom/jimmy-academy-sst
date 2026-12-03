import { supabaseAdmin as supabase } from '@/lib/supabase-admin'

/**
 * Dejar sellado quién recibió la solicitud, con su nombre y su firma.
 *
 * El formato AVC-FR54 pide «Nombre y firma de quien recibe la solicitud», y
 * dejarlo vacío es un hallazgo en una auditoría de procesos. Pero tampoco se
 * puede inventar: lo que se estampa es quién de verdad lo recibió, y eso es
 * quien abre la gestión —quien lo pasa a la matriz, lo adjunta a un hallazgo
 * o guarda la gestión por primera vez—.
 *
 * Se sella una sola vez. Si alguien ya quedó como quien recibió, no se pisa:
 * el acuse es de quien lo hizo y de cuándo, y reescribirlo cada vez que se
 * toca el reporte lo volvería un dato sin valor.
 *
 * La firma sale de la que esa persona registró en la plataforma. Si no tiene,
 * queda el nombre y el cargo, que ya es más que el espacio en blanco.
 */
export async function sellarRecibido(
  reporteId: string,
  user: { id: string; name?: string | null; cargo?: string | null; role?: string | null },
) {
  if (!reporteId || !user?.id) return

  const { data: actual } = await supabase.from('hse_reports')
    .select('recibe_nombre, recibe_firma').eq('id', reporteId).maybeSingle()
  if (!actual || actual.recibe_nombre) return

  // El cargo con el que firma: el confirmado en su perfil, si lo tiene.
  const { data: perfil } = await supabase.from('worker_profiles')
    .select('cargo_confirmado').eq('user_id', user.id).maybeSingle()
  const cargo = perfil?.cargo_confirmado || user.cargo || null

  const { data: firma } = await supabase.from('signatures')
    .select('signature_data').eq('user_id', user.id)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()

  await supabase.from('hse_reports').update({
    recibe_nombre: [user.name, cargo].filter(Boolean).join(' · ') || null,
    recibe_firma: firma?.signature_data ?? null,
    recibido_at: new Date().toISOString(),
    recibido_por: user.id,
    updated_at: new Date().toISOString(),
  }).eq('id', reporteId)
}
