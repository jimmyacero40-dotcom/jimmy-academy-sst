import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { estadoReporteDesdeHallazgo } from '@/lib/seguimiento-reporte'

export const dynamic = 'force-dynamic'

/**
 * Lo que le toca hacer a quien ejecuta: mantenimiento, el jefe de campo,
 * gerencia.
 *
 * Se lee de la Matriz de Mejoras, que es donde se gestiona todo —venga de un
 * reporte, de una inspección o de una auditoría—. Antes se leía de los
 * reportes, y entonces un hallazgo de inspección asignado a Mantenimiento no
 * le aparecía por ninguna parte: le llegaba por WhatsApp o no llegaba.
 *
 * Se reconoce lo suyo de dos maneras: porque el hallazgo apunta a su cuenta, o
 * porque el responsable escrito coincide con el nombre de la cuenta —«MANTENIMIENTO»—,
 * que es como está escrita la matriz de siempre.
 */

async function quien() {
  const user = await getCurrentUser()
  if (!user) return null
  const puede = user.role === 'responsable'
    || tienePermiso(user.role, (user as any).permissions, 'sst.reportes.responder')
  return puede ? user : null
}

const CAMPOS = `id, numero, fecha, zona, descripcion, origen, tipo_accion, propuesta,
  prioridad, responsable, responsable_id, fecha_solicitud, fecha_compromiso,
  fecha_ejecucion, evidencia_cierre, estado, observaciones, movido_at`

export async function GET() {
  const user = await quien()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const nombre = (user.name ?? '').trim().toUpperCase()
  let q = supabase.from('matriz_registros').select(CAMPOS)
  // Lo suyo por cuenta, o por nombre cuando la matriz solo dice el área.
  q = nombre
    ? q.or(`responsable_id.eq.${user.id},responsable.ilike.${nombre}`)
    : q.eq('responsable_id', user.id)

  const { data, error } = await q.order('fecha_compromiso', { ascending: true, nullsFirst: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // De qué reportes salió cada hallazgo, para poder leer lo que escribió el
  // trabajador y no solo el resumen.
  const numeros = (data ?? []).map((r: any) => r.numero)
  const { data: enlaces } = numeros.length
    ? await supabase.from('registro_reportes').select('numero, reporte_id').in('numero', numeros)
    : { data: [] as any[] }
  const ids = (enlaces ?? []).map((e: any) => e.reporte_id)
  const { data: reportes } = ids.length
    ? await supabase.from('hse_reports').select('id, codigo, descripcion').in('id', ids)
    : { data: [] as any[] }
  const codigoDe = new Map((reportes ?? []).map((r: any) => [r.id, r.codigo]))
  const deNumero = new Map<string, string[]>()
  for (const e of enlaces ?? []) {
    if (!deNumero.has(e.numero)) deNumero.set(e.numero, [])
    deNumero.get(e.numero)!.push(codigoDe.get(e.reporte_id) ?? '')
  }

  return NextResponse.json({
    acciones: (data ?? []).map((r: any) => ({
      ...r,
      reportes: (deNumero.get(r.numero) ?? []).filter(Boolean),
    })),
    quien: { id: user.id, nombre: user.name },
  })
}

/**
 * Dejar constancia de lo que se hizo.
 *
 * Quien ejecuta no cierra: escribe qué hizo y el hallazgo pasa a «en proceso».
 * Verificar y cerrar es de SST, y así quedan dos nombres y dos fechas, que es
 * lo que pide una auditoría.
 */
export async function POST(req: NextRequest) {
  const user = await quien()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  const numero = String(b.numero ?? b.id ?? '').toUpperCase()
  const texto = String(b.ejecucion_descripcion ?? b.gestion ?? '').trim()
  if (!numero) return NextResponse.json({ error: 'Falta la acción' }, { status: 400 })
  if (!texto) return NextResponse.json({ error: 'Escriba qué se hizo' }, { status: 400 })

  const nombre = (user.name ?? '').trim().toUpperCase()
  let q = supabase.from('matriz_registros').select('numero, estado, observaciones, responsable, responsable_id')
    .eq('numero', numero)
  const { data: actual } = await q.maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Esa acción no existe' }, { status: 404 })

  const esSuyo = actual.responsable_id === user.id
    || (actual.responsable ?? '').trim().toUpperCase() === nombre
  if (!esSuyo) return NextResponse.json({ error: 'Esa acción no es suya' }, { status: 403 })
  if (actual.estado === 'CERRADA') {
    return NextResponse.json({
      error: 'Ese hallazgo ya lo cerró SST. Si falta algo, avísele al profesional de SST.',
    }, { status: 409 })
  }

  const ahora = new Date()
  const linea = `${ahora.toLocaleDateString('es-CO')} · ${user.name ?? 'Responsable'}: ${texto}`
  const { error } = await supabase.from('matriz_registros').update({
    // Lo que hizo queda en observaciones, con fecha y nombre; la evidencia de
    // cierre y la fecha de ejecución las pone quien verifica.
    observaciones: [actual.observaciones, linea].filter(Boolean).join('\n'),
    estado: 'EN PROCESO',
    movido_at: ahora.toISOString(),
    updated_at: ahora.toISOString(),
    editado_por_nombre: user.name ?? null,
    editado_at: ahora.toISOString(),
  }).eq('numero', numero)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // El trabajador que reportó se entera de que su solicitud avanzó.
  const { data: enlaces } = await supabase.from('registro_reportes')
    .select('reporte_id').eq('numero', numero)
  for (const e of enlaces ?? []) {
    await supabase.from('hse_reports').update({
      estado: estadoReporteDesdeHallazgo('EN PROCESO', true),
      matriz_numero: numero,
      updated_at: ahora.toISOString(),
    }).eq('id', e.reporte_id)
  }

  return NextResponse.json({ ok: true })
}
