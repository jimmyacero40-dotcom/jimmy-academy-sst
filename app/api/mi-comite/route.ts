import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

/**
 * Lo del comité, visto por quien lo integra.
 *
 * El integrante confirma desde su propia cuenta que asistió, y la plataforma
 * estampa la firma que él mismo registró. Así la firma la da la persona y no
 * quien está llenando el acta: eso es lo que la vuelve trazable, con su hora
 * y su cuenta.
 *
 * Y puede consultar las actas de sus comités —solo de los suyos—. Un acta del
 * comité de convivencia no la ve quien no es de ese comité, aunque esté en
 * otro: trata casos con nombres de personas.
 */

/** Los comités a los que pertenece esta persona, por su grupo en Personal. */
async function susComites(userId: string) {
  const { data: grupos } = await supabase.from('user_groups')
    .select('group_id, rol_comite, condicion_comite').eq('user_id', userId)
  const ids = (grupos ?? []).map((g: any) => g.group_id)
  if (!ids.length) return { comites: [] as any[], membresia: new Map() }

  const { data: comites } = await supabase.from('comites')
    .select('id, nombre, tipo, group_id, reservado, periodicidad_dias, vigencia_fin')
    .in('group_id', ids)
  const membresia = new Map((grupos ?? []).map((g: any) => [g.group_id, g]))
  return { comites: comites ?? [], membresia }
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { comites, membresia } = await susComites(user.id)

  /*
   * Las actas donde lo invitaron, aunque no integre el comité.
   *
   * Quien trabaja en la empresa ya tiene firma registrada; que la use también
   * cuando asiste como invitado evita pedirle una segunda firma dibujada con
   * el mouse y evita tener dos firmas distintas de la misma persona.
   *
   * Solo esa acta, no las del comité: lo invitaron a una reunión, no lo
   * hicieron integrante. Importa sobre todo en convivencia, donde las actas
   * son reservadas.
   */
  const { data: comoInvitado } = await supabase.from('comite_asistentes')
    .select('reunion_id').eq('user_id', user.id).eq('es_invitado', true)
  const actasInvitado = [...new Set((comoInvitado ?? []).map((a: any) => a.reunion_id))]

  if (!comites.length && !actasInvitado.length) {
    return NextResponse.json({ comites: [], actas: [], porFirmar: [] })
  }

  const deSusComites = comites.length
    ? (await supabase.from('comite_reuniones')
        .select('*').in('comite_id', comites.map((c: any) => c.id))).data ?? []
    : []
  const invitadas = actasInvitado.length
    ? (await supabase.from('comite_reuniones')
        .select('*').in('id', actasInvitado)
        .not('id', 'in', `(${(deSusComites.map((r: any) => r.id).join(',')) || '00000000-0000-0000-0000-000000000000'})`)).data ?? []
    : []
  const reuniones = [...deSusComites, ...invitadas]
    .sort((a: any, b: any) => String(b.fecha).localeCompare(String(a.fecha)))
  const ids = reuniones.map((r: any) => r.id)

  const { data: asistentes } = ids.length
    ? await supabase.from('comite_asistentes').select('*').in('reunion_id', ids).order('orden')
    : { data: [] as any[] }
  const { data: compromisos } = ids.length
    ? await supabase.from('comite_compromisos').select('*').in('reunion_id', ids).order('orden')
    : { data: [] as any[] }

  // Los nombres: los de sus comités y los de aquellos donde solo fue invitado.
  const faltan = [...new Set(reuniones.map((r: any) => r.comite_id))]
    .filter(id => !comites.some((c: any) => c.id === id))
  const { data: otros } = faltan.length
    ? await supabase.from('comites').select('id, nombre').in('id', faltan)
    : { data: [] as any[] }
  const nombre = new Map([...comites, ...(otros ?? [])].map((c: any) => [c.id, c.nombre]))

  const actas = (reuniones ?? []).map((r: any) => {
    const suyos = (asistentes ?? []).filter((a: any) => a.reunion_id === r.id)
    const yo = suyos.find((a: any) => a.user_id === user.id)
    return {
      ...r,
      comite_nombre: nombre.get(r.comite_id) ?? null,
      /** Vine como invitado a esta reunión, no integro el comité. */
      soy_invitado: !!yo?.es_invitado,
      asistentes: suyos.map((a: any) => ({
        id: a.id, nombre: a.nombre, cargo: a.cargo, rol_comite: a.rol_comite,
        es_invitado: a.es_invitado, asistio: a.asistio, firmo: !!a.firma,
      })),
      compromisos: (compromisos ?? []).filter((c: any) => c.reunion_id === r.id),
      /** Lo mío: si estoy en la lista, si me marcaron como asistente y si ya firmé. */
      mi_asistente_id: yo?.id ?? null,
      me_marcaron: !!yo?.asistio,
      ya_firme: !!yo?.firma,
    }
  })

  // Lo que espera mi confirmación: actas en borrador donde me marcaron y no he
  // firmado. Firmada el acta, ya no hay nada que confirmar.
  const porFirmar = actas.filter(a => a.estado === 'borrador' && a.me_marcaron && !a.ya_firme)

  return NextResponse.json({
    comites: comites.map((c: any) => ({
      ...c,
      mi_rol: membresia.get(c.group_id)?.rol_comite ?? null,
      mi_condicion: membresia.get(c.group_id)?.condicion_comite ?? null,
    })),
    actas, porFirmar,
  })
}

/**
 * Confirmar que asistí, y firmar.
 *
 * La firma es la que la persona registró en la plataforma. Si no tiene,
 * primero la registra en «Mi Firma»: sin firma registrada no hay nada que
 * estampar, y dibujarle una sería inventarla.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  const id = String(b.asistente_id ?? '')
  if (!id) return NextResponse.json({ error: 'Falta el acta' }, { status: 400 })

  const { data: a } = await supabase.from('comite_asistentes')
    .select('id, user_id, reunion_id, firma, asistio').eq('id', id).maybeSingle()
  if (!a || a.user_id !== user.id) {
    return NextResponse.json({ error: 'Esa asistencia no es suya' }, { status: 403 })
  }
  if (a.firma) return NextResponse.json({ error: 'Ya confirmó su asistencia' }, { status: 409 })

  const { data: r } = await supabase.from('comite_reuniones')
    .select('estado').eq('id', a.reunion_id).maybeSingle()
  if (r?.estado === 'firmada') {
    return NextResponse.json({ error: 'Esa acta ya se cerró' }, { status: 409 })
  }

  // ── No asistí: me quito de la lista, sin firmar nada ──
  if (b.asistio === false) {
    await supabase.from('comite_asistentes')
      .update({ asistio: false, firma: null, firmado_at: null, confirmado_at: new Date().toISOString() })
      .eq('id', id)
    return NextResponse.json({ ok: true, asistio: false })
  }

  const { data: firma } = await supabase.from('signatures')
    .select('signature_data').eq('user_id', user.id)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!firma?.signature_data) {
    return NextResponse.json({
      error: 'Todavía no tiene firma registrada. Regístrela una vez en «Mi Firma» y desde '
        + 'entonces confirma su asistencia con un solo clic.',
    }, { status: 409 })
  }

  const { error } = await supabase.from('comite_asistentes').update({
    asistio: true,
    firma: firma.signature_data,
    firmado_at: new Date().toISOString(),
    confirmado_at: new Date().toISOString(),
    confirmado_ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
  }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true, asistio: true })
}
