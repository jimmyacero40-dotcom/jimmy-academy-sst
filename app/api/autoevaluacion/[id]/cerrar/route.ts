import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { calcularResultados } from '@/lib/autoevaluacion'
import { catalogo, evaluacionDeEmpresa, nombreDe, respuestasDe } from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

// Cierra la evaluación: solo si no quedan criterios pendientes. El resultado se guarda
// como foto del momento y, desde aquí, la evaluación no vuelve a cambiar.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const { authorized, user, companyId } = await requierePermiso('autoevaluacion.cerrar')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const evaluacion = await evaluacionDeEmpresa(params.id, companyId)
  if (!evaluacion) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (evaluacion.estado === 'cerrada') return NextResponse.json({ error: 'Esta autoevaluación ya está cerrada' }, { status: 409 })

  const resultados = calcularResultados(await catalogo(), await respuestasDe(params.id))
  if (!resultados.completa) {
    return NextResponse.json({
      error: `Faltan ${resultados.pendientes} criterio(s) por calificar. No se calcula el resultado definitivo hasta completarlos.`,
      pendientes: resultados.pendientes,
    }, { status: 400 })
  }

  const ahora = new Date().toISOString()
  const { data, error } = await supabase
    .from('autoevaluaciones')
    .update({
      estado: 'cerrada',
      puntaje: resultados.total,
      nivel: resultados.nivel,
      resultados,
      cerrada_at: ahora,
      cerrada_por: nombreDe(user),
      updated_at: ahora,
    })
    .eq('id', params.id)
    .eq('estado', 'borrador')
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Esta autoevaluación ya estaba cerrada' }, { status: 409 })
  return NextResponse.json({ ok: true, puntaje: resultados.total, nivel: resultados.nivel })
}
