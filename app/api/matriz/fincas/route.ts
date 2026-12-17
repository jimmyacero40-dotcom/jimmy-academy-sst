import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'
const ROLES = ['superadmin', 'admin', 'analista_sst']
// Crear, renombrar o desactivar fincas es administrar el catálogo.
const ROLES_EDICION = ['superadmin', 'admin']

/**
 * Catálogo de fincas de la empresa activa.
 *
 * La zona de la matriz se escribe «FINCA - LUGAR». La finca sale de este
 * catálogo (editable) y los lugares se sugieren a partir de lo que ya se
 * escribió en la matriz para esa misma finca.
 */
export async function GET() {
  const autorizacion = await requierePermiso('fincas.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ fincas: [] })

  const { data: filas } = await supabase.from('fincas')
    .select('id, nombre, activa').eq('company_id', companyId).order('nombre')

  // Lugares y usos, contados sobre la matriz real.
  // Con `limit` explícito: sin él la consulta deja fuera la última fila.
  const { data: registros } = await supabase.from('matriz_registros')
    .select('zona').eq('company_id', companyId).limit(5000)

  const usos = new Map<string, number>()
  const lugares = new Map<string, Set<string>>()
  for (const r of registros ?? []) {
    const zona = String((r as any).zona ?? '').trim().toUpperCase()
    const corte = zona.indexOf(' - ')
    if (corte < 0) continue
    const finca = zona.slice(0, corte).trim()
    const lugar = zona.slice(corte + 3).trim()
    if (!finca) continue
    usos.set(finca, (usos.get(finca) ?? 0) + 1)
    if (lugar) {
      if (!lugares.has(finca)) lugares.set(finca, new Set())
      lugares.get(finca)!.add(lugar)
    }
  }

  const fincas = (filas ?? []).map((f: any) => ({
    id: f.id, nombre: f.nombre, activa: f.activa,
    usos: usos.get(String(f.nombre).toUpperCase()) ?? 0,
    lugares: [...(lugares.get(String(f.nombre).toUpperCase()) ?? [])].sort((a, b) => a.localeCompare(b, 'es')),
  }))

  return NextResponse.json({ fincas, puedeEditar: ROLES_EDICION.includes(user.role) })
}

/** Agrega una finca al catálogo. */
export async function POST(req: Request) {
  const autorizacion = await requierePermiso('fincas.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const nombre = String(b?.nombre ?? '').trim().toUpperCase()
  if (!nombre) return NextResponse.json({ error: 'falta el nombre' }, { status: 400 })

  const { data, error } = await supabase.from('fincas')
    .insert({ company_id: companyId, nombre }).select('id, nombre, activa').maybeSingle()
  if (error) {
    const repetida = error.code === '23505' || String(error.message).includes('duplicate')
    return NextResponse.json({ error: repetida ? 'Esa finca ya existe' : error.message },
      { status: repetida ? 409 : 500 })
  }
  return NextResponse.json({ finca: data })
}

/**
 * Renombra o activa/desactiva una finca.
 *
 * Al renombrar se arrastra el cambio a la zona de los registros de la matriz
 * que empiezan por el nombre viejo: si no, el registro quedaría apuntando a una
 * finca que ya no existe.
 */
export async function PATCH(req: Request) {
  const autorizacion = await requierePermiso('fincas.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const id = String(b?.id ?? '')
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: actual } = await supabase.from('fincas')
    .select('id, nombre').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!actual) return NextResponse.json({ error: 'esa finca no existe' }, { status: 404 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cambios: any = {}
  if (typeof b?.activa === 'boolean') cambios.activa = b.activa
  const nombre = b?.nombre === undefined ? '' : String(b.nombre).trim().toUpperCase()
  if (nombre) cambios.nombre = nombre
  if (!Object.keys(cambios).length) return NextResponse.json({ error: 'nada que cambiar' }, { status: 400 })

  const { error } = await supabase.from('fincas').update(cambios).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let renombrados = 0
  if (nombre && nombre !== String(actual.nombre).toUpperCase()) {
    const viejo = String(actual.nombre)
    const { data: afectados } = await supabase.from('matriz_registros')
      .select('id, zona').eq('company_id', companyId ?? '').ilike('zona', `${viejo} - %`)
    for (const r of afectados ?? []) {
      const resto = String((r as any).zona).slice(viejo.length)
      await supabase.from('matriz_registros').update({ zona: nombre + resto }).eq('id', (r as any).id)
      renombrados++
    }
  }

  return NextResponse.json({ ok: true, renombrados })
}

/** Borra una finca del catálogo. Si ya se usa en la matriz, solo la desactiva. */
export async function DELETE(req: Request) {
  const autorizacion = await requierePermiso('fincas.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: f } = await supabase.from('fincas')
    .select('nombre').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!f) return NextResponse.json({ error: 'esa finca no existe' }, { status: 404 })

  // Con registros que la usan no se borra: se desactiva, para no dejar zonas
  // apuntando a una finca que desapareció del catálogo.
  const { count } = await supabase.from('matriz_registros')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId ?? '').ilike('zona', `${f.nombre} - %`)
  if (count && count > 0) {
    await supabase.from('fincas').update({ activa: false }).eq('id', id)
    return NextResponse.json({ ok: true, desactivada: true, usos: count })
  }

  const { error } = await supabase.from('fincas').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, borrada: true })
}
