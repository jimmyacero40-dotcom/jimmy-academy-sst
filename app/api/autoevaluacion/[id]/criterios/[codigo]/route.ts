import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { errorDeRespuesta } from '@/lib/autoevaluacion'
import { evaluacionDeEmpresa, fechaValida, nombreDe, texto } from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

// Guarda la calificación de un criterio: resultado, justificación, observaciones y plan.
// Las evidencias tienen su propia ruta, así que aquí no se tocan.
export async function PUT(req: Request, { params }: { params: { id: string; codigo: string } }) {
  const { authorized, user, companyId } = await requierePermiso('autoevaluacion.editar')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const evaluacion = await evaluacionDeEmpresa(params.id, companyId)
  if (!evaluacion) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (evaluacion.estado === 'cerrada') return NextResponse.json({ error: 'Esta autoevaluación ya está cerrada y no se modifica' }, { status: 409 })

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 })

  const error = errorDeRespuesta({ resultado: b.resultado, justificacion: b.justificacion, plan_fecha: b.plan_fecha })
  if (error) return NextResponse.json({ error }, { status: 400 })

  const resultado = b.resultado === '' || b.resultado === undefined ? null : b.resultado
  const cambios = {
    resultado,
    justificacion: texto(b.justificacion, 2000),
    observaciones: texto(b.observaciones, 4000),
    plan_accion: texto(b.plan_accion, 2000),
    plan_responsable: texto(b.plan_responsable, 200),
    plan_fecha: fechaValida(b.plan_fecha) ? b.plan_fecha : null,
    plan_observaciones: texto(b.plan_observaciones, 2000),
    respondida_por: nombreDe(user),
    respondida_at: new Date().toISOString(),
  }

  const { data, error: errGuardar } = await supabase
    .from('autoevaluacion_respuestas')
    .update(cambios)
    .eq('evaluacion_id', params.id)
    .eq('codigo', params.codigo)
    .select('codigo')
  if (errGuardar) return NextResponse.json({ error: errGuardar.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Criterio no encontrado en esta evaluación' }, { status: 404 })

  await supabase.from('autoevaluaciones').update({ updated_at: new Date().toISOString() }).eq('id', params.id)
  return NextResponse.json({ ok: true, ...cambios })
}
