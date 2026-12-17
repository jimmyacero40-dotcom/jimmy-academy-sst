import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { estadoDesdeReporte, type AccionRadar, type EstadoAccion } from '@/lib/radar'

export const dynamic = 'force-dynamic'

/**
 * El Radar: todas las acciones de mejora en una sola lista.
 *
 * Lo que nació de un reporte se lee de `hse_reports` y lo demás de
 * `acciones_mejora`. No se copia nada de un lado al otro: un mismo dato en dos
 * tablas termina siendo dos versiones de la verdad, y la que se consulte en
 * gerencia sería la equivocada la mitad de las veces.
 *
 * Es del superadministrador. No por secreto, sino porque es la pantalla donde
 * se ve quién no ha hecho lo suyo, y eso se maneja antes de mostrarlo.
 */

async function soloSuperadmin() {
  const user = await getCurrentUser()
  if (!user) return null
  return user
}

const CAMPOS_MANUAL = `id, codigo, origen, origen_detalle, titulo, descripcion, area, lugar,
  prioridad, fecha_deteccion, fecha_compromiso, responsable_id, responsable_nombre,
  estado, gestion, fecha_ejecucion, observaciones_cierre, fecha_cierre,
  creada_por_nombre, created_at`

const soloFecha = (v: any): string | null =>
  typeof v === 'string' && v.length >= 10 ? v.slice(0, 10) : null

