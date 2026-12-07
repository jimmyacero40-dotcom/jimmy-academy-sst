import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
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

  /*
   * ── Aceptar ──
   *
   * El hallazgo entra a la matriz de la empresa contratante, no a la del
   * contratista. Antes se resolvía la empresa por el NIT del contratista, así
   * que cada contratista estrenaba una matriz vacía y el consecutivo arrancaba
   * en R-01 mientras la matriz real iba en R-182. El contratista es un dato
   * del hallazgo —queda como responsable y en las observaciones—, no el dueño
   * de la Matriz de Mejoras.
   */
  const companyId = (await getActiveCompanyId()) ?? (user as any).company_id ?? null
  if (!companyId) return NextResponse.json({ error: 'No hay empresa activa' }, { status: 400 })

  const fecha = String(b.fecha || h.inspeccion_fecha || now.slice(0, 10)).slice(0, 10)
  const numero = await siguienteConsecutivo(supabase, companyId)

  const texto = (v: unknown) => {
    const s = String(v ?? '').trim()
    return s ? s.toUpperCase() : null
  }
  const contratista = h.contratista_nombre || h.contratista_nit || null

  const { data: reg, error } = await supabase.from('matriz_registros').insert({
    company_id: companyId, numero, mes: mesDe(fecha), fecha,
    // Lo que SST completa al aceptar; si no lo llena, se deja lo que traía.
    zona: texto(b.zona) ?? (h.zona ? String(h.zona).toUpperCase() : null),
    tarea: texto(b.tarea),
    descripcion: String(b.descripcion ?? h.descripcion ?? '').trim() || h.descripcion,
    origen: texto(b.origen) ?? 'INSPECCIÓN A CONTRATISTAS',
    tipo_accion: texto(b.tipo_accion) ?? 'CORRECTIVA',
    propuesta: String(b.propuesta ?? h.propuesta ?? '').trim() || null,
    foto_antes: 'Registro fotográfico en la inspección',
    prioridad: texto(b.prioridad) ?? 'MEDIA',
    fecha_solicitud: fecha,
    responsable: texto(b.responsable) ?? (contratista ? String(contratista).toUpperCase() : null),
    fecha_compromiso: b.fecha_compromiso || null,
    estado: 'ABIERTA',
    observaciones: [
      `Hallazgo de inspección a contratistas${contratista ? ` · ${contratista}` : ''}`
        + `${h.inspector ? ` · Inspector: ${h.inspector}` : ''}.`,
      String(b.observaciones ?? '').trim() || null,
    ].filter(Boolean).join('\n'),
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

/**
 * Borrar un hallazgo de la bandeja. Solo el superadministrador.
 *
 * Es para limpiar pruebas de la integración. Si el hallazgo ya creó su
 * registro en la Matriz de Mejoras, no se borra de una: ese registro es parte
 * de la matriz y puede tener gestión encima. Hay que pedirlo aparte, a
 * sabiendas, con `?con_registro=1`.
 */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser()
  if (!user || user.role !== 'superadmin') {
    return NextResponse.json({ error: 'Solo el superadministrador puede borrar hallazgos' }, { status: 403 })
  }

  const { data: h } = await supabase.from('integracion_hallazgos')
    .select('id, matriz_numero, matriz_registro_id').eq('id', params.id).maybeSingle()
  if (!h) return NextResponse.json({ error: 'no encontrado' }, { status: 404 })

  const conRegistro = new URL(req.url).searchParams.get('con_registro') === '1'
  if (h.matriz_registro_id && !conRegistro) {
    return NextResponse.json({
      error: `Ese hallazgo ya está en la Matriz de Mejoras como ${h.matriz_numero}. `
        + 'Borrarlo aquí no quita el registro de la matriz.',
      matriz_numero: h.matriz_numero,
      necesita_confirmacion: true,
    }, { status: 409 })
  }
  if (h.matriz_registro_id && conRegistro) {
    await supabase.from('matriz_registros').delete().eq('id', h.matriz_registro_id)
  }

  const { error } = await supabase.from('integracion_hallazgos').delete().eq('id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, borro_registro: !!(h.matriz_registro_id && conRegistro) })
}
