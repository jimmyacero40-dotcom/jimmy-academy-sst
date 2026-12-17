import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { TIPOS_EXAMEN, CONCEPTOS } from '@/lib/salud'
import { publicarRecomendacionDelExamen } from '@/lib/salud-recomendacion-sync'

/**
 * Los exámenes médicos de un trabajador: el registro que alimenta la matriz.
 * Quien administra salud ocupacional puede corregir cualquier campo; el
 * concepto y las fechas son lo que la empresa necesita para vigilar vencimientos.
 */

const ESTADOS = ['programado', 'realizado', 'cancelado']
const CAMPOS = ['tipo', 'nombre', 'estado', 'fecha_realizado', 'vence', 'prestador', 'concepto', 'observacion', 'cargo', 'recomendaciones', 'accion', 'seguimiento', 'requiere_firma']
const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** Lo que llegó en el cuerpo, con vacío convertido en nulo. Solo los campos permitidos. */
function limpia(b: Record<string, any>) {
  const out: Record<string, any> = {}
  for (const c of CAMPOS) if (c in b) out[c] = b[c] === '' || b[c] === undefined ? null : b[c]
  return out
}

/** Error de validación, o null si todo está bien. Solo mira lo que viene en `o`. */
function validar(o: Record<string, any>): string | null {
  if ('tipo' in o && !TIPOS_EXAMEN.some(t => t.id === o.tipo)) return 'Tipo de examen no válido'
  if ('estado' in o && !ESTADOS.includes(o.estado)) return 'Estado no válido'
  if ('concepto' in o && o.concepto !== null && !CONCEPTOS.some(c => c.id === o.concepto)) return 'Concepto no válido'
  for (const f of ['fecha_realizado', 'vence']) {
    if (f in o && o[f] !== null && !(typeof o[f] === 'string' && FECHA.test(o[f]))) return `La fecha de ${f === 'vence' ? 'vencimiento' : 'realización'} no es válida`
  }
  if ('nombre' in o && o.nombre !== null && String(o.nombre).trim().length > 120) return 'El nombre del examen es muy largo'
  if ('observacion' in o && o.observacion !== null && String(o.observacion).length > 1000) return 'La observación es muy larga'
  if ('cargo' in o && o.cargo !== null && String(o.cargo).length > 120) return 'El cargo es muy largo'
  for (const c of ['recomendaciones', 'accion', 'seguimiento']) {
    if (c in o && o[c] !== null && String(o[c]).length > 8000) return 'El texto de ' + c + ' es muy largo'
  }
  return null
}

/** La IPS del examen sale de la lista activa. Si el examen ya tenía esa IPS, se respeta aunque hoy esté desactivada. */
async function prestadorValido(companyId: string, valor: unknown, anterior?: unknown): Promise<string | null> {
  if (valor === null || valor === undefined || valor === anterior) return null
  const { data } = await supabase.from('salud_prestadores').select('id')
    .eq('company_id', companyId).eq('nombre', String(valor)).eq('activo', true).maybeSingle()
  return data ? null : 'Escoja una IPS de la lista. Si no está, regístrela primero en la pestaña IPS.'
}

/** Un examen realizado necesita su fecha: sin ella no se puede calcular cuándo vence. */
function faltaFecha(o: Record<string, any>, actual?: Record<string, any>): boolean {
  const estado = o.estado ?? actual?.estado
  const fecha = 'fecha_realizado' in o ? o.fecha_realizado : actual?.fecha_realizado
  return estado === 'realizado' && !fecha
}

export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.examen.crear')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  if (typeof b.user_id !== 'string') return NextResponse.json({ error: 'Falta el trabajador' }, { status: 400 })
  if (!b.tipo) return NextResponse.json({ error: 'Falta el tipo de examen' }, { status: 400 })

  const campos: Record<string, any> = { ...limpia(b), estado: b.estado ?? 'programado' }
  if ('requiere_firma' in campos) campos.requiere_firma = campos.requiere_firma !== false
  const error = validar(campos)
  if (error) return NextResponse.json({ error }, { status: 400 })
  const errorIps = await prestadorValido(companyId, campos.prestador)
  if (errorIps) return NextResponse.json({ error: errorIps }, { status: 400 })
  if (faltaFecha(campos)) return NextResponse.json({ error: 'Un examen realizado necesita la fecha en que se hizo' }, { status: 400 })

  // El trabajador tiene que ser de esta empresa: no se le puede colgar un examen a otra.
  // Solo trabajadores: las cuentas de oficio (portería, consulta, comité…) no tienen exámenes.
  const { data: persona } = await supabase.from('users').select('id')
    .eq('id', b.user_id).eq('company_id', companyId).eq('role', 'worker').maybeSingle()
  if (!persona) return NextResponse.json({ error: 'Ese trabajador no existe en la empresa' }, { status: 404 })

  const nombre = (campos.nombre ?? '').toString().trim()
    || `Examen ${TIPOS_EXAMEN.find(t => t.id === campos.tipo)?.label ?? ''}`.trim()

  const { data, error: err } = await supabase.from('salud_examenes')
    .insert({ ...campos, nombre, company_id: companyId, user_id: b.user_id })
    .select().single()
  if (err) return NextResponse.json({ error: err.message }, { status: 500 })
  if (campos.recomendaciones) {
    try {
      await publicarRecomendacionDelExamen({ companyId, userId: b.user_id, examenId: data.id, texto: campos.recomendaciones })
    } catch (e: any) {
      return NextResponse.json({ error: 'El examen se guardó, pero la recomendación no se publicó: ' + e.message }, { status: 500 })
    }
  }
  return NextResponse.json(data)
}

export async function PATCH(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.examen.editar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el examen' }, { status: 400 })

  const { data: actual } = await supabase.from('salud_examenes').select('*')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Ese examen no existe' }, { status: 404 })

  const b = await req.json().catch(() => ({}))
  const cambios = limpia(b)
  const error = validar(cambios)
  if (error) return NextResponse.json({ error }, { status: 400 })
  if ('prestador' in cambios) {
    const errorIps = await prestadorValido(companyId, cambios.prestador, actual.prestador)
    if (errorIps) return NextResponse.json({ error: errorIps }, { status: 400 })
  }
  if (faltaFecha(cambios, actual)) return NextResponse.json({ error: 'Un examen realizado necesita la fecha en que se hizo' }, { status: 400 })
  // Un nombre vacío no borra el que ya tiene: se queda como estaba.
  if ('nombre' in cambios && !cambios.nombre) delete cambios.nombre
  if ('requiere_firma' in cambios) cambios.requiere_firma = cambios.requiere_firma !== false
  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })

  const { data, error: err } = await supabase.from('salud_examenes')
    .update({ ...cambios, updated_at: new Date().toISOString() })
    .eq('id', id).eq('company_id', companyId).select().single()
  if (err) return NextResponse.json({ error: err.message }, { status: 500 })
  if (('recomendaciones' in cambios || 'requiere_firma' in cambios) && data.recomendaciones) {
    try {
      await publicarRecomendacionDelExamen({ companyId, userId: data.user_id, examenId: id, texto: data.recomendaciones })
    } catch (e: any) {
      return NextResponse.json({ error: 'El examen se guardó, pero la recomendación no se publicó: ' + e.message }, { status: 500 })
    }
  }
  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.examen.eliminar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el examen' }, { status: 400 })

  // Las recomendaciones que salieron de este examen quedan, sin el vínculo.
  const { error } = await supabase.from('salud_examenes').delete()
    .eq('id', id).eq('company_id', companyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
