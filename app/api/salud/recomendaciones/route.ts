import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { TIPOS_RECOMENDACION } from '@/lib/salud'

/**
 * Las recomendaciones médicas ocupacionales. SST las carga, las publica al
 * trabajador y hace el seguimiento hasta que se cumplen.
 *
 * Regla de fondo: lo que el trabajador firmó no se cambia. Después de la firma
 * se puede agregar seguimiento y marcar si se cumplió, pero el texto y el tipo
 * quedan como él los firmó. Si hay un error, se anula y se escribe otra.
 */

const TEXTO_MAX = 2000
const CAMPOS_TEXTO = ['tipo', 'texto', 'fecha_limite', 'examen_id']
const FECHA = /^\d{4}-\d{2}-\d{2}$/

async function trabajadorDeLaEmpresa(userId: string, companyId: string) {
  const { data } = await supabase.from('users').select('id')
    .eq('id', userId).eq('company_id', companyId).eq('role', 'worker').maybeSingle()
  return Boolean(data)
}

/** El examen del que sale la recomendación, si lo hay, tiene que ser de esa misma persona. */
async function examenDeLaPersona(examenId: string, userId: string, companyId: string) {
  const { data } = await supabase.from('salud_examenes').select('id')
    .eq('id', examenId).eq('user_id', userId).eq('company_id', companyId).maybeSingle()
  return Boolean(data)
}

