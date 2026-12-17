import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { hoyBogota } from '@/lib/salud'

/**
 * La casilla de recomendaciones de un examen es la fuente de lo que llega al
 * trabajador. Lo que se escribe o se pega en la matriz se publica solo:
 *
 * - Si el examen requiere firma (formato AVC-FR45 para firmar), queda «por
 *   firmar»: el trabajador lo revisa con SST y lo firma en Mi Salud.
 * - Si no la requiere, queda «divulgada»: el trabajador la ve en su cuenta y
 *   queda el registro de que se le divulgó, sin firma.
 *
 * Reglas:
 * - Texto vacío: no hace nada. Borrar la casilla no anula lo que ya se publicó.
 * - Hay una pendiente (por firmar o divulgada, todavía sin firma): se actualiza
 *   su texto y su estado, porque nadie la firmó.
 * - La última ya firmada tiene el mismo texto: no se duplica.
 * - Si el texto cambió después de firmar: se crea una versión nueva. La firmada
 *   queda como estaba, con lo que el trabajador firmó.
 */
export async function publicarRecomendacionDelExamen(args: {
  companyId: string; userId: string; examenId: string; texto: string | null | undefined
}): Promise<void> {
  const texto = (args.texto ?? '').trim()
  if (!texto) return

  const { data: examen, error: errEx } = await supabase.from('salud_examenes')
    .select('requiere_firma').eq('id', args.examenId).eq('company_id', args.companyId).maybeSingle()
  if (errEx) throw new Error(errEx.message)
  const estadoNuevo = examen?.requiere_firma === false ? 'divulgada' : 'por_firmar'

  const { data: previas, error } = await supabase.from('salud_recomendaciones')
    .select('id, texto, estado')
    .eq('examen_id', args.examenId).eq('company_id', args.companyId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const ahora = new Date().toISOString()
  const pendiente = (previas ?? []).find(r => r.estado === 'por_firmar' || r.estado === 'divulgada')
  if (pendiente) {
    if (pendiente.texto === texto && pendiente.estado === estadoNuevo) return
    const { error: errUpd } = await supabase.from('salud_recomendaciones')
      .update({ texto, estado: estadoNuevo, publicada_at: ahora, updated_at: ahora })
      .eq('id', pendiente.id).is('firmada_at', null)
    if (errUpd) throw new Error(errUpd.message)
    return
  }

  const ultimaFirmada = (previas ?? []).find(r => ['firmada', 'cumplida', 'no_aplica'].includes(r.estado))
  if (ultimaFirmada && ultimaFirmada.texto === texto) return

  const { error: errIns } = await supabase.from('salud_recomendaciones').insert({
    company_id: args.companyId,
    user_id: args.userId,
    examen_id: args.examenId,
    tipo: 'recomendacion',
    texto,
    fecha_emision: hoyBogota(),
    estado: estadoNuevo,
    publicada_at: ahora,
  })
  if (errIns) throw new Error(errIns.message)
}
