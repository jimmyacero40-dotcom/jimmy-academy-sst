import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import {
  BALDE_AUTOEVALUACION, cargarDetalle, evaluacionDeEmpresa, fechaValida, respuestasDe, texto,
  type EvidenciaArchivo,
} from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

// La evaluación con sus criterios, las respuestas y el resultado calculado.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.ver')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const detalle = await cargarDetalle(params.id, companyId)
  if (!detalle) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  let base: any = null
  if (detalle.evaluacion.base_id) {
    const b = await evaluacionDeEmpresa(detalle.evaluacion.base_id, companyId)
    if (b) base = { id: b.id, titulo: b.titulo, periodo: b.periodo, puntaje: b.puntaje, nivel: b.nivel }
  }
  return NextResponse.json({
    evaluacion: detalle.evaluacion,
    criterios: detalle.criterios,
    respuestas: detalle.criterios.map(c => detalle.respuestas.get(c.codigo) ?? { codigo: c.codigo, resultado: null, evidencias: [] }),
    resultados: detalle.resultados,
    base,
  })
}

// Datos generales. Solo mientras esté en borrador: una evaluación cerrada no cambia.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.editar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const actual = await evaluacionDeEmpresa(params.id, companyId)
  if (!actual) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (actual.estado === 'cerrada') return NextResponse.json({ error: 'Esta autoevaluación ya está cerrada y no se modifica' }, { status: 409 })

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 })

  const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if ('titulo' in b) {
    const t = texto(b.titulo, 160)
    if (!t) return NextResponse.json({ error: 'El título no puede quedar vacío' }, { status: 400 })
    cambios.titulo = t
  }
  if ('fecha' in b) {
    if (!fechaValida(b.fecha)) return NextResponse.json({ error: 'La fecha no es válida' }, { status: 400 })
    cambios.fecha = b.fecha
  }
  for (const campo of ['periodo', 'realizado_por', 'cargo', 'asesorado_por', 'cargo_asesor', 'ciudad', 'departamento', 'sector']) {
    if (campo in b) cambios[campo] = texto(b[campo], campo === 'periodo' ? 40 : 120)
  }
  if ('clase_riesgo' in b) {
    const c = b.clase_riesgo === null || b.clase_riesgo === '' ? null : Number(b.clase_riesgo)
    if (c !== null && !(Number.isInteger(c) && c >= 1 && c <= 5)) return NextResponse.json({ error: 'La clase de riesgo va de 1 a 5' }, { status: 400 })
    cambios.clase_riesgo = c
  }
  for (const campo of ['trabajadores_directos', 'trabajadores_indirectos']) {
    if (campo in b) cambios[campo] = b[campo] === null || b[campo] === '' ? null : Math.max(0, Math.floor(Number(b[campo])) || 0)
  }

  const { data, error } = await supabase.from('autoevaluaciones').update(cambios).eq('id', params.id).select('id').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'No se pudo guardar' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// Solo se borra un borrador. Sus archivos de evidencia también se quitan del balde.
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.eliminar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const actual = await evaluacionDeEmpresa(params.id, companyId)
  if (!actual) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (actual.estado === 'cerrada') return NextResponse.json({ error: 'Una autoevaluación cerrada no se elimina: queda en el historial' }, { status: 409 })

  // Otra evaluación de partida pudo apuntar a esta; el vínculo se pierde sin borrar nada más.
  const rutas: string[] = []
  for (const r of await respuestasDe(params.id)) {
    for (const e of (r.evidencias ?? []) as EvidenciaArchivo[]) if (e?.tipo === 'archivo' && e.path) rutas.push(e.path)
  }
  const { error } = await supabase.from('autoevaluaciones').delete().eq('id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (rutas.length) await supabase.storage.from(BALDE_AUTOEVALUACION).remove(rutas)
  return NextResponse.json({ ok: true })
}
