import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

/**
 * Las IPS que realizan los exámenes médicos ocupacionales. Quien consulta salud
 * ocupacional las ve; quien la gestiona las registra y las activa o desactiva.
 * No se borran: una IPS usada en exámenes anteriores queda en el registro.
 */

const MAX_NOMBRE = 160

function nombreLimpio(v: unknown): { error?: string; nombre?: string } {
  if (typeof v !== 'string') return { error: 'Escriba el nombre de la IPS' }
  const nombre = v.replace(/\s+/g, ' ').trim()
  if (!nombre) return { error: 'Escriba el nombre de la IPS' }
  if (nombre.length > MAX_NOMBRE) return { error: `El nombre pasa de ${MAX_NOMBRE} caracteres` }
  return { nombre }
}

export async function GET() {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver', 'sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const { data, error } = await supabase.from('salud_prestadores')
    .select('id, nombre, activo').eq('company_id', companyId).order('nombre')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ prestadores: data ?? [] })
}

export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const n = nombreLimpio(b.nombre)
  if (n.error) return NextResponse.json({ error: n.error }, { status: 400 })

  const { data, error } = await supabase.from('salud_prestadores')
    .insert({ company_id: companyId, nombre: n.nombre })
    .select('id, nombre, activo').single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'Esa IPS ya está registrada' }, { status: 409 })
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ prestador: data })
}

export async function PATCH(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== 'string') return NextResponse.json({ error: 'Falta la IPS' }, { status: 400 })

  const { data: previa } = await supabase.from('salud_prestadores').select('nombre')
    .eq('id', b.id).eq('company_id', companyId).maybeSingle()
  if (!previa) return NextResponse.json({ error: 'La IPS no existe' }, { status: 404 })

  const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (b.nombre !== undefined) {
    const n = nombreLimpio(b.nombre)
    if (n.error) return NextResponse.json({ error: n.error }, { status: 400 })
    cambios.nombre = n.nombre
  }
  if (b.activo !== undefined) cambios.activo = b.activo === true

  const { data, error } = await supabase.from('salud_prestadores')
    .update(cambios).eq('id', b.id).eq('company_id', companyId)
    .select('id, nombre, activo').maybeSingle()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'Ya existe una IPS con ese nombre' }, { status: 409 })
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'La IPS no existe' }, { status: 404 })
  // Un cambio de nombre se traslada a los exámenes que ya tenían esa IPS escrita.
  if (previa.nombre !== data.nombre) {
    const { error: errEx } = await supabase.from('salud_examenes')
      .update({ prestador: data.nombre }).eq('company_id', companyId).eq('prestador', previa.nombre)
    if (errEx) return NextResponse.json({ error: 'La IPS se cambió, pero no se actualizaron sus exámenes: ' + errEx.message }, { status: 500 })
  }
  return NextResponse.json({ prestador: data })
}
