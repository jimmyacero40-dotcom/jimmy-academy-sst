import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

const ROLES = ['superadmin', 'admin', 'analista_sst']
// Crear, renombrar o desactivar sitios es administrar el catálogo de lugares.
const ROLES_EDICION = ['superadmin', 'admin']

/**
 * Catálogo de sitios: el nivel intermedio entre la finca y el recurso.
 *
 * Un recurso no vive «en la finca»: vive en la bodega de agroquímicos de la
 * finca. El sitio es ese lugar físico, y se guarda por id y no por texto —
 * la zona de la matriz se pega como «FINCA - LUGAR» y por eso hay registros
 * con el nombre de la finca comido a mitad. Aquí renombrar un sitio no
 * rompe nada porque lo que se guarda es la llave.
 *
 * Ojo: el sitio es un LUGAR, no un área. Las áreas de la empresa son de
 * función —LABORES CULTURALES, SST— y un extintor no vive en una función.
 */
export async function GET() {
  const autorizacion = await requierePermiso('emergencias.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ sitios: [], fincas: [] })

  const [{ data: sitios }, { data: fincas }, { data: recursos }] = await Promise.all([
    supabase.from('sitios')
      .select('id, finca_id, nombre, descripcion, responsable_id, activo, created_at')
      .eq('company_id', companyId).order('nombre'),
    supabase.from('fincas')
      .select('id, nombre, activa').eq('company_id', companyId).order('nombre'),
    // Para decir cuántos recursos cuelgan de cada sitio: un sitio con
    // recursos no se borra, se desactiva.
    supabase.from('recursos')
      .select('sitio_id').eq('company_id', companyId).neq('estado', 'baja').limit(10000),
  ])

  const cuenta = new Map<string, number>()
  for (const r of recursos ?? []) {
    const s = (r as any).sitio_id
    if (s) cuenta.set(s, (cuenta.get(s) ?? 0) + 1)
  }

  // Los nombres de los responsables, en una sola consulta.
  const ids = [...new Set((sitios ?? []).map((s: any) => s.responsable_id).filter(Boolean))]
  const nombres = new Map<string, string>()
  if (ids.length) {
    const { data: gente } = await supabase.from('users').select('id, name').in('id', ids)
    for (const g of gente ?? []) nombres.set((g as any).id, (g as any).name ?? '')
  }

  const porFinca = new Map<string, string>()
  for (const f of fincas ?? []) porFinca.set((f as any).id, (f as any).nombre)

  return NextResponse.json({
    sitios: (sitios ?? []).map((s: any) => ({
      ...s,
      finca_nombre: s.finca_id ? porFinca.get(s.finca_id) ?? null : null,
      responsable_nombre: s.responsable_id ? nombres.get(s.responsable_id) ?? null : null,
      recursos: cuenta.get(s.id) ?? 0,
    })),
    fincas: fincas ?? [],
    puedeEditar: ROLES_EDICION.includes(user.role),
  })
}

/** Agrega un sitio al catálogo. */
export async function POST(req: Request) {
  const autorizacion = await requierePermiso('emergencias.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }

  const nombre = String(b?.nombre ?? '').trim()
  if (!nombre) return NextResponse.json({ error: 'Falta el nombre del sitio' }, { status: 400 })

  const fila = {
    company_id: companyId,
    finca_id: b?.finca_id ? String(b.finca_id) : null,
    nombre,
    descripcion: b?.descripcion ? String(b.descripcion).trim() : null,
    responsable_id: b?.responsable_id ? String(b.responsable_id) : null,
  }

  const { data, error } = await supabase.from('sitios').insert(fila)
    .select('id, finca_id, nombre, descripcion, responsable_id, activo').maybeSingle()
  if (error) {
    const repetido = error.code === '23505' || String(error.message).includes('duplicate')
    return NextResponse.json(
      { error: repetido ? 'En esa finca ya hay un sitio con ese nombre' : error.message },
      { status: repetido ? 409 : 500 })
  }
  return NextResponse.json({ sitio: data })
}

/** Cambia un sitio: nombre, finca, responsable, o lo activa y desactiva. */
export async function PATCH(req: Request) {
  const autorizacion = await requierePermiso('emergencias.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const id = String(b?.id ?? '')
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: actual } = await supabase.from('sitios')
    .select('id, nombre').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!actual) return NextResponse.json({ error: 'ese sitio no existe' }, { status: 404 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cambios: any = {}
  if (typeof b?.activo === 'boolean') cambios.activo = b.activo
  if (b?.nombre !== undefined) {
    const n = String(b.nombre).trim()
    if (!n) return NextResponse.json({ error: 'El nombre no puede quedar vacío' }, { status: 400 })
    cambios.nombre = n
  }
  if (b?.finca_id !== undefined) cambios.finca_id = b.finca_id ? String(b.finca_id) : null
  if (b?.descripcion !== undefined) {
    cambios.descripcion = String(b.descripcion ?? '').trim() || null
  }
  if (b?.responsable_id !== undefined) {
    cambios.responsable_id = b.responsable_id ? String(b.responsable_id) : null
  }
  if (!Object.keys(cambios).length) {
    return NextResponse.json({ error: 'nada que cambiar' }, { status: 400 })
  }

  const { error } = await supabase.from('sitios').update(cambios).eq('id', id)
  if (error) {
    const repetido = error.code === '23505' || String(error.message).includes('duplicate')
    return NextResponse.json(
      { error: repetido ? 'En esa finca ya hay un sitio con ese nombre' : error.message },
      { status: repetido ? 409 : 500 })
  }
  // No hay que arrastrar nada: los recursos apuntan al id, no al nombre.
  return NextResponse.json({ ok: true })
}

/** Borra un sitio. Si ya tiene recursos colgados, solo lo desactiva. */
export async function DELETE(req: Request) {
  const autorizacion = await requierePermiso('emergencias.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: s } = await supabase.from('sitios')
    .select('nombre').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!s) return NextResponse.json({ error: 'ese sitio no existe' }, { status: 404 })

  const { count } = await supabase.from('recursos')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId ?? '').eq('sitio_id', id)
  if (count && count > 0) {
    await supabase.from('sitios').update({ activo: false }).eq('id', id)
    return NextResponse.json({ ok: true, desactivado: true, recursos: count })
  }

  const { error } = await supabase.from('sitios').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, borrado: true })
}