export async function GET() {
  const autorizacion = await requierePermiso('radar.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  // ── Lo que viene de RePortal ──
  let qr = supabase
    .from('hse_reports')
    .select(`id, codigo, fecha_reporte, lugar, area, tipos, descripcion, estado,
      responsable_id, responsable_nombre, fecha_asignacion, fecha_compromiso,
      accion_intervencion, observaciones_sst, ejecucion_at, ejecucion_descripcion,
      fecha_cierre, observaciones_cierre, created_at`)
    .neq('estado', 'borrador')
  if (companyId) qr = qr.eq('company_id', companyId)
  const { data: reportes, error: eR } = await qr
  if (eR) return NextResponse.json({ error: eR.message }, { status: 500 })

  // ── Lo que se registró a mano ──
  let qm = supabase.from('acciones_mejora').select(CAMPOS_MANUAL)
  if (companyId) qm = qm.eq('company_id', companyId)
  const { data: manuales, error: eM } = await qm
  if (eM) return NextResponse.json({ error: eM.message }, { status: 500 })

  const deReportal: AccionRadar[] = (reportes ?? []).map((r: any) => ({
    id: `rep:${r.id}`,
    fuente: 'reportal',
    reporte_id: r.id,
    codigo: r.codigo ?? null,
    // El título es lo que reportó el trabajador; si no escribió nada, el tipo.
    titulo: (r.descripcion ?? '').trim() || (Array.isArray(r.tipos) ? r.tipos.join(', ') : 'Reporte'),
    descripcion: r.accion_intervencion ?? null,
    origen: 'reportal',
    origen_detalle: Array.isArray(r.tipos) ? r.tipos.join(', ') : null,
    area: r.area ?? null,
    lugar: r.lugar ?? null,
    prioridad: 'media',
    fecha_deteccion: soloFecha(r.fecha_reporte) ?? soloFecha(r.created_at) ?? '',
    fecha_compromiso: soloFecha(r.fecha_compromiso),
    responsable_id: r.responsable_id ?? null,
    responsable_nombre: r.responsable_nombre ?? null,
    estado: estadoDesdeReporte(r.estado, !!r.ejecucion_at),
    gestion: r.ejecucion_descripcion ?? r.observaciones_sst ?? null,
    fecha_cierre: soloFecha(r.fecha_cierre),
  }))

  const deMano: AccionRadar[] = (manuales ?? []).map((a: any) => ({
    id: `man:${a.id}`,
    fuente: 'manual',
    codigo: a.codigo ?? null,
    titulo: a.titulo,
    descripcion: a.descripcion ?? null,
    origen: a.origen,
    origen_detalle: a.origen_detalle ?? null,
    area: a.area ?? null,
    lugar: a.lugar ?? null,
    prioridad: a.prioridad,
    fecha_deteccion: soloFecha(a.fecha_deteccion) ?? soloFecha(a.created_at) ?? '',
    fecha_compromiso: soloFecha(a.fecha_compromiso),
    responsable_id: a.responsable_id ?? null,
    responsable_nombre: a.responsable_nombre ?? null,
    estado: a.estado as EstadoAccion,
    gestion: a.gestion ?? null,
    fecha_cierre: soloFecha(a.fecha_cierre),
  }))

  const acciones = [...deReportal, ...deMano]
    .sort((a, b) => (b.fecha_deteccion || '').localeCompare(a.fecha_deteccion || ''))

  // A quién se le puede asignar: las cuentas que pueden recibir acciones.
  let qu = supabase.from('users')
    .select('id, name, cargo, role')
    .eq('active', true).is('retired_at', null)
    .in('role', ['superadmin', 'admin', 'responsable', 'analista_sst'])
    .order('name')
  if (companyId) qu = qu.eq('company_id', companyId)
  const { data: gente } = await qu

  return NextResponse.json({
    acciones,
    responsables: (gente ?? []).map((u: any) => ({ id: u.id, nombre: u.name, cargo: u.cargo ?? null })),
  })
}

/** Registrar una acción que no nació de un reporte. */
export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const titulo = String(b.titulo ?? '').trim()
  if (!titulo) return NextResponse.json({ error: 'Escriba qué hay que hacer' }, { status: 400 })

  // Un consecutivo legible, para poder nombrarla en una reunión.
  const año = new Date().getFullYear()
  const { count } = await supabase
    .from('acciones_mejora').select('id', { count: 'exact', head: true })
    .eq('company_id', companyId ?? '')
  const codigo = `AM-${año}-${String((count ?? 0) + 1).padStart(4, '0')}`

  const { data, error } = await supabase
    .from('acciones_mejora')
    .insert({
      company_id: companyId,
      codigo,
      titulo: titulo.slice(0, 300),
      descripcion: String(b.descripcion ?? '').trim().slice(0, 4000) || null,
      origen: b.origen ?? 'otro',
      origen_detalle: String(b.origen_detalle ?? '').trim().slice(0, 200) || null,
      area: String(b.area ?? '').trim().slice(0, 120) || null,
      lugar: String(b.lugar ?? '').trim().slice(0, 200) || null,
      prioridad: b.prioridad ?? 'media',
      fecha_deteccion: soloFecha(b.fecha_deteccion) ?? undefined,
      fecha_compromiso: soloFecha(b.fecha_compromiso),
      responsable_id: b.responsable_id || null,
      responsable_nombre: String(b.responsable_nombre ?? '').trim() || null,
      creada_por: user.id,
      creada_por_nombre: user.name ?? null,
    })
    .select(CAMPOS_MANUAL)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

/**
 * Cambiar una acción.
 *
 * El identificador dice de dónde es: `man:` toca la tabla de acciones y `rep:`
 * el reporte de RePortal, que sigue siendo el dueño de su información.
 */
export async function PATCH(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const id = String(b.id ?? '')
  const [tipo, real] = id.split(':')
  if (!real) return NextResponse.json({ error: 'Acción no indicada' }, { status: 400 })

  const nombreDe = async (idUsuario: string | null) => {
    if (!idUsuario) return null
    const { data } = await supabase.from('users').select('name').eq('id', idUsuario).maybeSingle()
    return data?.name ?? null
  }

  if (tipo === 'rep') {
    const cambios: Record<string, any> = { updated_at: new Date().toISOString() }
    if (b.responsable_id !== undefined) {
      cambios.responsable_id = b.responsable_id || null
      cambios.responsable_nombre = await nombreDe(b.responsable_id || null)
      if (b.responsable_id && !b.fecha_asignacion) cambios.fecha_asignacion = new Date().toISOString().slice(0, 10)
    }
    if (b.fecha_compromiso !== undefined) cambios.fecha_compromiso = soloFecha(b.fecha_compromiso)
    if (b.gestion !== undefined) cambios.observaciones_sst = String(b.gestion ?? '').slice(0, 4000) || null
    if (b.estado !== undefined) {
      // El Radar habla de acciones; el reporte, de su propio trámite.
      const mapa: Record<string, string> = {
        abierta: 'en_revision', en_gestion: 'en_gestion', ejecutada: 'en_gestion', cerrada: 'cerrado',
      }
      cambios.estado = mapa[b.estado] ?? 'en_revision'
      if (b.estado === 'cerrada') cambios.fecha_cierre = new Date().toISOString().slice(0, 10)
    }

    let q = supabase.from('hse_reports').update(cambios).eq('id', real)
    if (companyId) q = q.eq('company_id', companyId)
    const { error } = await q
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    await supabase.from('hse_report_events').insert({
      report_id: real, user_id: user.id, user_name: user.name ?? null,
      accion: 'radar_actualizado', detalle: cambios,
    })
    return NextResponse.json({ ok: true })
  }

  const cambios: Record<string, any> = { updated_at: new Date().toISOString() }
  for (const campo of ['titulo', 'descripcion', 'area', 'lugar', 'origen_detalle', 'gestion', 'observaciones_cierre']) {
    if (b[campo] !== undefined) cambios[campo] = String(b[campo] ?? '').trim().slice(0, 4000) || null
  }
  for (const campo of ['origen', 'prioridad', 'estado']) {
    if (b[campo] !== undefined) cambios[campo] = b[campo]
  }
  for (const campo of ['fecha_deteccion', 'fecha_compromiso', 'fecha_ejecucion', 'fecha_cierre']) {
    if (b[campo] !== undefined) cambios[campo] = soloFecha(b[campo])
  }
  if (b.responsable_id !== undefined) {
    cambios.responsable_id = b.responsable_id || null
    cambios.responsable_nombre = await nombreDe(b.responsable_id || null)
  }
  if (b.estado === 'cerrada' && !cambios.fecha_cierre) {
    cambios.fecha_cierre = new Date().toISOString().slice(0, 10)
  }

  let q = supabase.from('acciones_mejora').update(cambios).eq('id', real)
  if (companyId) q = q.eq('company_id', companyId)
  const { data, error } = await q.select(CAMPOS_MANUAL).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

/** Borrar una acción registrada a mano. Lo de RePortal se borra en RePortal. */
export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const id = req.nextUrl.searchParams.get('id') ?? ''
  const [tipo, real] = id.split(':')
  if (tipo !== 'man' || !real) {
    return NextResponse.json({
      error: 'Lo que viene de un reporte se borra desde RePortal, donde queda su rastro.',
    }, { status: 400 })
  }

  let q = supabase.from('acciones_mejora').delete().eq('id', real)
  if (companyId) q = q.eq('company_id', companyId)
  const { error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
