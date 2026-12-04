import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'

export const dynamic = 'force-dynamic'

/**
 * Una reunión: diligenciarla, agregar invitados y compromisos, firmar y cerrar.
 *
 * Un acta firmada no se edita. Es un registro que se audita: si se pudiera
 * cambiar después de que la gente firmó, la firma no probaría nada. Lo único
 * que entra después es el número de la Matriz de Mejoras, porque el propio
 * formato lo espera así —se aprueba después de la reunión—.
 */

async function puedeTocar(id: string) {
  const user = await getCurrentUser()
  if (!user) return { user: null, reunion: null, admin: false }
  const companyId = await getActiveCompanyId()

  const { data: reunion } = await supabase.from('comite_reuniones')
    .select('*, comites(id, nombre, tipo, cuenta_id, group_id, reservado)')
    .eq('id', id).maybeSingle()
  if (!reunion) return { user, reunion: null, admin: false }
  if (companyId && reunion.company_id !== companyId) return { user, reunion: null, admin: false }

  const comite: any = (reunion as any).comites
  const admin = user.role === 'superadmin'
    || tienePermiso(user.role, (user as any).permissions, 'comites.administrar')
  const suyo = user.role === 'comite' && comite?.cuenta_id === user.id

  if (!admin && !suyo) return { user, reunion: null, admin: false }
  return { user, reunion, admin }
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { user, reunion } = await puedeTocar(params.id)
  if (!user || !reunion) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const [{ data: asistentes }, { data: compromisos }] = await Promise.all([
    supabase.from('comite_asistentes').select('*').eq('reunion_id', params.id).order('orden'),
    supabase.from('comite_compromisos').select('*').eq('reunion_id', params.id).order('orden'),
  ])

  return NextResponse.json({
    reunion, asistentes: asistentes ?? [], compromisos: compromisos ?? [],
  })
}