export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.recomendacion.crear')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  if (typeof b.user_id !== 'string') return NextResponse.json({ error: 'Falta el trabajador' }, { status: 400 })
  if (!TIPOS_RECOMENDACION.some(t => t.id === b.tipo)) return NextResponse.json({ error: 'Tipo de recomendación no válido' }, { status: 400 })
  const texto = typeof b.texto === 'string' ? b.texto.trim() : ''
  if (!texto) return NextResponse.json({ error: 'Escriba la recomendación' }, { status: 400 })
  if (texto.length > TEXTO_MAX) return NextResponse.json({ error: 'La recomendación es muy larga' }, { status: 400 })
  if (b.fecha_limite && !(typeof b.fecha_limite === 'string' && FECHA.test(b.fecha_limite))) {
    return NextResponse.json({ error: 'La fecha límite no es válida' }, { status: 400 })
  }
  if (!(await trabajadorDeLaEmpresa(b.user_id, companyId))) {
    return NextResponse.json({ error: 'Ese trabajador no existe en la empresa' }, { status: 404 })
  }
  if (b.examen_id && !(await examenDeLaPersona(b.examen_id, b.user_id, companyId))) {
    return NextResponse.json({ error: 'Ese examen no es de este trabajador' }, { status: 400 })
  }

  const publicar = b.publicar === true
  const { data, error } = await supabase.from('salud_recomendaciones').insert({
    company_id: companyId,
    user_id: b.user_id,
    examen_id: b.examen_id || null,
    tipo: b.tipo,
    texto,
    fecha_limite: b.fecha_limite || null,
    estado: publicar ? 'por_firmar' : 'borrador',
    publicada_at: publicar ? new Date().toISOString() : null,
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(req: NextRequest) {
  // Tres acciones distintas comparten esta ruta: editar el texto, publicar para
  // firma y registrar seguimiento. Cada una tiene su permiso; aquí se pide que
  // tenga al menos una, y abajo se verifica la que corresponde a lo enviado.
  const { authorized, companyId, user } = await requierePermiso(
    'sst.salud.recomendacion.editar', 'sst.salud.recomendacion.publicar', 'sst.salud.recomendacion.seguimiento')
  if (!authorized || !companyId || !user) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la recomendación' }, { status: 400 })

  const { data: actual } = await supabase.from('salud_recomendaciones').select('*')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Esa recomendación no existe' }, { status: 404 })

  const b = await req.json().catch(() => ({}))
  const firmada = Boolean(actual.firmada_at)
  const cambios: Record<string, any> = {}
  const quiere = b.accion === 'publicar' ? 'sst.salud.recomendacion.publicar'
    : ('seguimiento' in b || b.estado === 'cumplida' || b.estado === 'no_aplica') && !CAMPOS_TEXTO.some(c => c in b)
      ? 'sst.salud.recomendacion.seguimiento'
      : 'sst.salud.recomendacion.editar'
  if (!tienePermiso(user.role, (user as any).permissions, quiere)) {
    return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  }

  // Publicar: pasa de borrador a por firmar. Es la única forma de que el trabajador la vea.
  if (b.accion === 'publicar') {
    if (actual.estado !== 'borrador') return NextResponse.json({ error: 'Esa recomendación ya está publicada' }, { status: 409 })
    cambios.estado = 'por_firmar'
    cambios.publicada_at = new Date().toISOString()
  }

  // Lo que el trabajador firmó no cambia en su texto ni en su tipo.
  if (firmada && CAMPOS_TEXTO.some(c => c in b)) {
    return NextResponse.json({ error: 'El trabajador ya la firmó: el texto no se cambia. Puede agregar el seguimiento, o anularla y escribir otra' }, { status: 409 })
  }
  if (!firmada && 'texto' in b) {
    const texto = typeof b.texto === 'string' ? b.texto.trim() : ''
    if (!texto) return NextResponse.json({ error: 'Escriba la recomendación' }, { status: 400 })
    if (texto.length > TEXTO_MAX) return NextResponse.json({ error: 'La recomendación es muy larga' }, { status: 400 })
    cambios.texto = texto
  }
  if (!firmada && 'tipo' in b) {
    if (!TIPOS_RECOMENDACION.some(t => t.id === b.tipo)) return NextResponse.json({ error: 'Tipo de recomendación no válido' }, { status: 400 })
    cambios.tipo = b.tipo
  }
  if (!firmada && 'fecha_limite' in b) {
    if (b.fecha_limite && !(typeof b.fecha_limite === 'string' && FECHA.test(b.fecha_limite))) {
      return NextResponse.json({ error: 'La fecha límite no es válida' }, { status: 400 })
    }
    cambios.fecha_limite = b.fecha_limite || null
  }
  if (!firmada && 'examen_id' in b) {
    if (b.examen_id && !(await examenDeLaPersona(b.examen_id, actual.user_id, companyId))) {
      return NextResponse.json({ error: 'Ese examen no es de este trabajador' }, { status: 400 })
    }
    cambios.examen_id = b.examen_id || null
  }

  // El seguimiento se puede escribir siempre: es lo que SST va anotando después.
  if ('seguimiento' in b) {
    const s = typeof b.seguimiento === 'string' ? b.seguimiento.trim() : ''
    cambios.seguimiento = s ? s.slice(0, 2000) : null
  }

  // Marcar como cumplida o como no aplica: solo si ya se publicó.
  if (b.estado === 'cumplida' || b.estado === 'no_aplica') {
    if (actual.estado === 'borrador' && !cambios.estado) {
      return NextResponse.json({ error: 'Publíquela antes de marcarla' }, { status: 409 })
    }
    cambios.estado = b.estado
    cambios.cumplida_at = b.estado === 'cumplida' ? new Date().toISOString() : null
  }

  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })

  const { data, error } = await supabase.from('salud_recomendaciones')
    .update({ ...cambios, updated_at: new Date().toISOString() })
    .eq('id', id).eq('company_id', companyId).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.recomendacion.eliminar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la recomendación' }, { status: 400 })

  // Una recomendación firmada es evidencia de que el trabajador se notificó:
  // no se borra. Se marca como no aplica, con el motivo en el seguimiento.
  const { data: actual } = await supabase.from('salud_recomendaciones').select('firmada_at')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Esa recomendación no existe' }, { status: 404 })
  if (actual.firmada_at) {
    return NextResponse.json({ error: 'El trabajador ya la firmó: no se borra. Márquela como no aplica y explique en el seguimiento' }, { status: 409 })
  }

  const { error } = await supabase.from('salud_recomendaciones').delete()
    .eq('id', id).eq('company_id', companyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
