import { NextRequest, NextResponse } from 'next/server'
import { catalogoDeEmpresa, cargoIdDeTexto } from '@/lib/salud-cargos'
import { supabaseAdmin } from '@/lib/supabase-admin'
const supabase = supabaseAdmin
import { normalizarUsuario } from '@/lib/mayusculas'
import { asignarInduccion } from '@/lib/induccion'
import { getCurrentUser, requierePermiso } from '@/lib/get-company'
import { SOLO_SUPERADMIN, puedeUsuario } from '@/lib/permisos'

// Lo reservado al superadministrador (el superadministrador mismo, y los permisos de SOLO_SUPERADMIN)
// no lo puede asignar una cuenta administradora, aunque tenga config.usuarios.
async function bloqueoDeConcesion(role: string | undefined, permissions: unknown, actuales?: string[] | null): Promise<string | null> {
  const quien = await getCurrentUser()
  if (quien?.role === 'superadmin') return null
  if (role === 'superadmin') return 'Solo el superadministrador puede asignar el rol superadministrador'
  const nuevos = Array.isArray(permissions) ? permissions.filter((p: string) => !(actuales ?? []).includes(p)) : []
  const reservados = nuevos.filter((p: string) => SOLO_SUPERADMIN.includes(p))
  return reservados.length ? `Solo el superadministrador puede conceder: ${reservados.join(', ')}` : null
}
import { sincronizarArea } from '@/lib/areas'
import bcrypt from 'bcryptjs'

