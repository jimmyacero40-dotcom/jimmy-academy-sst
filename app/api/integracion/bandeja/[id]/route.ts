import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { notificarGestion, siguienteConsecutivo } from '@/lib/integracion'

export const dynamic = 'force-dynamic'
const ROLES = ['superadmin', 'admin', 'analista_sst']
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']
const mesDe = (f: string) => { try { return MESES[new Date(f + 'T12:00:00').getMonth()] } catch { return null } }

// SST acepta o rechaza un hallazgo externo.
// Aceptar → crea el registro OFICIAL en matriz_registros con su consecutivo.
// Ambos avisan de vuelta a Gestión (consecutivo o motivo de rechazo).
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }

  const { data: h } = await supabase.from('integracion_hallazgos').select('*').eq('id', params.id).maybeSingle()
  if (!h) return NextResponse.json({ error: 'no encontrado' }, { status: 404 })
  if (h.estado !== 'pendiente_revision') return NextResponse.json({ error: `Ya fue revisado (${h.estado})`, estado: h.estado }, { status: 409 })

  const now = new Date().toISOString()
  const sello = { revisado_por: user.id, revisado_por_nombre: user.name ?? null, revisado_at: now, updated_at: now }

  // ── Rechazar ──
  if (b.accion === 'rechazar') {
    const motivo = String(b.motivo ?? '').trim()
    if (!motivo) return NextResponse.json({ error: 'Escribe el motivo del rechazo' }, { status: 400 })
    await supabase.from('integracion_hallazgos').update({ ...sello, estado: 'rechazado', motivo_rechazo: motivo }).eq('id', h.id)
    await notificarGestion({ external_id: h.external_id, decision: 'rechazado', motivo })
    return NextResponse.json({ ok: true, estado: 'rechazado' })
  }

  // ── Aceptar ──
  let companyId: string | null = h.company_id
  if (!companyId && h.contratista_nit) {
    const { data } = await supabase.from('companies').select('id').eq('nit', String(h.contratista_nit).trim()).maybeSingle()
    companyId = data?.id ?? null
  }
  if (!companyId) return NextResponse.json({ error: 'No se pudo resolver la empresa del contratista (NIT)' }, { status: 400 })

  const fecha = String(h.inspeccion_fecha || now.slice(0, 10)).slice(0, 10)
  const numero = await siguienteConsecutivo(supabase, companyId)
  const { data: reg, error } = await supabase.from('matriz_registros').insert({
    company_id: companyId, numero, mes: mesDe(fecha), fecha, zona: h.zona || null,
    descripcion: h.descripcion, origen: 'Inspección de contratista (AVC-FR33)', tipo_accion: 'CORRECTIVA',
    propuesta: h.propuesta || null, foto_antes: 'Registro fotográfico en la inspección', prioridad: 'MEDIA',
    fecha_solicitud: fecha, estado: 'ABIERTA',
    observaciones: `Hallazgo de inspección de contratista${h.inspector ? ` (Inspector: ${h.inspector})` : ''}.`,
    origen_dato: 'integracion', integracion_external_id: h.external_id,
    editado_por_nombre: user.name ?? null, editado_at: now, movido_at: now,
  }).select('id').single()
  if (error) {
    const repetido = /duplicate key/i.test(error.message)
    return NextResponse.json({ error: repetido ? `El consecutivo ${numero} ya existe, intenta de nuevo` : error.message }, { status: repetido ? 409 : 500 })
  }

  await supabase.from('integracion_hallazgos').update({ ...sello, estado: 'aceptado', matriz_numero: numero, matriz_registro_id: reg.id }).eq('id', h.id)
  await notificarGestion({ external_id: h.external_id, decision: 'aceptado', numero, estado_mejora: 'ABIERTA' })
  return NextResponse.json({ ok: true, estado: 'aceptado', numero })
}
