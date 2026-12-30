import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { consecutivoSiguiente } from '@/lib/inspecciones'
import {
  CATEGORIAS, TIPOS_ACTIVIDAD, INTERVENCIONES, nivelDe, totalDe, revisarObservacion, type Puntaje,
} from '@/lib/obc'
import { esFirmaValida } from '@/lib/salud'

/**
 * La observación de comportamiento (AVC-FR32).
 *
 * GET: las observaciones de la empresa y las personas a quienes se les puede
 * observar (trabajadores), con si tienen firma registrada en su perfil.
 * POST: registra una hoja nueva. El consecutivo lo pone la plataforma. Una hoja
 * registrada no se edita: es un registro de lo que se vio ese día.
 */

const CODIGO = 'FR32'

export async function GET() {
  const { authorized, companyId } = await requierePermiso('inspecciones.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const [{ data: observaciones, error }, { data: personas }] = await Promise.all([
    supabase.from('obc_observaciones')
      .select('id, consecutivo, fecha, hora, observado_nombre, observado_cargo, observador_nombre, total, nivel, firma_observador, firma_observado, descripcion_actividad')
      .eq('company_id', companyId)
      .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(500),
    supabase.from('users').select('id, name, cargo, area')
      .eq('company_id', companyId).eq('role', 'worker').eq('active', true).order('name'),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const ids = (personas ?? []).map((p: any) => p.id)
  const { data: firmas } = ids.length
    ? await supabase.from('signatures').select('user_id').in('user_id', ids)
    : { data: [] as any[] }
  const conFirma = new Set((firmas ?? []).map((f: any) => f.user_id))

  return NextResponse.json({
    observaciones: (observaciones ?? []).map((o: any) => ({
      ...o,
      firma_observador: !!o.firma_observador,
      firma_observado: !!o.firma_observado,
    })),
    trabajadores: (personas ?? []).map((p: any) => ({
      id: p.id, nombre: p.name ?? '', cargo: p.cargo ?? '', area: p.area ?? '', tiene_firma: conFirma.has(p.id),
    })),
    tipos: TIPOS_ACTIVIDAD,
    intervenciones: INTERVENCIONES,
    categorias: CATEGORIAS.map(c => c.nombre),
  })
}

export async function POST(req: NextRequest) {
  const { authorized, companyId, user } = await requierePermiso('inspecciones.crear')
  if (!authorized || !companyId || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 })

  const problema = revisarObservacion(b)
  if (problema) return NextResponse.json({ error: problema }, { status: 400 })

  const puntajes = b.puntajes as Puntaje[]
  if (!puntajes.every(p => p === 0 || p === 1 || p === 2)) {
    return NextResponse.json({ error: 'Cada categoría se califica con 0, 1 o 2' }, { status: 400 })
  }
  const total = totalDe(puntajes)!
  const nivel = nivelDe(total).id

  const tipos = TIPOS_ACTIVIDAD.map(t => t.id as string)
  const tipo = tipos.includes(b.tipo_actividad) ? b.tipo_actividad : null
  const ids = INTERVENCIONES.map(i => i.id as string)
  const intervenciones = Array.isArray(b.intervenciones) ? b.intervenciones.filter((i: string) => ids.includes(i)) : []

  // Trabajador observado: se toma su nombre y cargo del registro de la empresa,
  // no de lo que venga en la pantalla.
  let observado: any = null
  if (b.observado_user_id) {
    const { data } = await supabase.from('users').select('id, name, cargo')
      .eq('id', b.observado_user_id).eq('company_id', companyId).eq('role', 'worker').maybeSingle()
    observado = data
    if (!observado) return NextResponse.json({ error: 'Ese trabajador no existe en la empresa' }, { status: 400 })
  }

  // Firma del observado: la registrada en su perfil, o la que se dibujó en el momento.
  let firmaObservado: string | null = null
  let origenObservado: 'registrada' | 'dibujada' | null = null
  if (b.firma_observado_registrada === true) {
    if (!observado) return NextResponse.json({ error: 'Escoja al trabajador para usar su firma registrada' }, { status: 400 })
    const { data: reg } = await supabase.from('signatures').select('signature_data')
      .eq('user_id', observado.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!esFirmaValida(reg?.signature_data)) {
      return NextResponse.json({ error: 'Esa persona no tiene firma registrada. Dibuje su firma' }, { status: 400 })
    }
    firmaObservado = reg!.signature_data
    origenObservado = 'registrada'
  } else if (b.firma_observado) {
    if (!esFirmaValida(b.firma_observado)) return NextResponse.json({ error: 'La firma del observado no es válida' }, { status: 400 })
    firmaObservado = b.firma_observado
    origenObservado = 'dibujada'
  }

  // Firma del observador: la suya registrada, o la dibujada ahora.
  let firmaObservador: string | null = null
  if (b.firma_observador_registrada === true) {
    const { data: reg } = await supabase.from('signatures').select('signature_data')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!esFirmaValida(reg?.signature_data)) {
      return NextResponse.json({ error: 'Usted no tiene firma registrada. Dibuje su firma' }, { status: 400 })
    }
    firmaObservador = reg!.signature_data
  } else if (b.firma_observador) {
    if (!esFirmaValida(b.firma_observador)) return NextResponse.json({ error: 'La firma del observador no es válida' }, { status: 400 })
    firmaObservador = b.firma_observador
  }

  const { data: usados } = await supabase.from('obc_observaciones')
    .select('consecutivo').eq('company_id', companyId).limit(5000)
  const consecutivo = consecutivoSiguiente(CODIGO, (usados ?? []).map((u: any) => u.consecutivo))

  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const observaciones = Array.from({ length: CATEGORIAS.length }, (_, i) =>
    typeof b.observaciones?.[i] === 'string' ? b.observaciones[i].trim() : '')

  const { data, error } = await supabase.from('obc_observaciones').insert({
    company_id: companyId,
    consecutivo,
    fecha: b.fecha,
    hora: texto(b.hora),
    tipo_actividad: tipo,
    otra_actividad: tipo === 'otra' ? texto(b.otra_actividad) : null,
    descripcion_actividad: String(b.descripcion_actividad).trim(),
    observado_user_id: observado?.id ?? null,
    observado_nombre: observado?.name ?? String(b.observado_nombre).trim(),
    observado_cargo: observado?.cargo ?? texto(b.observado_cargo),
    area_proceso: texto(b.area_proceso),
    lugar_exacto: texto(b.lugar_exacto),
    observador_user_id: user.id,
    observador_nombre: String(b.observador_nombre).trim(),
    observador_cargo: texto(b.observador_cargo),
    puntajes,
    observaciones,
    total,
    nivel,
    intervenciones,
    mensaje_clave: texto(b.mensaje_clave),
    respuesta_compromiso: texto(b.respuesta_compromiso),
    firma_observador: firmaObservador,
    firma_observado: firmaObservado,
    firma_observado_origen: origenObservado,
    created_by: user.id,
  }).select('id, consecutivo').single()

  if (error || !data) return NextResponse.json({ error: error?.message ?? 'No se pudo guardar' }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