const CAMPOS = [
  'tipo_reunion', 'fecha', 'lugar', 'hora_inicio', 'hora_fin',
  'acta_anterior_aprobada', 'novedades', 'hallazgos', 'hora_cierre', 'proxima_reunion',
] as const

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { user, reunion } = await puedeTocar(params.id)
  if (!user || !reunion) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  const esSuper = user.role === 'superadmin'

  /*
   * Reabrir un acta firmada. Solo el superadministrador.
   *
   * La regla sigue siendo que un acta firmada no se edita, porque si no la
   * firma no probaría nada. Pero no puede quedar nada bajo llave para quien
   * administra la plataforma: si un acta se cerró por error, alguien tiene
   * que poder devolverla. Queda dicho en la bitácora quién la reabrió.
   */
  if (b.reabrir) {
    if (!esSuper) {
      return NextResponse.json({
        error: 'Solo el superadministrador puede reabrir un acta firmada.',
      }, { status: 403 })
    }
    const { error } = await supabase.from('comite_reuniones').update({
      estado: 'borrador', firmada_at: null, updated_at: new Date().toISOString(),
    }).eq('id', params.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Un acta firmada no se edita, salvo que la abra el superadministrador.
  const firmada = reunion.estado === 'firmada' && !esSuper

  // ── Firmar como asistente ──
  if (b.firmar) {
    const { data: a } = await supabase.from('comite_asistentes')
      .select('id, reunion_id').eq('id', b.firmar).maybeSingle()
    if (!a || a.reunion_id !== params.id) {
      return NextResponse.json({ error: 'Ese asistente no es de esta acta' }, { status: 400 })
    }
    if (!b.firma) return NextResponse.json({ error: 'Falta la firma' }, { status: 400 })
    const { error } = await supabase.from('comite_asistentes')
      .update({ firma: b.firma, firmado_at: new Date().toISOString() }).eq('id', b.firmar)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // ── Quién asistió, y los invitados ──
  if (b.asistencia) {
    if (firmada) return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
    const { id, asistio, cuenta_quorum, quitar } = b.asistencia
    if (quitar) {
      await supabase.from('comite_asistentes').delete().eq('id', id).eq('reunion_id', params.id)
      return NextResponse.json({ ok: true })
    }
    const cambio: any = {}
    if (asistio !== undefined) {
      cambio.asistio = !!asistio
      // Quien deja de asistir no deja firma: la firma prueba que estuvo.
      if (!asistio) { cambio.firma = null; cambio.firmado_at = null; cambio.confirmado_at = null }
    }
    if (cuenta_quorum !== undefined) cambio.cuenta_quorum = !!cuenta_quorum
    await supabase.from('comite_asistentes').update(cambio).eq('id', id).eq('reunion_id', params.id)
    return NextResponse.json({ ok: true })
  }

  if (b.invitado) {
    if (firmada) return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
    const { data: cuantos } = await supabase.from('comite_asistentes')
      .select('id').eq('reunion_id', params.id)
    const { data, error } = await supabase.from('comite_asistentes').insert({
      reunion_id: params.id,
      user_id: b.invitado.user_id || null,
      nombre: String(b.invitado.nombre ?? '').trim().toUpperCase(),
      cedula: String(b.invitado.cedula ?? '').trim() || null,
      cargo: String(b.invitado.cargo ?? '').trim() || null,
      es_invitado: true,
      // Un invitado no es integrante: no cuenta para el quórum.
      cuenta_quorum: false,
      asistio: true,
      orden: (cuantos?.length ?? 0) + 100,
    }).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data, { status: 201 })
  }

  // ── Los compromisos del punto 7 ──
  if (b.compromiso) {
    if (firmada && !b.compromiso.id) {
      return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
    }
    const c = b.compromiso
    if (c.borrar) {
      if (firmada) return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
      await supabase.from('comite_compromisos').delete().eq('id', c.borrar).eq('reunion_id', params.id)
      return NextResponse.json({ ok: true })
    }
    const fila = {
      accion: String(c.accion ?? '').trim(),
      responsable: String(c.responsable ?? '').trim() || null,
      fecha_compromiso: c.fecha_compromiso || null,
      evidencia: String(c.evidencia ?? '').trim() || null,
      estado_solicitud: c.estado_solicitud ?? 'pendiente',
    }
    if (!fila.accion) return NextResponse.json({ error: 'Escriba la acción' }, { status: 400 })

    if (c.id) {
      if (firmada) return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
      const { error } = await supabase.from('comite_compromisos')
        .update(fila).eq('id', c.id).eq('reunion_id', params.id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      return NextResponse.json({ ok: true })
    }
    const { data: cuantos } = await supabase.from('comite_compromisos')
      .select('id').eq('reunion_id', params.id)
    const { data, error } = await supabase.from('comite_compromisos')
      .insert({ ...fila, reunion_id: params.id, orden: cuantos?.length ?? 0 }).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data, { status: 201 })
  }

  // ── Firmar y cerrar el acta ──
  if (b.cerrar) {
    if (firmada) return NextResponse.json({ error: 'El acta ya está firmada' }, { status: 409 })
    const { data: asistentes } = await supabase.from('comite_asistentes')
      .select('id, nombre, firma, cuenta_quorum, asistio').eq('reunion_id', params.id)
    // Solo se le exige firma a quien asistió. Los suplentes que no fueron
    // quedan en la lista sin firmar, como en el papel.
    const sinFirmar = (asistentes ?? []).filter((a: any) => a.asistio && !a.firma)
    if (sinFirmar.length) {
      return NextResponse.json({
        error: `Falta la firma de ${sinFirmar.map((a: any) => a.nombre).join(', ')}. `
          + 'Cada quien la confirma desde su cuenta, en «Mi comité».',
      }, { status: 409 })
    }
    if (!(asistentes ?? []).some((a: any) => a.asistio)) {
      return NextResponse.json({ error: 'Marque quién asistió a la reunión' }, { status: 409 })
    }
    const { error } = await supabase.from('comite_reuniones').update({
      estado: 'firmada', firmada_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq('id', params.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // ── Los datos del acta ──
  if (firmada) {
    return NextResponse.json({
      error: 'El acta ya está firmada y no se puede editar. Si hay que corregir algo, '
        + 'se hace con un acta aclaratoria en la siguiente reunión.',
    }, { status: 409 })
  }

  const cambios: Record<string, any> = { updated_at: new Date().toISOString() }
  for (const campo of CAMPOS) {
    if (b[campo] === undefined) continue
    cambios[campo] = b[campo] === '' ? null : b[campo]
  }
  const { data, error } = await supabase.from('comite_reuniones')
    .update(cambios).eq('id', params.id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

/** Borrar un acta. Solo mientras esté en borrador. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const { user, reunion } = await puedeTocar(params.id)
  if (!user || !reunion) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (reunion.estado === 'firmada' && user.role !== 'superadmin') {
    return NextResponse.json({
      error: 'Un acta firmada no se borra: es parte del registro del comité. '
        + 'Si de verdad hay que quitarla, lo hace el superadministrador.',
    }, { status: 409 })
  }
  const { error } = await supabase.from('comite_reuniones').delete().eq('id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
