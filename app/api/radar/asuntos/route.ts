import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { estaCerrado } from '@/lib/matriz'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

/**
 * Los asuntos del Radar: lo que se le presenta a gerencia.
 *
 * Un asunto agrupa lo que es el mismo tema —«protección contra caídas en
 * reservorios» son doce registros de la matriz—, porque gerencia no decide
 * sobre R-115: decide sobre el tema.
 *
 * El movimiento NO se escribe, se calcula. Es la diferencia que pidió el
 * profesional de SST: antes «días sin actualizar» medía cuándo había escrito
 * él, de modo que un asunto recién abierto y quieto salía «al día», y otro que
 * llevaba 88 días esperando una decisión de gerencia salía marcado como
 * descuido suyo. Ahora se mira la fecha del último hecho: un registro que
 * cambió en la matriz, una acción ejecutada, un reporte asignado.
 */

async function soloSuperadmin() {
  const user = await getCurrentUser()
  return !user ? null : user
}

const CAMPOS = `id, codigo, titulo, prioridad, nivel, estado, situacion,
  gestion_sst, decision_requerida, responsable, fecha_apertura, espera_desde, fecha_cierre,
  ultimo_movimiento, creado_por_nombre, created_at, updated_at`

const soloFecha = (v: any): string | null =>
  typeof v === 'string' && v.length >= 10 ? v.slice(0, 10) : null

/** La más reciente de varias fechas, en texto 'YYYY-MM-DD'. */
function laMasReciente(fechas: (string | null | undefined)[]): string | null {
  const limpias = fechas.map(soloFecha).filter(Boolean) as string[]
  return limpias.length ? limpias.sort().at(-1)! : null
}

export async function GET() {
  const autorizacion = await requierePermiso('radar.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const dela = (q: any) => (companyId ? q.eq('company_id', companyId) : q)

  const [{ data: asuntos }, { data: enlaces }, { data: registros }, { data: reportes }] = await Promise.all([
    dela(supabase.from('radar_asuntos').select(CAMPOS)),
    supabase.from('asunto_registros').select('asunto_id, numero'),
    dela(supabase.from('matriz_registros').select(
      'numero, descripcion, zona, origen, prioridad, responsable, estado, fecha, fecha_compromiso, fecha_ejecucion, evidencia_cierre, movido_at')),
    dela(supabase.from('hse_reports').select(
      'id, codigo, descripcion, estado, asunto_id, responsable_nombre, fecha_reporte, fecha_asignacion, fecha_compromiso, ejecucion_at, fecha_cierre, created_at')
      .neq('estado', 'borrador')),
  ])

  const porNumero = new Map((registros ?? []).map((r: any) => [r.numero, r]))
  const deAsunto = new Map<string, string[]>()
  for (const e of enlaces ?? []) {
    if (!deAsunto.has(e.asunto_id)) deAsunto.set(e.asunto_id, [])
    deAsunto.get(e.asunto_id)!.push(e.numero)
  }

  const hoy = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const dias = (desde: string | null) => {
    if (!desde) return null
    return Math.max(0, Math.round((Date.parse(hoy) - Date.parse(desde)) / 86400000))
  }

  const armados = (asuntos ?? []).map((a: any) => {
    const numeros = deAsunto.get(a.id) ?? []
    const mios = numeros.map(n => porNumero.get(n)).filter(Boolean) as any[]
    const reps = (reportes ?? []).filter((r: any) => r.asunto_id === a.id)

    const abiertos = mios.filter(r => !estaCerrado(r.estado))
    const vencidos = abiertos.filter(r => r.fecha_compromiso && r.fecha_compromiso < hoy)

    // El último hecho, venga de donde venga.
    const movimiento = laMasReciente([
      a.ultimo_movimiento,
      ...mios.map(r => r.movido_at),
      ...mios.map(r => r.fecha_ejecucion),
      ...reps.map((r: any) => r.ejecucion_at),
      ...reps.map((r: any) => r.fecha_cierre),
      ...reps.map((r: any) => r.fecha_asignacion),
      a.fecha_apertura,
    ])

    return {
      ...a,
      registros: mios.map(r => ({
        numero: r.numero, descripcion: r.descripcion, zona: r.zona, estado: r.estado,
        responsable: r.responsable, fecha_compromiso: r.fecha_compromiso,
        fecha_ejecucion: r.fecha_ejecucion, movido_at: r.movido_at,
        // Con qué quedó cerrado: es lo que cuenta qué se movió.
        evidencia_cierre: r.evidencia_cierre,
      })),
      reportes: reps.map((r: any) => ({
        id: r.id, codigo: r.codigo, descripcion: r.descripcion, estado: r.estado,
        responsable_nombre: r.responsable_nombre,
      })),
      // Lo que se mira de un vistazo.
      total_registros: mios.length,
      registros_abiertos: abiertos.length,
      registros_vencidos: vencidos.length,
      reportes_abiertos: reps.filter((r: any) => r.estado !== 'cerrado').length,
      ultimo_movimiento_real: movimiento,
      dias_sin_movimiento: dias(movimiento),
      dias_abierto: dias(soloFecha(a.fecha_apertura)),
      dias_esperando: a.nivel === 'decision' ? dias(soloFecha(a.espera_desde ?? a.fecha_apertura)) : null,
    }
  })

  // Lo que todavía no pertenece a ningún asunto: es lo que hay que organizar.
  const enlazados = new Set((enlaces ?? []).map((e: any) => e.numero))
  const sueltos = (registros ?? [])
    .filter((r: any) => !enlazados.has(r.numero) && !estaCerrado(r.estado))
    .map((r: any) => ({
      numero: r.numero, descripcion: r.descripcion, zona: r.zona, origen: r.origen,
      prioridad: r.prioridad, responsable: r.responsable, estado: r.estado,
      fecha: r.fecha, fecha_compromiso: r.fecha_compromiso,
    }))

  const reportesSueltos = (reportes ?? [])
    .filter((r: any) => !r.asunto_id && r.estado !== 'cerrado')
    .map((r: any) => ({ id: r.id, codigo: r.codigo, descripcion: r.descripcion, estado: r.estado }))

  return NextResponse.json({
    asuntos: armados.sort((a: any, b: any) =>
      (b.dias_sin_movimiento ?? 0) - (a.dias_sin_movimiento ?? 0)),
    sueltos,
    reportesSueltos,
    corte: hoy,
  })
}

/** Crear un asunto. */
export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const titulo = String(b.titulo ?? '').trim()
  if (!titulo) return NextResponse.json({ error: 'Escriba el asunto' }, { status: 400 })

  const { count } = await supabase.from('radar_asuntos')
    .select('id', { count: 'exact', head: true }).eq('company_id', companyId ?? '')
  const codigo = `RAD-${String((count ?? 0) + 1).padStart(2, '0')}`

  const { data, error } = await supabase.from('radar_asuntos').insert({
    company_id: companyId,
    codigo,
    titulo: titulo.slice(0, 300),
    prioridad: b.prioridad ?? 'media',
    nivel: b.nivel ?? 'seguimiento',
    estado: b.estado ?? 'en_gestion',
    situacion: String(b.situacion ?? '').trim().slice(0, 4000) || null,
    gestion_sst: String(b.gestion_sst ?? '').trim().slice(0, 4000) || null,
    decision_requerida: String(b.decision_requerida ?? '').trim().slice(0, 4000) || null,
    responsable: String(b.responsable ?? '').trim().slice(0, 120) || null,
    fecha_apertura: b.fecha_apertura || undefined,
    espera_desde: b.espera_desde || null,
    creado_por: user.id,
    creado_por_nombre: user.name ?? null,
  }).select(CAMPOS).single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (Array.isArray(b.registros) && b.registros.length) {
    await supabase.from('asunto_registros')
      .upsert(b.registros.slice(0, 200).map((n: string) => ({ asunto_id: data.id, numero: n })))
  }
  return NextResponse.json(data, { status: 201 })
}

