import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import {
  CAMPOS_EVALUACION, catalogo, evaluacionDeEmpresa, fechaValida, nombreDe, respuestasDe, texto,
} from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

const TIPOS = ['anual', 'seguimiento'] as const

// Historial de autoevaluaciones de la empresa activa, con su avance.
export async function GET() {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.ver')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (!companyId) return NextResponse.json([])

  const { data, error } = await supabase
    .from('autoevaluaciones')
    .select(CAMPOS_EVALUACION)
    .eq('company_id', companyId)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const ids = (data ?? []).map((e: any) => e.id)
  const avance = new Map<string, number>()
  if (ids.length) {
    const { data: filas } = await supabase
      .from('autoevaluacion_respuestas')
      .select('evaluacion_id, resultado')
      .in('evaluacion_id', ids)
    for (const f of filas ?? []) {
      if (f.resultado) avance.set(f.evaluacion_id, (avance.get(f.evaluacion_id) ?? 0) + 1)
    }
  }
  const total = (await catalogo()).length
  return NextResponse.json((data ?? []).map((e: any) => ({
    ...e,
    contestados: avance.get(e.id) ?? 0,
    total_criterios: total,
  })))
}

// Inicia una evaluación nueva. Un seguimiento puede partir de una evaluación cerrada:
// copia sus resultados como punto de partida, sin tocar la original.
export async function POST(req: Request) {
  const { authorized, user, companyId } = await requierePermiso('autoevaluacion.crear')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (!companyId) return NextResponse.json({ error: 'Seleccione una empresa' }, { status: 400 })

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 })

  const tipo = String(b.tipo ?? '')
  if (!(TIPOS as readonly string[]).includes(tipo)) return NextResponse.json({ error: 'Tipo no válido' }, { status: 400 })
  const titulo = texto(b.titulo, 160)
  if (!titulo) return NextResponse.json({ error: 'Ponle un título a la autoevaluación' }, { status: 400 })
  const periodo = texto(b.periodo, 40)
  if (!periodo) return NextResponse.json({ error: 'Indique el periodo (por ejemplo 2026 o 2026-S2)' }, { status: 400 })
  if (!fechaValida(b.fecha)) return NextResponse.json({ error: 'La fecha no es válida' }, { status: 400 })

  const clase = b.clase_riesgo === null || b.clase_riesgo === undefined || b.clase_riesgo === '' ? null : Number(b.clase_riesgo)
  if (clase !== null && !(Number.isInteger(clase) && clase >= 1 && clase <= 5)) {
    return NextResponse.json({ error: 'La clase de riesgo va de 1 a 5' }, { status: 400 })
  }
  const numero = (v: unknown) => (v === null || v === undefined || v === '' ? null : Math.max(0, Math.floor(Number(v))) || 0)

  let base: any = null
  const baseId = b.base_id ? String(b.base_id) : null
  if (baseId) {
    if (tipo !== 'seguimiento') return NextResponse.json({ error: 'Solo un seguimiento puede partir de otra evaluación' }, { status: 400 })
    base = await evaluacionDeEmpresa(baseId, companyId)
    if (!base) return NextResponse.json({ error: 'La evaluación de partida no existe' }, { status: 404 })
    if (base.estado !== 'cerrada') return NextResponse.json({ error: 'El seguimiento solo puede partir de una evaluación cerrada' }, { status: 409 })
  }

  const { data: nueva, error } = await supabase.from('autoevaluaciones').insert({
    company_id: companyId,
    tipo,
    titulo,
    periodo,
    fecha: b.fecha,
    base_id: base ? base.id : null,
    realizado_por: texto(b.realizado_por, 120),
    cargo: texto(b.cargo, 120),
    asesorado_por: texto(b.asesorado_por, 120),
    cargo_asesor: texto(b.cargo_asesor, 120),
    ciudad: texto(b.ciudad, 80),
    departamento: texto(b.departamento, 80),
    sector: texto(b.sector, 120),
    clase_riesgo: clase,
    trabajadores_directos: numero(b.trabajadores_directos),
    trabajadores_indirectos: numero(b.trabajadores_indirectos),
    creada_por: nombreDe(user),
  }).select('id').single()
  if (error || !nueva) return NextResponse.json({ error: error?.message ?? 'No se pudo crear' }, { status: 500 })

  // Una fila por criterio desde el principio: lo que falte queda visiblemente pendiente.
  const criterios = await catalogo()
  const deBase = new Map<string, any>()
  if (base) {
    for (const r of await respuestasDe(base.id)) deBase.set(r.codigo, r)
  }
  const filas = criterios.map(c => {
    const previa = deBase.get(c.codigo)
    // De la evaluación de partida se copian el resultado y lo escrito; los archivos
    // subidos se quedan con la evaluación original, y solo se relacionan los documentos.
    const evidencias = previa
      ? (previa.evidencias ?? []).filter((e: any) => e?.tipo === 'documento')
      : []
    return {
      evaluacion_id: nueva.id,
      codigo: c.codigo,
      resultado: previa?.resultado ?? null,
      justificacion: previa?.justificacion ?? null,
      observaciones: previa?.observaciones ?? null,
      evidencias,
      plan_accion: previa?.plan_accion ?? null,
      plan_responsable: previa?.plan_responsable ?? null,
      plan_fecha: previa?.plan_fecha ?? null,
      plan_observaciones: previa?.plan_observaciones ?? null,
    }
  })
  const { error: errFilas } = await supabase.from('autoevaluacion_respuestas').insert(filas)
  if (errFilas) {
    await supabase.from('autoevaluaciones').delete().eq('id', nueva.id)
    return NextResponse.json({ error: errFilas.message }, { status: 500 })
  }

  return NextResponse.json({ id: nueva.id }, { status: 201 })
}
