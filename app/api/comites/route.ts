import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { TIPOS_COMITE, finDeVigencia, type TipoComite } from '@/lib/comites'

export const dynamic = 'force-dynamic'

/**
 * Los comités de la empresa.
 *
 * Los integrantes no se guardan aquí: son el grupo de Personal al que está
 * amarrado el comité. Así, cuando entra o sale alguien del COPASST se cambia
 * en un solo sitio y las actas siguientes salen con la gente correcta.
 */

async function quien() {
  const user = await getCurrentUser()
  if (!user) return null
  const puede = user.role === 'superadmin' || user.role === 'comite'
    || tienePermiso(user.role, (user as any).permissions, 'comites.ver')
  return puede ? user : null
}

const administra = (user: any) =>
  user.role === 'superadmin' || tienePermiso(user.role, user.permissions, 'comites.administrar')

export async function GET() {
  const user = await quien()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  let q = supabase.from('comites').select('*').order('tipo')
  if (companyId) q = q.eq('company_id', companyId)
  /*
   * La cuenta de un comité solo ve el suyo.
   *
   * Es una cuenta de oficio, y el comité de convivencia es reservado: la
   * cuenta de brigadas no tiene por qué ver quién lo integra ni, más adelante,
   * sus actas. Se filtra aquí y no solo en la pantalla, porque ocultar el
   * botón no impide escribir la dirección.
   */
  if (user.role === 'comite') q = q.eq('cuenta_id', user.id)
  const { data: comites, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const grupos = [...new Set((comites ?? []).map(c => c.group_id).filter(Boolean))]
  const { data: enGrupo } = grupos.length
    ? await supabase.from('user_groups').select('group_id, user_id, rol_comite, condicion_comite').in('group_id', grupos)
    : { data: [] as any[] }
  const { data: gruposInfo } = grupos.length
    ? await supabase.from('groups').select('id, name').in('id', grupos)
    : { data: [] as any[] }
  const nombreGrupo = new Map((gruposInfo ?? []).map((g: any) => [g.id, g.name]))

  const ids = [...new Set((enGrupo ?? []).map((e: any) => e.user_id))]
  const { data: personas } = ids.length
    ? await supabase.from('users').select('id, name, cedula, cargo').in('id', ids)
    : { data: [] as any[] }
  const persona = new Map((personas ?? []).map((p: any) => [p.id, p]))

  // Las reuniones vienen después; por ahora el módulo las lee si existen.
  const { data: reuniones } = await supabase
    .from('comite_reuniones').select('comite_id, fecha').order('fecha', { ascending: false })
    .then(r => r, () => ({ data: [] as any[] }))
  const ultimaDe = new Map<string, string>()
  for (const r of reuniones ?? []) {
    if (!ultimaDe.has(r.comite_id)) ultimaDe.set(r.comite_id, r.fecha)
  }

  const hoy = new Date().toISOString().slice(0, 10)
  const dias = (f: string | null) => f
    ? Math.floor((new Date(hoy + 'T12:00:00').getTime()
        - new Date(String(f).slice(0, 10) + 'T12:00:00').getTime()) / 86400000)
    : null

  const salida = (comites ?? []).map((c: any) => {
    const integrantes = (enGrupo ?? [])
      .filter((e: any) => e.group_id === c.group_id)
      .map((e: any) => {
        const p = persona.get(e.user_id)
        return {
          user_id: e.user_id, nombre: p?.name ?? 'Sin nombre',
          cedula: p?.cedula ?? null, cargo: p?.cargo ?? null,
          rol_comite: e.rol_comite ?? null,
          condicion_comite: e.condicion_comite ?? null,
        }
      })
      .sort((a: any, b: any) => a.nombre.localeCompare(b.nombre))

    const ultima = ultimaDe.get(c.id) ?? null
    // La próxima toca a los N días de la última; sin reuniones, desde que se
    // conformó, porque desde ahí ya debía estar sesionando.
    const base = ultima ?? c.vigencia_inicio
    let proxima: string | null = null
    if (base) {
      const d = new Date(String(base).slice(0, 10) + 'T12:00:00')
      d.setDate(d.getDate() + c.periodicidad_dias)
      proxima = d.toISOString().slice(0, 10)
    }

    return {
      ...c,
      grupo_nombre: c.group_id ? nombreGrupo.get(c.group_id) ?? null : null,
      integrantes,
      ultima_reunion: ultima,
      proxima_reunion: proxima,
      dias_sin_reunirse: dias(base),
    }
  })

  // Las cuentas de oficio de comité, para poder amarrarlas desde la ficha.
  const { data: cuentas } = administra(user)
    ? await supabase.from('users').select('id, name, email, cedula').eq('role', 'comite')
    : { data: [] as any[] }

  return NextResponse.json({
    comites: salida,
    cuentas: cuentas ?? [],
    puedeAdministrar: administra(user),
  })
}

/** Registrar un comité. La vigencia se calcula sola a partir del inicio. */
export async function POST(req: NextRequest) {
  const user = await quien()
  if (!user || !administra(user)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  const companyId = await getActiveCompanyId()
  const b = await req.json().catch(() => ({}))

  const tipo = String(b.tipo ?? '') as TipoComite
  if (!TIPOS_COMITE[tipo]) {
    return NextResponse.json({ error: 'Tipo de comité no válido' }, { status: 400 })
  }
  const base = TIPOS_COMITE[tipo]

  const fila = {
    company_id: companyId,
    group_id: b.group_id || null,
    cuenta_id: b.cuenta_id || null,
    tipo,
    nombre: String(b.nombre ?? base.label).trim().slice(0, 200),
    vigencia_inicio: b.vigencia_inicio || null,
    vigencia_fin: b.vigencia_fin || finDeVigencia(b.vigencia_inicio),
    documento_codigo: String(b.documento_codigo ?? '').trim() || null,
    documento_fecha: b.documento_fecha || null,
    periodicidad_dias: Number(b.periodicidad_dias) || base.periodicidad,
    reservado: b.reservado ?? base.reservado,
  }

  const { data, error } = await supabase.from('comites').insert(fila).select().single()
  if (error) {
    const repetido = /duplicate key/i.test(error.message)
    return NextResponse.json({
      error: /comites_cuenta_unica/.test(error.message)
        ? 'Esa cuenta ya opera otro comité. Cada cuenta de comité maneja uno solo.'
        : repetido
          ? 'Ya hay un comité de ese tipo con esa misma fecha de inicio de vigencia'
          : error.message,
    }, { status: repetido ? 409 : 500 })
  }
  return NextResponse.json(data, { status: 201 })
}

/** Corregir el comité, o el papel de alguno de sus integrantes. */
export async function PATCH(req: NextRequest) {
  const user = await quien()
  if (!user || !administra(user)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  const companyId = await getActiveCompanyId()
  const b = await req.json().catch(() => ({}))

  // El papel de un integrante vive en su membresía del grupo, no en el comité:
  // es lo que esa persona es dentro de ese grupo.
  if (b.rol_de) {
    const { group_id, user_id, rol_comite, condicion_comite } = b.rol_de
    if (!group_id || !user_id) {
      return NextResponse.json({ error: 'Falta el grupo o la persona' }, { status: 400 })
    }
    const cambio: Record<string, any> = {}
    if (rol_comite !== undefined) cambio.rol_comite = String(rol_comite ?? '').trim() || null
    if (condicion_comite !== undefined) {
      const v = String(condicion_comite ?? '').trim()
      cambio.condicion_comite = v === 'principal' || v === 'suplente' ? v : null
    }
    const { error } = await supabase.from('user_groups')
      .update(cambio)
      .eq('group_id', group_id).eq('user_id', user_id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (!b.id) return NextResponse.json({ error: 'Falta el comité' }, { status: 400 })

  const cambios: Record<string, any> = { updated_at: new Date().toISOString() }
  for (const campo of ['nombre', 'documento_codigo']) {
    if (b[campo] !== undefined) cambios[campo] = String(b[campo] ?? '').trim() || null
  }
  for (const campo of ['vigencia_inicio', 'vigencia_fin', 'documento_fecha']) {
    if (b[campo] !== undefined) cambios[campo] = b[campo] || null
  }
  for (const campo of ['group_id', 'activo', 'reservado']) {
    if (b[campo] !== undefined) cambios[campo] = b[campo]
  }
  if (b.cuenta_id !== undefined) cambios.cuenta_id = b.cuenta_id || null
  if (b.periodicidad_dias !== undefined) {
    cambios.periodicidad_dias = Math.max(1, Number(b.periodicidad_dias) || 30)
  }
  // Al mover el inicio, el fin se recalcula salvo que lo manden escrito.
  if (b.vigencia_inicio !== undefined && b.vigencia_fin === undefined) {
    cambios.vigencia_fin = finDeVigencia(b.vigencia_inicio)
  }

  let q = supabase.from('comites').update(cambios).eq('id', b.id)
  if (companyId) q = q.eq('company_id', companyId)
  const { data, error } = await q.select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