/** Cambiar un asunto, y de paso qué registros le pertenecen. */
export async function PATCH(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  if (!b.id) return NextResponse.json({ error: 'Asunto no indicado' }, { status: 400 })

  const cambios: Record<string, any> = { updated_at: new Date().toISOString() }
  for (const campo of ['titulo', 'situacion', 'gestion_sst', 'decision_requerida', 'responsable']) {
    if (b[campo] !== undefined) cambios[campo] = String(b[campo] ?? '').trim().slice(0, 4000) || null
  }
  for (const campo of ['prioridad', 'nivel', 'estado']) {
    if (b[campo] !== undefined) cambios[campo] = b[campo]
  }
  for (const campo of ['fecha_apertura', 'espera_desde', 'fecha_cierre', 'ultimo_movimiento']) {
    if (b[campo] !== undefined) cambios[campo] = soloFecha(b[campo])
  }
  // Al cerrarlo, la fecha se pone sola si no la escribieron.
  if (b.estado === 'cerrado' && !cambios.fecha_cierre) {
    cambios.fecha_cierre = new Date().toISOString().slice(0, 10)
  }
  // Pasa a esperar decisión: ahí arranca el cronómetro de gerencia.
  if (b.nivel === 'decision' && !cambios.espera_desde) {
    const { data: previo } = await supabase.from('radar_asuntos')
      .select('nivel, espera_desde').eq('id', b.id).maybeSingle()
    if (previo && previo.nivel !== 'decision' && !previo.espera_desde) {
      cambios.espera_desde = new Date().toISOString().slice(0, 10)
    }
  }

  let q = supabase.from('radar_asuntos').update(cambios).eq('id', b.id)
  if (companyId) q = q.eq('company_id', companyId)
  const { data, error } = await q.select(CAMPOS).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (Array.isArray(b.registros)) {
    await supabase.from('asunto_registros').delete().eq('asunto_id', b.id)
    if (b.registros.length) {
      await supabase.from('asunto_registros')
        .upsert(b.registros.slice(0, 200).map((n: string) => ({ asunto_id: b.id, numero: n })))
    }
  }
  if (Array.isArray(b.reportes)) {
    await supabase.from('hse_reports').update({ asunto_id: null }).eq('asunto_id', b.id)
    if (b.reportes.length) {
      await supabase.from('hse_reports').update({ asunto_id: b.id }).in('id', b.reportes.slice(0, 200))
    }
  }

  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  // Los registros y los reportes no se borran: solo dejan de pertenecer aquí.
  await supabase.from('hse_reports').update({ asunto_id: null }).eq('asunto_id', id)
  let q = supabase.from('radar_asuntos').delete().eq('id', id)
  if (companyId) q = q.eq('company_id', companyId)
  const { error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
