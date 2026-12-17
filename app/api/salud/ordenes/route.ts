import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { TIPOS_EXAMEN, EXAMENES_CARGO, ETIQUETA_EXAMEN_CARGO } from '@/lib/salud'

/**
 * Las órdenes de examen médico ocupacional que Talento Humano envía a una IPS.
 * Quien consulta salud ocupacional las ve; quien la gestiona las crea. La IPS
 * tiene que estar en el registro de IPS activas, y las personas son trabajadores
 * activos de la empresa o personas que todavía no lo son (nombre, cédula, cargo).
 */

const MAX_PERSONAS = 200
const MAX_EXAMENES = 30
const MAX_TEXTO = 120

const SELECT_ORDEN = 'id, numero, fecha, prestador, tipo, cargo, examenes, personas, notas, creado_por_nombre, created_at'

function texto(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, max) : null
}

export async function GET() {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver', 'sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const { data, error } = await supabase.from('salud_ordenes')
    .select(SELECT_ORDEN).eq('company_id', companyId)
    .order('numero', { ascending: false }).limit(300)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ordenes: data ?? [] })
}

export async function POST(req: NextRequest) {
  const { authorized, companyId, user } = await requierePermiso('sst.salud.gestionar')
  if (!authorized || !companyId || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => ({}))

  if (!TIPOS_EXAMEN.some(t => t.id === b.tipo)) return NextResponse.json({ error: 'Escoja el tipo de examen' }, { status: 400 })

  // La IPS tiene que ser una de las activas del registro.
  const prestador = texto(b.prestador, 160)
  if (!prestador) return NextResponse.json({ error: 'Escoja la IPS a la que se envía la orden' }, { status: 400 })
  const { data: ips } = await supabase.from('salud_prestadores').select('nombre')
    .eq('company_id', companyId).eq('activo', true).eq('nombre', prestador).maybeSingle()
  if (!ips) return NextResponse.json({ error: 'Escoja una IPS de la lista. Si no está, regístrela primero en la pestaña IPS.' }, { status: 400 })

  // Exámenes: los del profesiograma que se marcaron, más los que se escriban a mano.
  const ids: string[] = Array.isArray(b.examenes) ? b.examenes : []
  const validos = new Set(EXAMENES_CARGO.map(e => e.id))
  const delProfesiograma = [...new Set(ids.filter(id => validos.has(id)))].map(id => ETIQUETA_EXAMEN_CARGO[id])
  const otros = (Array.isArray(b.otros) ? b.otros : [])
    .map((x: unknown) => texto(x, MAX_TEXTO)).filter((x: string | null): x is string => !!x)
  const examenes = [...delProfesiograma, ...otros]
  if (examenes.length === 0) return NextResponse.json({ error: 'Escoja al menos un examen' }, { status: 400 })
  if (examenes.length > MAX_EXAMENES) return NextResponse.json({ error: `Son más de ${MAX_EXAMENES} exámenes` }, { status: 400 })

  // Personas: trabajadores activos de la empresa, o personas externas con nombre.
  const entradas: any[] = Array.isArray(b.personas) ? b.personas : []
  if (entradas.length === 0) return NextResponse.json({ error: 'Agregue al menos una persona' }, { status: 400 })
  if (entradas.length > MAX_PERSONAS) return NextResponse.json({ error: `Son más de ${MAX_PERSONAS} personas` }, { status: 400 })

  const idsEmpresa = [...new Set(entradas.filter(p => typeof p?.user_id === 'string').map(p => p.user_id as string))]
  const enEmpresa = new Map<string, { name: string; cedula: string | null; cargo: string | null }>()
  if (idsEmpresa.length) {
    const { data: trabajadores } = await supabase.from('users')
      .select('id, name, cedula, cargo').in('id', idsEmpresa)
      .eq('company_id', companyId).eq('role', 'worker').is('retired_at', null)
    for (const t of trabajadores ?? []) enEmpresa.set(t.id, { name: t.name, cedula: t.cedula, cargo: t.cargo })
    if (enEmpresa.size !== idsEmpresa.length) {
      return NextResponse.json({ error: 'Hay trabajadores que ya no están activos en la empresa. Quítelos de la lista' }, { status: 400 })
    }
  }

  const personas: { user_id?: string; nombre: string; cedula: string | null; cargo: string | null }[] = []
  for (const p of entradas) {
    if (typeof p?.user_id === 'string') {
      const t = enEmpresa.get(p.user_id)!
      personas.push({ user_id: p.user_id, nombre: t.name ?? '', cedula: t.cedula ?? null, cargo: t.cargo ?? null })
      continue
    }
    const nombre = texto(p?.nombre, 120)
    if (!nombre) return NextResponse.json({ error: 'Escriba el nombre de cada persona externa' }, { status: 400 })
    const cedula = typeof p?.cedula === 'string' ? p.cedula.replace(/[^\d.]/g, '').slice(0, 20) || null : null
    personas.push({ nombre, cedula, cargo: texto(p?.cargo, MAX_TEXTO) })
  }

  const cargo = texto(b.cargo, MAX_TEXTO)
  const notas = texto(b.notas, 500)

  // El número es consecutivo por empresa. Si dos órdenes chocan, se reintenta.
  for (let intento = 0; intento < 3; intento++) {
    const { data: ultima } = await supabase.from('salud_ordenes').select('numero')
      .eq('company_id', companyId).order('numero', { ascending: false }).limit(1).maybeSingle()
    const { data, error } = await supabase.from('salud_ordenes').insert({
      company_id: companyId,
      numero: (ultima?.numero ?? 0) + 1,
      prestador: ips.nombre,
      tipo: b.tipo,
      cargo,
      examenes,
      personas,
      notas,
      creado_por: user.id,
      creado_por_nombre: user.name ?? null,
    }).select(SELECT_ORDEN).single()
    if (!error) return NextResponse.json({ orden: data })
    if (error.code !== '23505') return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ error: 'No se pudo asignar el número de la orden. Intente de nuevo' }, { status: 409 })
}

/** Borra una orden de prueba o equivocada. Solo quien gestiona salud ocupacional; la orden no se recupera. */
export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('sst.salud.gestionar')
  if (!autorizacion.authorized || !autorizacion.companyId) {
    return NextResponse.json({ error: 'No tiene permiso para eliminar órdenes' }, { status: 403 })
  }
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la orden' }, { status: 400 })

  const { data, error } = await supabase
    .from('salud_ordenes')
    .delete()
    .eq('id', id)
    .eq('company_id', autorizacion.companyId)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'La orden no existe' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
