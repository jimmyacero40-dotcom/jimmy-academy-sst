import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { autorizadoIntegracion } from '@/lib/integracion'

export const dynamic = 'force-dynamic'

// Gestión pregunta por el estado actual de sus hallazgos (reconciliación / cierre).
// Para los aceptados, el estado real es el de la Matriz (ABIERTA/EN PROCESO/CERRADA).
export async function POST(req: Request) {
  if (!autorizadoIntegracion(req)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const ids: string[] = Array.isArray(body?.external_ids) ? body.external_ids.filter(Boolean).slice(0, 500) : []
  if (!ids.length) return NextResponse.json({ estados: [] })

  const { data: hs } = await supabase
    .from('integracion_hallazgos')
    .select('external_id, estado, matriz_numero, matriz_registro_id, motivo_rechazo')
    .in('external_id', ids)

  const regIds = (hs ?? []).map(h => h.matriz_registro_id).filter(Boolean)
  const estadoMatriz = new Map<string, string>()
  if (regIds.length) {
    const { data: regs } = await supabase.from('matriz_registros').select('id, estado').in('id', regIds)
    for (const r of regs ?? []) estadoMatriz.set(r.id, r.estado)
  }

  const estados = (hs ?? []).map(h => {
    // decision: lo que hay que persistir en Gestión
    let decision: 'aceptado' | 'rechazado' | undefined
    let estado_mejora: string | undefined
    if (h.estado === 'aceptado') { decision = 'aceptado'; estado_mejora = (h.matriz_registro_id && estadoMatriz.get(h.matriz_registro_id)) || 'ABIERTA' }
    else if (h.estado === 'rechazado') decision = 'rechazado'
    return { external_id: h.external_id, decision, numero: h.matriz_numero ?? undefined, estado_mejora, motivo: h.motivo_rechazo ?? undefined }
  })
  return NextResponse.json({ estados })
}
