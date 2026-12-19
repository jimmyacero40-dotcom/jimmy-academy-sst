import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getActiveCompanyId, getCurrentUser, requierePermiso } from '@/lib/get-company'
import { requierePermisoAdmin } from '@/lib/get-company'

// GET /api/trainings/[id]/completions
// Optional query params:
//   ?from=YYYY-MM-DD&to=YYYY-MM-DD  → filter by certificate issued date
//   (omit both)                      → return ALL completions for this training
//
// Source of truth: `certificates` table — always inserted when a worker completes.
// `enrollments.status` is NOT reliable (update conditions often fail silently).
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const autorizacion = await requierePermisoAdmin('formacion.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user)
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const companyId = await getActiveCompanyId()
  const trainingId = parseInt(params.id)
  const url  = new URL(req.url)
  const from = url.searchParams.get('from') || null
  const to   = url.searchParams.get('to')   || null
  // `asignados` lista a quienes tienen la capacitación asignada, hayan
  // terminado o no. Hace falta para una capacitación presencial recién
  // programada: la lista de asistencia se arma ANTES de que nadie la complete,
  // y hasta ahora solo se podía partir de los certificados ya emitidos.
  const soloAsignados = url.searchParams.get('modo') === 'asignados'

  // 1. Resolve training title from training_id
  const { data: training, error: tErr } = await supabase
    .from('trainings')
    .select('id, title')
    .eq('id', trainingId)
    .single()

  if (tErr || !training)
    return NextResponse.json({ error: 'Capacitación no encontrada' }, { status: 404 })

  // 2a. Los asignados salen de enrollments, no de los certificados.
  if (soloAsignados) {
    let qe = supabase
      .from('enrollments')
      .select('user_id, users!enrollments_user_id_fkey(id, name, cedula, cargo, active, retired_at)')
      .eq('training_id', trainingId)
    if (companyId) qe = qe.eq('company_id', companyId)

    const { data: inscritos, error: eErr } = await qe
    if (eErr) return NextResponse.json({ error: eErr.message }, { status: 500 })

    const gente = (inscritos ?? [])
      .map((e: any) => e.users)
      .filter((u: any) => u && u.active && !u.retired_at)

    const firmas = gente.length
      ? (await supabase.from('signatures').select('user_id, signature_data').in('user_id', gente.map((u: any) => u.id))).data ?? []
      : []
    const firmaDe: Record<string, string> = {}
    for (const f of firmas) if (f.signature_data) firmaDe[f.user_id] = f.signature_data

    const participants = gente
      .map((u: any) => ({ name: u.name ?? '', cedula: u.cedula ?? '', cargo: u.cargo ?? '', signature: firmaDe[u.id] ?? null }))
      .sort((a: any, b: any) => a.name.localeCompare(b.name, 'es'))

    return NextResponse.json({ participants, total: participants.length })
  }

  // 2. Build certificates query
  //    - Always filter by course title (derived from training_id — user never types it)
  //    - Apply date range on `issued` only when both params are present
  let q = supabase
    .from('certificates')
    .select('user_id, name, cedula, course, issued, firma_asistencia')
    .eq('course', training.title)

  if (companyId) q = q.eq('company_id', companyId)
  if (from && to) {
    // `issued` lleva hora. Si el tope se compara contra la fecha pelada, el
    // «hasta» corta a la medianoche y el propio día queda por fuera: pedir un
    // solo día no devolvía a nadie. El tope va al día siguiente, exclusivo.
    const siguiente = new Date(to + 'T00:00:00Z')
    siguiente.setUTCDate(siguiente.getUTCDate() + 1)
    q = q.gte('issued', from).lt('issued', siguiente.toISOString().slice(0, 10))
  }

  const { data: certs, error: cErr } = await q
  if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 })

  // 3. Enrich each certificate with cargo (from users) and digital signature
  const participants = []
  for (const c of (certs || [])) {
    let cargo = ''
    let signatureData: string | null = null

    if (c.user_id) {
      const [usrRes, sigRes] = await Promise.all([
        supabase.from('users').select('cargo').eq('id', c.user_id).single(),
        supabase.from('signatures').select('signature_data').eq('user_id', c.user_id).limit(1).single(),
      ])
      cargo         = usrRes.data?.cargo || ''
      // La firma que dibujó al certificarse en esta capacitación manda; si no
      // la hay, la firma guardada en «Mi Firma».
      signatureData = c.firma_asistencia || sigRes.data?.signature_data || null
    }

    participants.push({
      name:      c.name   || '',
      cedula:    c.cedula || '',
      cargo,
      signature: signatureData,
      // El día en que la presentó: es lo que se ve en Trazabilidad y lo que
      // permite comprobar que la lista corresponde a esa jornada.
      fecha:     c.issued || null,
    })
  }

  // Aprobar la evaluación también es asistencia: vio el material y la presentó.
  // Quien aprobó pero todavía no ha firmado el certificado entra con su firma
  // guardada, y el certificado (si lo firma después) no le cambia el renglón.
  const { data: aprobados } = await supabase
    .from('enrollments')
    .select('user_id, progreso_at, users!enrollments_user_id_fkey(id, name, cedula, cargo, active, retired_at)')
    .eq('training_id', trainingId)
    .not('score', 'is', null)
  const aprobadosActivos = (aprobados ?? [])
    .filter((e: any) => e.users && e.users.active && !e.users.retired_at)
    .filter((e: any) => {
      if (!from || !to) return true
      const dia = String(e.progreso_at ?? '').slice(0, 10)
      return dia >= from && dia <= to
    })
  if (aprobadosActivos.length) {
    const ids = aprobadosActivos.map((e: any) => e.user_id)
    const { data: firmasGuardadas } = await supabase
      .from('signatures').select('user_id, signature_data').in('user_id', ids)
    const firmaGuardada: Record<string, string> = {}
    for (const f of firmasGuardadas ?? []) if (f.signature_data) firmaGuardada[f.user_id] = f.signature_data
    for (const e of aprobadosActivos as any[]) {
      participants.push({
        name: e.users.name || '',
        cedula: e.users.cedula || '',
        cargo: e.users.cargo || '',
        signature: firmaGuardada[e.user_id] || null,
        fecha: String(e.progreso_at ?? '').slice(0, 10) || null,
      })
    }
  }

  // Una persona, un renglón: si repitió el curso no debe salir dos veces en la
  // misma lista. Y en orden alfabético, como se firma en papel.
  const unicos = new Map<string, any>()
  for (const p of participants) {
    const k = p.cedula || p.name
    if (!unicos.has(k)) unicos.set(k, p)
  }
  const lista = [...unicos.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))

  return NextResponse.json({ participants: lista, total: lista.length })
}
