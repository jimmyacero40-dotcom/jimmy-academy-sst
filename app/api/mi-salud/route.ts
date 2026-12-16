import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { ESTADOS_CITA } from '@/lib/salud'

/**
 * La salud ocupacional del propio trabajador: sus exámenes, las
 * recomendaciones que SST le publicó y sus citas. Cada ruta trabaja solo con
 * lo de quien pregunta; nadie ve la salud de otro desde aquí.
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  // El cargo del trabajador: de ahí salen sus exámenes. Si todavía no lo ha
  // escogido, la pantalla le pide que lo haga; la lista es la del profesiograma.
  const { data: yo } = await supabase.from('users').select('cargo_id, company_id').eq('id', user.id).single()
  const [cargosEmpresa, cargoPropio] = await Promise.all([
    supabase.from('salud_cargos').select('id, nombre, periodicidad_meses, activo')
      .eq('company_id', yo?.company_id ?? '').order('orden'),
    yo?.cargo_id
      ? supabase.from('salud_cargos').select('id, nombre, periodicidad_meses').eq('id', yo.cargo_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  const examenesDelCargo = yo?.cargo_id
    ? await supabase.from('salud_cargo_examenes').select('bloque, examen').eq('cargo_id', yo.cargo_id)
    : { data: [], error: null }

  const [examenes, recomendaciones, citas] = await Promise.all([
    supabase.from('salud_examenes')
      .select('id, tipo, nombre, estado, fecha_realizado, vence, prestador, concepto')
      .eq('user_id', user.id)
      .order('fecha_realizado', { ascending: false, nullsFirst: false }),
    // Solo las publicadas: lo que está en borrador es de SST y todavía no le toca.
    supabase.from('salud_recomendaciones')
      .select('id, tipo, texto, fecha_emision, fecha_limite, estado, publicada_at, firmada_at, firmada_nombre, cumplida_at, examen_id')
      .eq('user_id', user.id).not('publicada_at', 'is', null)
      .order('publicada_at', { ascending: false }),
    supabase.from('salud_citas')
      .select('id, recomendacion_id, fecha, hora, lugar, motivo, estado')
      .eq('user_id', user.id)
      .order('fecha', { ascending: false }),
  ])

  const error = examenes.error || recomendaciones.error || citas.error || cargosEmpresa.error || cargoPropio.error || examenesDelCargo.error
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({
    cargo: cargoPropio.data ? { ...cargoPropio.data, examenes: examenesDelCargo.data ?? [] } : null,
    cargos: (cargosEmpresa.data ?? []).filter((c: any) => c.activo).map((c: any) => ({ id: c.id, nombre: c.nombre })),
    examenes: examenes.data ?? [],
    recomendaciones: recomendaciones.data ?? [],
    citas: citas.data ?? [],
  })
}

/** El trabajador registra una cita: con sus palabras, y si quiere, por qué recomendación es. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  if (!(typeof b.fecha === 'string' && FECHA.test(b.fecha))) return NextResponse.json({ error: 'Indique la fecha de la cita' }, { status: 400 })
  if (b.hora && !(typeof b.hora === 'string' && HORA.test(b.hora))) return NextResponse.json({ error: 'La hora no es válida' }, { status: 400 })
  const motivo = typeof b.motivo === 'string' ? b.motivo.trim() : ''
  if (!motivo) return NextResponse.json({ error: 'Cuéntenos por qué es la cita' }, { status: 400 })
  if (motivo.length > 300) return NextResponse.json({ error: 'El motivo es muy largo' }, { status: 400 })

  if (b.recomendacion_id) {
    const { data: rec } = await supabase.from('salud_recomendaciones').select('id')
      .eq('id', b.recomendacion_id).eq('user_id', user.id).not('publicada_at', 'is', null).maybeSingle()
    if (!rec) return NextResponse.json({ error: 'Esa recomendación no es suya' }, { status: 400 })
  }

  const { data, error } = await supabase.from('salud_citas').insert({
    company_id: user.company_id,
    user_id: user.id,
    recomendacion_id: b.recomendacion_id || null,
    fecha: b.fecha,
    hora: b.hora || null,
    lugar: typeof b.lugar === 'string' && b.lugar.trim() ? b.lugar.trim().slice(0, 120) : null,
    motivo,
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

/** Cambiar la fecha, la hora o el estado de una cita propia. */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la cita' }, { status: 400 })

  const b = await req.json().catch(() => ({}))
  const cambios: Record<string, any> = {}
  if ('estado' in b) {
    if (!(b.estado in ESTADOS_CITA)) return NextResponse.json({ error: 'Estado no válido' }, { status: 400 })
    cambios.estado = b.estado
  }
  if ('fecha' in b) {
    if (!(typeof b.fecha === 'string' && FECHA.test(b.fecha))) return NextResponse.json({ error: 'La fecha no es válida' }, { status: 400 })
    cambios.fecha = b.fecha
  }
  if ('hora' in b) {
    if (b.hora && !(typeof b.hora === 'string' && HORA.test(b.hora))) return NextResponse.json({ error: 'La hora no es válida' }, { status: 400 })
    cambios.hora = b.hora || null
  }
  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })

  const { data, error } = await supabase.from('salud_citas')
    .update({ ...cambios, updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', user.id).select().maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Esa cita no existe' }, { status: 404 })
  return NextResponse.json(data)
}

/** Quitar una cita que se registró por error. */
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la cita' }, { status: 400 })

  const { error } = await supabase.from('salud_citas').delete().eq('id', id).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
