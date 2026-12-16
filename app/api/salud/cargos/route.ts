import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { BLOQUES_CARGO, EXAMENES_CARGO } from '@/lib/salud'
import { sincronizarCargosEmpresa } from '@/lib/salud-cargos'

/**
 * El profesiograma: el catálogo de cargos con los exámenes que le corresponden
 * a cada uno en cada bloque (ingreso, periódico, cambio, reintegro, egreso),
 * su periodicidad y sus factores de riesgo.
 *
 * Lo lee quien consulta salud ocupacional y lo edita quien la gestiona. Un cargo
 * con personas asignadas no se borra: primero se cambian esas personas.
 */

const BLOQUES = new Set(BLOQUES_CARGO.map(b => b.id))
const EXAMENES = new Set(EXAMENES_CARGO.map(e => e.id))
const MAX_NOMBRE = 160
const MAX_FACTORES = 60

interface ExamenEntrada { bloque: string; examen: string }

/** Valida y limpia la lista de exámenes. Devuelve error legible o la lista limpia. */
function validarExamenes(entrada: unknown): { error?: string; lista?: ExamenEntrada[] } {
  if (entrada === undefined) return { lista: undefined }
  if (!Array.isArray(entrada)) return { error: 'Los exámenes llegaron en un formato que no se reconoce' }
  const vistos = new Set<string>()
  const lista: ExamenEntrada[] = []
  for (const e of entrada) {
    const bloque = String((e as any)?.bloque ?? '')
    const examen = String((e as any)?.examen ?? '')
    if (!BLOQUES.has(bloque)) return { error: `Bloque no válido: ${bloque}` }
    if (!EXAMENES.has(examen)) return { error: `Examen no válido: ${examen}` }
    const clave = `${bloque}|${examen}`
    if (vistos.has(clave)) continue
    vistos.add(clave)
    lista.push({ bloque, examen })
  }
  return { lista }
}

function validarFactores(entrada: unknown): { error?: string; lista?: string[] } {
  if (entrada === undefined) return { lista: undefined }
  if (!Array.isArray(entrada)) return { error: 'Los factores llegaron en un formato que no se reconoce' }
  const lista = entrada.map(x => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (lista.length > MAX_FACTORES) return { error: `Son más de ${MAX_FACTORES} factores` }
  if (lista.some(x => x.length > 200)) return { error: 'Un factor pasa de 200 caracteres' }
  return { lista }
}

function validarPeriodicidad(v: unknown): { error?: string; meses?: number } {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1 || n > 60) return { error: 'La periodicidad va de 1 a 60 meses' }
  return { meses: n }
}

export async function GET() {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver', 'sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const [cargos, examenes, personas] = await Promise.all([
    supabase.from('salud_cargos')
      .select('id, nombre, periodicidad_meses, factores, orden, activo')
      .eq('company_id', companyId).order('orden'),
    supabase.from('salud_cargo_examenes').select('cargo_id, bloque, examen'),
    supabase.from('users').select('cargo_id')
      .eq('company_id', companyId).eq('role', 'worker').eq('active', true).is('retired_at', null).not('cargo_id', 'is', null),
  ])
  const error = cargos.error || examenes.error || personas.error
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const idsDeLaEmpresa = new Set((cargos.data ?? []).map((c: any) => c.id))
  const porCargo = new Map<string, ExamenEntrada[]>()
  for (const e of examenes.data ?? []) {
    if (!idsDeLaEmpresa.has((e as any).cargo_id)) continue
    const lista = porCargo.get((e as any).cargo_id) ?? []
    lista.push({ bloque: (e as any).bloque, examen: (e as any).examen })
    porCargo.set((e as any).cargo_id, lista)
  }
  const conteo = new Map<string, number>()
  for (const p of personas.data ?? []) conteo.set((p as any).cargo_id, (conteo.get((p as any).cargo_id) ?? 0) + 1)

  return NextResponse.json({
    cargos: (cargos.data ?? []).map((c: any) => ({
      ...c,
      examenes: porCargo.get(c.id) ?? [],
      personas: conteo.get(c.id) ?? 0,
    })),
  })
}

