import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { autorizadoIntegracion, descripcionDeHallazgo } from '@/lib/integracion'

export const dynamic = 'force-dynamic'

// Resuelve la empresa (contratista) por NIT; si no existe, la crea.
async function resolverCompany(nit?: string, nombre?: string): Promise<string | null> {
  const nitLimpio = (nit || '').trim()
  if (nitLimpio) {
    const { data } = await supabase.from('companies').select('id').eq('nit', nitLimpio).maybeSingle()
    if (data) return data.id
  }
  if (!nitLimpio && !(nombre || '').trim()) return null
  const { data: creada } = await supabase
    .from('companies').insert({ name: (nombre || `Contratista ${nitLimpio}`).trim(), nit: nitLimpio || null })
    .select('id').maybeSingle()
  return creada?.id ?? null
}

// Recibe hallazgos NO CUMPLE desde Gestión de Contratistas (bandeja de la Matriz).
// Idempotente por external_id: reenviar el mismo no duplica ni pisa su estado.
export async function POST(req: Request) {
  if (!autorizadoIntegracion(req)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const hallazgos = Array.isArray(body?.hallazgos) ? body.hallazgos : []
  if (!hallazgos.length) return NextResponse.json({ error: 'sin hallazgos' }, { status: 400 })

  const resultados: { external_id: string | null; ok: boolean; estado?: string; matriz_numero?: string | null; duplicado?: boolean; motivo?: string }[] = []
  for (const h of hallazgos) {
    if (!h.external_id) { resultados.push({ external_id: null, ok: false, motivo: 'falta external_id' }); continue }
    const { data: existente } = await supabase
      .from('integracion_hallazgos').select('estado, matriz_numero').eq('external_id', h.external_id).maybeSingle()
    if (existente) { resultados.push({ external_id: h.external_id, ok: true, estado: existente.estado, matriz_numero: existente.matriz_numero, duplicado: true }); continue }

    const companyId = await resolverCompany(h.contratista_nit, h.contratista_nombre)
    const { error } = await supabase.from('integracion_hallazgos').insert({
      external_id: h.external_id, company_id: companyId,
      contratista_nit: h.contratista_nit ?? null, contratista_nombre: h.contratista_nombre ?? null,
      inspeccion_id: h.inspeccion_id ?? null, inspeccion_fecha: h.inspeccion_fecha || null, zona: h.zona ?? null,
      // Los cuatro campos del ítem, cada uno en su sitio. Son opcionales:
      // mientras la plataforma de contratistas siga mandando solo
      // «descripcion», esa se trata como el criterio y la descripción se
      // arma igual, diciendo que ese requisito no se cumplió.
      criterio: h.criterio ?? null, observacion: h.observacion ?? null,
      respuesta: h.respuesta ?? null, item: h.item ?? h.numeral ?? null,
      descripcion: descripcionDeHallazgo(h) || h.descripcion || null,
      propuesta: h.propuesta ?? null, inspector: h.inspector ?? null, evidencia: h.evidencia ?? null,
      estado: 'pendiente_revision',
    })
    resultados.push({ external_id: h.external_id, ok: !error, estado: 'pendiente_revision', motivo: error?.message })
  }
  return NextResponse.json({ ok: true, resultados })
}