// Quien registra ingresos o salidas necesita el listado de trabajadores aunque no
// tenga acceso al módulo de personal, así que cualquiera de esos tres permisos
// habilita la consulta. Lo que nunca ve un no-administrador son las cuentas de
// plataforma, por más que pida role=all.
export async function GET(req: NextRequest) {
  // Atajo barato para la insignia del menú: solo devuelve cuántos esperan.
  if (req.nextUrl.searchParams.get('pendientes')) {
    const { authorized, companyId } = await requierePermiso('personal.ver')
    if (!authorized) return NextResponse.json({ pendientes: 0 })
    let q = supabase.from('users')
      .select('id', { count: 'exact', head: true })
      .eq('estado_registro', 'pendiente')
    if (companyId) q = q.eq('company_id', companyId)
    const { count } = await q
    return NextResponse.json({ pendientes: count ?? 0 })
  }

  const { authorized, companyId, user } = await requierePermiso('personal.ver', 'accesos.ingreso', 'accesos.salida')
  if (!authorized) return NextResponse.json({ error: 'No tiene permiso para consultar trabajadores' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  // 'all' = no filter, otherwise defaults to 'worker'. Ver las cuentas de plataforma
  // depende de config.usuarios, no del rol.
  const roleFilter = puedeUsuario(user, 'config.usuarios') ? searchParams.get('role') : 'worker'

  let query = supabaseAdmin
    .from('users')
    .select('id, email, correo, name, cedula, role, area, cargo, area_id, active, company_id, created_at, retired_at, permissions, estado_registro, motivo_rechazo, pre_registro_at')
    .is('retired_at', null)  // exclude retired workers from main list
    .order('created_at', { ascending: false })
  if (companyId) query = query.eq('company_id', companyId)
  // Default: only show trabajadores (role='worker'). Pass ?role=all to include platform users.
  if (roleFilter !== 'all') query = query.eq('role', 'worker')

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Fetch all user_groups → groups in one query (FK user_groups.group_id → groups exists)
  const userIds = (data ?? []).map((u: any) => u.id)
  const { data: ugData } = await supabaseAdmin
    .from('user_groups')
    .select('user_id, groups(id, name, color)')
    .in('user_id', userIds.length ? userIds : ['_'])

  // Build a map: user_id → groups[]
  const groupsByUser: Record<string, any[]> = {}
  for (const row of ugData ?? []) {
    if (!groupsByUser[row.user_id]) groupsByUser[row.user_id] = []
    if (row.groups) groupsByUser[row.user_id].push(row.groups)
  }

  // La foto vive en worker_profiles. Antes se pedía a "user_profiles", que no
  // existe: la consulta fallaba callada y la lista mostraba siempre iniciales,
  // por más que la persona hubiera cambiado su foto.
  const { data: profilesData } = await supabaseAdmin
    .from('worker_profiles')
    .select('user_id, photo_url, email_personal')
    .in('user_id', userIds.length ? userIds : ['_'])

  // El correo que el trabajador escribe en su ficha vale tanto como el que
  // registra quien administra. La pantalla de asignar miraba solo el de la
  // cuenta, así que avisaba «no tiene correo registrado» de alguien que
  // acababa de escribirlo donde la plataforma se lo pide.
  const correoDeFicha: Record<string, string> = {}
  for (const p of profilesData ?? []) {
    if (p.email_personal) correoDeFicha[p.user_id] = p.email_personal
  }

  const photoByUser: Record<string, string> = {}
  for (const p of profilesData ?? []) {
    if (p.photo_url) photoByUser[p.user_id] = p.photo_url
  }

  // La sede (centro de trabajo) y la fecha de ingreso viven en worker_profiles.
  const { data: workerProfiles } = await supabaseAdmin
    .from('worker_profiles')
    .select('user_id, centro_trabajo, fecha_ingreso, nombres, apellidos')
    .in('user_id', userIds.length ? userIds : ['_'])

  // nombres y apellidos vienen aparte para poder intercambiarlos sin adivinar
  // dónde termina el apellido dentro del nombre completo.
  const perfilByUser: Record<string, { centro_trabajo: string | null; fecha_ingreso: string | null; nombres: string | null; apellidos: string | null }> = {}
  for (const p of workerProfiles ?? []) {
    perfilByUser[p.user_id] = {
      centro_trabajo: p.centro_trabajo, fecha_ingreso: p.fecha_ingreso,
      nombres: p.nombres, apellidos: p.apellidos,
    }
  }

  const result = (data ?? []).map((u: any) => ({
    ...u,
    // La dirección a la que de verdad se le escribiría: la de la cuenta, y si
    // no hay, la que la persona puso en su ficha.
    correo: u.correo || correoDeFicha[u.id] || null,
    correo_ficha: correoDeFicha[u.id] || null,
    photo_url: photoByUser[u.id] || null,
    sede: perfilByUser[u.id]?.centro_trabajo || null,
    fecha_ingreso: perfilByUser[u.id]?.fecha_ingreso || null,
    nombres: perfilByUser[u.id]?.nombres || null,
    apellidos: perfilByUser[u.id]?.apellidos || null,
    user_groups: (groupsByUser[u.id] ?? []).map(g => ({ groups: g })),
  }))

  return NextResponse.json(result)
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { correo, name, cedula, role, area, cargo, permissions } = body
  let { email, password } = body

  // Para el personal, el documento es la credencial: con él entra y con él
  // es su contraseña mientras no la cambie. Se resuelve aquí y no solo en la
  // pantalla, para que valga igual desde el formulario, desde la importación
  // de Excel o desde cualquier otro sitio que cree trabajadores.
  const esTrabajador = !role || role === 'worker'
  const documento = String(cedula ?? '').trim()
  if (esTrabajador && documento) {
    email = documento
    if (!String(password ?? '').trim()) password = documento
  }

  // Crear un trabajador y crear una cuenta de acceso son capacidades distintas.
  const esCuentaDePlataforma = role && role !== 'worker'
  const { authorized, companyId } = await requierePermiso(esCuentaDePlataforma ? 'config.usuarios' : 'personal.crear')
  if (!authorized) {
    return NextResponse.json({
      error: esCuentaDePlataforma ? 'No tiene permiso para crear cuentas de acceso' : 'No tiene permiso para crear trabajadores',
    }, { status: 403 })
  }
  const bloqueo = await bloqueoDeConcesion(role, permissions)
  if (bloqueo) return NextResponse.json({ error: bloqueo }, { status: 403 })
  if (!companyId) return NextResponse.json({ error: 'Selecciona una empresa primero' }, { status: 400 })

  if (!email || !password || !name) {
    return NextResponse.json({
      error: esTrabajador
        ? 'Nombre y cédula son requeridos'
        : 'Email, contraseña y nombre son requeridos',
    }, { status: 400 })
  }

  const hash = await bcrypt.hash(password, 10)
  const areaCampos: Record<string, any> = { area: area || '' }
  await sincronizarArea(areaCampos, companyId)
  // El nombre, el cargo y el área se guardan en mayúscula sostenida.
  const enMayuscula = normalizarUsuario({ name, cargo: cargo || null, area: areaCampos.area })
  const cargo_id = companyId ? cargoIdDeTexto(enMayuscula.cargo, await catalogoDeEmpresa(companyId)) : null
  const { data, error } = await supabase
    .from('users')
    .insert({
      email,
      correo: correo || null,
      password: hash,
      name: enMayuscula.name,
      cedula: cedula || '',
      role: role || 'worker',
      area: enMayuscula.area,
      area_id: areaCampos.area_id,
      cargo: enMayuscula.cargo,
      cargo_id,
      active: true,
      company_id: companyId,
      permissions: Array.isArray(permissions) ? permissions : null,
    })
    .select('id, email, correo, name, cedula, role, area, cargo, area_id, active, company_id, created_at, permissions')
    .single()

  if (error) {
    if (error.message.includes('duplicate')) {
      return NextResponse.json({
        error: error.message.includes('cedula')
          ? 'Ya existe un trabajador con ese documento'
          : 'Ya existe un usuario con ese correo',
      }, { status: 409 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Todo trabajador nuevo recibe la inducción, se haya creado por el enlace
  // público, a mano o desde la importación de Excel.
  if (data.role === 'worker' && companyId) await asignarInduccion(data.id, companyId)

  return NextResponse.json(data, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const body = await req.json()
  const { id, ...updates } = body
  if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  // Cambiar el rol o los permisos de alguien es administrar cuentas, no editar
  // un trabajador: si no se separara, quien puede editar personal podría
  // ascenderse a sí mismo.
  const tocaCuentas = updates.role !== undefined || updates.permissions !== undefined || updates.password !== undefined
  const { authorized, companyId } = await requierePermiso(tocaCuentas ? 'config.usuarios' : 'personal.editar')
  if (!authorized) {
    return NextResponse.json({
      error: tocaCuentas ? 'No tiene permiso para modificar cuentas de acceso' : 'No tiene permiso para editar trabajadores',
    }, { status: 403 })
  }
  if (tocaCuentas) {
    const { data: actual } = await supabase.from('users').select('permissions').eq('id', id).maybeSingle()
    const bloqueoPut = await bloqueoDeConcesion(updates.role, updates.permissions, actual?.permissions)
    if (bloqueoPut) return NextResponse.json({ error: bloqueoPut }, { status: 403 })
  }

  if (updates.password) {
    updates.password = await bcrypt.hash(updates.password, 10)
  }
  await sincronizarArea(updates, companyId)
  // El cargo del profesiograma sigue al texto de cargo: si lo escrito corresponde a
  // un cargo del catálogo queda enlazado; si no, se desenlaza. Se compara sin
  // mayúsculas ni tildes, porque el texto de cargo se guarda en mayúsculas.
  if ('cargo' in updates && companyId) {
    updates.cargo_id = typeof updates.cargo === 'string' ? cargoIdDeTexto(updates.cargo, await catalogoDeEmpresa(companyId)) : null
  }
  Object.assign(updates, normalizarUsuario(updates))

  let query = supabase.from('users').update(updates).eq('id', id)
  if (companyId) query = query.eq('company_id', companyId)

  const { data, error } = await query.select('id, email, correo, name, cedula, role, area, area_id, active, company_id, created_at').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // El correo que se escribe aquí también llena el de la ficha, si está
  // vacío. Son dos campos distintos a propósito —uno es el de la cuenta y
  // otro el personal del trabajador— pero cuando el administrador escribe el
  // único que hay, la ficha no tiene por qué salir en blanco al consultarla.
  // Si la ficha ya tiene uno, no se pisa: puede ser otro de verdad.
  if (typeof updates.correo === 'string' && updates.correo.trim()) {
    const { data: ficha } = await supabase
      .from('worker_profiles')
      .select('user_id, email_personal')
      .eq('user_id', id)
      .maybeSingle()
    if (ficha && !(ficha.email_personal ?? '').trim()) {
      await supabase
        .from('worker_profiles')
        .update({ email_personal: updates.correo.trim().toLowerCase(), updated_at: new Date().toISOString() })
        .eq('user_id', id)
    }
  }

  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('personal.retirar')
  if (!authorized) return NextResponse.json({ error: 'No tiene permiso para retirar trabajadores' }, { status: 403 })

  const { id, ids } = await req.json()
  const retirarIds: string[] = ids || (id ? [id] : [])
  if (!retirarIds.length) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  // Quitar a alguien de la lista es RETIRARLO (baja lógica), nunca borrarlo: el
  // historial de ingresos, formación y certificados debe conservarse y la persona
  // pasa a Retirados, desde donde se puede reactivar. El borrado físico existe solo
  // en /api/users/[id]/delete-permanent y es exclusivo del superadmin.
  let query = supabase
    .from('users')
    .update({ active: false, retired_at: new Date().toISOString() })
    .in('id', retirarIds)
    .eq('role', 'worker')
    .is('retired_at', null)
  if (companyId) query = query.eq('company_id', companyId)

  const { data, error } = await query.select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, retirados: data?.length ?? 0 })
}
