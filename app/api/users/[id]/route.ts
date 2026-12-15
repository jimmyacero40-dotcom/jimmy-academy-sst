import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('personal.ver')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const userId = params.id

  // Fetch user
  const { data: user, error: userErr } = await supabase
    .from('users')
    .select('id, name, email, cedula, role, area, cargo, active, created_at, retired_at')
    .eq('id', userId)
    .single()

  if (userErr || !user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })

  // Las capacitaciones de la persona.
  //
  // Se trae el estado de la ronda para poder descartar las canceladas: cancelar
  // una ronda no borra las inscripciones, así que una capacitación que el
  // administrador ya quitó seguía apareciendo en la hoja de vida del trabajador
  // como si estuviera pendiente. Es el mismo filtro que ya tiene Trazabilidad.
  const { data: todas } = await supabase
    .from('enrollments')
    .select(`
      id, status, due_date, started_at, completed_at, score, created_at,
      trainings(id, title, category, duration),
      plan_items(estado)
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  const enrollments = (todas ?? [])
    .filter((e: any) => e.plan_items?.estado !== 'cancelada')
    .map(({ plan_items, ...resto }: any) => resto)

  // Fetch certificates
  const { data: certificates } = await supabase
    .from('certificates')
    .select('id, code, course, issued, expires, score, duration')
    .eq('user_id', userId)
    .order('issued', { ascending: false })

  // Fetch groups
  const { data: groupLinks } = await supabase
    .from('user_groups')
    .select('groups(id, name, color)')
    .eq('user_id', userId)

  const groups = (groupLinks || []).map((g: any) => g.groups).filter(Boolean)

  // La ficha sociodemográfica.
  const { data: workerProfile } = await supabase
    .from('worker_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  /*
   * La firma vive en su propia tabla, no en la ficha.
   *
   * Esta pantalla la devolvía sin ella, así que la ficha de cualquiera decía
   * «falta la firma» aunque la persona hubiera firmado: el listado de
   * trabajadores sí la traía y mostraba 100 %, y las dos pantallas se
   * contradecían. Se trae igual que allá.
   */
  const { data: firma } = await supabase
    .from('signatures').select('signature_data').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()

  return NextResponse.json({
    user,
    enrollments,
    certificates: certificates ?? [],
    groups,
    workerProfile: workerProfile
      ? {
          ...workerProfile,
          // El área y el cargo son los de la cuenta (lo que muestra Personas).
          area_confirmada: user?.area ?? '',
          cargo_confirmado: user?.cargo ?? '',
          firma_electronica: firma?.signature_data ?? null,
        }
      : null,
  })
}