export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No tiene permiso para gestionar el profesiograma' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  const nombre = String(b.nombre ?? '').replace(/\s+/g, ' ').trim()
  if (!nombre) return NextResponse.json({ error: 'Escriba el nombre del cargo' }, { status: 400 })
  if (nombre.length > MAX_NOMBRE) return NextResponse.json({ error: `El nombre pasa de ${MAX_NOMBRE} caracteres` }, { status: 400 })

  const per = validarPeriodicidad(b.periodicidad_meses ?? 12)
  if (per.error) return NextResponse.json({ error: per.error }, { status: 400 })
  const ex = validarExamenes(b.examenes ?? [])
  if (ex.error) return NextResponse.json({ error: ex.error }, { status: 400 })
  const fa = validarFactores(b.factores ?? [])
  if (fa.error) return NextResponse.json({ error: fa.error }, { status: 400 })

  const { data: ultimo } = await supabase.from('salud_cargos').select('orden')
    .eq('company_id', companyId).order('orden', { ascending: false }).limit(1).maybeSingle()

  const { data: creado, error } = await supabase.from('salud_cargos').insert({
    company_id: companyId, nombre, periodicidad_meses: per.meses,
    factores: fa.lista ?? [], orden: (ultimo?.orden ?? 0) + 1, activo: true,
  }).select('id, nombre, periodicidad_meses, factores, orden, activo').single()
  if (error) {
    const duplicado = error.code === '23505'
    return NextResponse.json({ error: duplicado ? 'Ya existe un cargo con ese nombre' : error.message }, { status: duplicado ? 409 : 500 })
  }

  if (ex.lista?.length) {
    const { error: errEx } = await supabase.from('salud_cargo_examenes')
      .insert(ex.lista.map(e => ({ cargo_id: creado.id, ...e })))
    if (errEx) return NextResponse.json({ error: errEx.message }, { status: 500 })
  }
  await sincronizarCargosEmpresa(companyId)
  return NextResponse.json({ ...creado, examenes: ex.lista ?? [] }, { status: 201 })
}

export async function PATCH(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No tiene permiso para gestionar el profesiograma' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el cargo' }, { status: 400 })
  const b = await req.json().catch(() => ({}))

  const { data: actual } = await supabase.from('salud_cargos').select('id, nombre')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Cargo no encontrado' }, { status: 404 })

  const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (b.nombre !== undefined) {
    const nombre = String(b.nombre).replace(/\s+/g, ' ').trim()
    if (!nombre || nombre.length > MAX_NOMBRE) return NextResponse.json({ error: 'El nombre del cargo no es válido' }, { status: 400 })
    cambios.nombre = nombre
  }
  if (b.periodicidad_meses !== undefined) {
    const per = validarPeriodicidad(b.periodicidad_meses)
    if (per.error) return NextResponse.json({ error: per.error }, { status: 400 })
    cambios.periodicidad_meses = per.meses
  }
  if (b.activo !== undefined) cambios.activo = Boolean(b.activo)
  const fa = validarFactores(b.factores)
  if (fa.error) return NextResponse.json({ error: fa.error }, { status: 400 })
  if (fa.lista !== undefined) cambios.factores = fa.lista
  const ex = validarExamenes(b.examenes)
  if (ex.error) return NextResponse.json({ error: ex.error }, { status: 400 })

  const { error } = await supabase.from('salud_cargos').update(cambios).eq('id', id).eq('company_id', companyId)
  if (error) {
    const duplicado = error.code === '23505'
    return NextResponse.json({ error: duplicado ? 'Ya existe un cargo con ese nombre' : error.message }, { status: duplicado ? 409 : 500 })
  }

  // Los exámenes se reemplazan completos: lo que llega es la lista final.
  if (ex.lista !== undefined) {
    const { error: errBorrar } = await supabase.from('salud_cargo_examenes').delete().eq('cargo_id', id)
    if (errBorrar) return NextResponse.json({ error: errBorrar.message }, { status: 500 })
    if (ex.lista.length) {
      const { error: errEx } = await supabase.from('salud_cargo_examenes')
        .insert(ex.lista.map(e => ({ cargo_id: id, ...e })))
      if (errEx) return NextResponse.json({ error: errEx.message }, { status: 500 })
    }
  }

  // Si cambió el nombre, el texto de cargo de cada persona asignada lo sigue.
  if (typeof cambios.nombre === 'string' && cambios.nombre !== actual.nombre) {
    await supabase.from('users').update({ cargo: cambios.nombre }).eq('cargo_id', id).eq('company_id', companyId)
  }
  await sincronizarCargosEmpresa(companyId)
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No tiene permiso para gestionar el profesiograma' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el cargo' }, { status: 400 })

  const { count } = await supabase.from('users').select('id', { count: 'exact', head: true })
    .eq('cargo_id', id).eq('company_id', companyId).eq('role', 'worker')
  if ((count ?? 0) > 0) {
    return NextResponse.json({
      error: `Este cargo tiene ${count} persona(s) asignada(s). Cámbielas de cargo antes de borrarlo, o desactívelo.`,
    }, { status: 409 })
  }
  const { error } = await supabase.from('salud_cargos').delete().eq('id', id).eq('company_id', companyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
