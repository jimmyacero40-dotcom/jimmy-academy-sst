import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { estadoReporteDesdeHallazgo } from '@/lib/seguimiento-reporte'
import { sellarRecibido } from '@/lib/recibir-reporte'

// Lo único que SST puede tocar. Nada de lo que escribió el trabajador aparece
// aquí: su reporte queda tal como lo envió.
const CAMPOS_GESTION = [
  'estado', 'responsable_id', 'fecha_asignacion', 'observaciones_sst',
  // «Para cuándo»: sin eso el Radar no puede decir si algo va tarde.
  'fecha_compromiso',
  'accion_intervencion', 'fecha_gestion', 'fecha_cierre', 'observaciones_cierre',
  'seguimiento', 'recibe_nombre', 'matriz_mejoras_num',
  // Qué le falta al reporte para poder gestionarse.
  'motivo_devolucion',
] as const

// La tarjeta del trabajador. Solo se puede enmendar con permiso aparte, y
// cada enmienda queda en la bitácora con el valor anterior.
const CAMPOS_TARJETA = [
  'fecha_reporte', 'lugar', 'tipos', 'descripcion',
  'acciones_inmediatas', 'otra_accion', 'sugerencia_mejora',
] as const

const ETIQUETAS: Record<string, string> = {
  fecha_reporte: 'Fecha del reporte', lugar: 'Lugar', tipos: 'Tipo de reporte',
  descripcion: '¿Qué sucedió?', acciones_inmediatas: 'Acción inmediata',
  otra_accion: 'Otra acción o sugerencia', sugerencia_mejora: 'Sugerencia de mejora',
  estado: 'Estado', responsable_id: 'Responsable', fecha_asignacion: 'Fecha de asignación',
  observaciones_sst: 'Observaciones de SST', accion_intervencion: 'Acción o intervención',
  fecha_compromiso: 'Fecha comprometida',
  fecha_gestion: 'Fecha de gestión', fecha_cierre: 'Fecha de cierre',
  observaciones_cierre: 'Observaciones de cierre', seguimiento: 'Seguimiento',
  recibe_nombre: 'Quien recibe la solicitud', matriz_mejoras_num: 'N.º en Matriz de Mejoras',
  motivo_devolucion: 'Qué falta para poder gestionarlo',
}

/** Un reporte con su bitácora, para la vista de detalle de SST. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('sst.reportes.ver', 'sst.reportes.gestionar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { data, error } = await supabase.from('hse_reports')
    .select('*').eq('id', params.id).eq('company_id', companyId).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Reporte no encontrado' }, { status: 404 })

  /*
   * El hallazgo al que pertenece, si ya pasó a la matriz.
   *
   * Se lee aquí, no se confía en la copia guardada en el reporte: así la
   * ficha y el PDF del formato dicen siempre el número que de verdad tiene
   * —lo abran como orden nueva o adjunto a una que ya estaba abierta—, y el
   * recuadro «N° de seguimiento en matriz de Mejoras» nunca sale vacío
   * cuando hay número que poner.
   */
  const { data: enlace } = await supabase.from('registro_reportes')
    .select('numero').eq('reporte_id', params.id).maybeSingle()
  let hallazgo: any = null
  if (enlace?.numero) {
    const { data: h } = await supabase.from('matriz_registros')
      .select('numero, estado, responsable, fecha_compromiso')
      .eq('numero', enlace.numero).maybeSingle()
    hallazgo = h ?? null
  }
  const reporte = hallazgo
    ? {
        ...data,
        matriz_numero: hallazgo.numero,
        estado: estadoReporteDesdeHallazgo(hallazgo.estado, !!hallazgo.responsable),
        responsable_nombre: hallazgo.responsable ?? data.responsable_nombre,
        fecha_compromiso: hallazgo.fecha_compromiso ?? data.fecha_compromiso,
        hallazgo_estado: hallazgo.estado,
      }
    : { ...data, matriz_numero: enlace?.numero ?? null }

  const { data: bitacora } = await supabase.from('hse_report_events')
    .select('*').eq('report_id', params.id).order('created_at', { ascending: false })

  return NextResponse.json({ reporte, bitacora: bitacora ?? [] })
}

/** Registra el trámite. Cada cambio queda en la bitácora, nada se pisa en silencio. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, user, companyId } = await requierePermiso('sst.reportes.gestionar')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  // Enmendar la tarjeta del trabajador es una capacidad aparte de gestionarla.
  const puedeCorregir = tienePermiso(user.role, user.permissions, 'sst.reportes.corregir')

  const { data: actual } = await supabase.from('hse_reports')
    .select('*').eq('id', params.id).eq('company_id', companyId).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Reporte no encontrado' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  const cambios: Record<string, any> = {}
  let corrigioLaTarjeta = false

  for (const campo of CAMPOS_GESTION) {
    if (body[campo] === undefined) continue
    const valor = body[campo] === '' ? null : body[campo]
    if (valor !== actual[campo]) cambios[campo] = valor
  }

  if (puedeCorregir) {
    for (const campo of CAMPOS_TARJETA) {
      if (body[campo] === undefined) continue
      const valor = Array.isArray(body[campo])
        ? body[campo]
        : (body[campo] === '' ? null : body[campo])
      const igual = Array.isArray(valor)
        ? JSON.stringify(valor) === JSON.stringify(actual[campo] ?? [])
        : valor === actual[campo]
      if (!igual) { cambios[campo] = valor; corrigioLaTarjeta = true }
    }
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ reporte: actual, sinCambios: true })

  // Guardar la gestión por primera vez es recibir la solicitud: queda el
  // nombre y la firma de quien lo hizo, que es lo que pide el formato.
  await sellarRecibido(params.id, user as any)

  // El nombre del responsable se guarda junto al id: si la cuenta cambia o se
  // retira, el histórico sigue diciendo a quién se le asignó.
  if (cambios.responsable_id !== undefined) {
    if (cambios.responsable_id) {
      const { data: resp } = await supabase.from('users').select('name').eq('id', cambios.responsable_id).maybeSingle()
      cambios.responsable_nombre = resp?.name ?? null
      if (!actual.fecha_asignacion && cambios.fecha_asignacion === undefined) {
        cambios.fecha_asignacion = new Date().toISOString().slice(0, 10)
      }
    } else {
      cambios.responsable_nombre = null
    }
  }

  const { data, error } = await supabase.from('hse_reports')
    .update({
      ...cambios,
      gestionado_por: user.id,
      gestionado_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const detalle = Object.entries(cambios)
    .filter(([k]) => k !== 'responsable_nombre')
    .map(([k, v]) => ({ campo: ETIQUETAS[k] ?? k, antes: actual[k] ?? null, ahora: v }))

  await supabase.from('hse_report_events').insert({
    report_id: params.id,
    user_id: user.id,
    user_name: user.name,
    accion: corrigioLaTarjeta ? 'Corrigió datos de la tarjeta'
      : cambios.estado ? `Cambió el estado a ${cambios.estado}`
      : 'Actualizó la gestión',
    detalle: { cambios: detalle },
  })

  return NextResponse.json({ reporte: data })
}

/** Borra un reporte. Sin papelera: se exige un permiso propio. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const { authorized, user, companyId } = await requierePermiso('sst.reportes.eliminar')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  /*
   * Si el reporte ya pasó a la Matriz de Mejoras, ese registro se va con él.
   *
   * El registro de la matriz no existe por sí solo: es el reporte del
   * trabajador convertido en hallazgo. Dejándolo vivo quedaba un registro
   * apuntando a un reporte borrado, sin forma de volver a lo que se reportó
   * ni de saber de dónde salió.
   */
  const { data: enMatriz } = await supabase.from('matriz_registros')
    .select('id, numero').eq('reporte_id', params.id).eq('company_id', companyId)
  const numeros = (enMatriz ?? []).map((r: any) => r.numero)

  // Primero la matriz: la llave es ON DELETE SET NULL, así que borrar el
  // reporte antes dejaría el registro huérfano y sin forma de encontrarlo.
  if (numeros.length) {
    const { error: eM } = await supabase.from('matriz_registros')
      .delete().eq('reporte_id', params.id).eq('company_id', companyId)
    if (eM) return NextResponse.json({ error: eM.message }, { status: 500 })
  }

  const { data, error } = await supabase.from('hse_reports')
    .delete().eq('id', params.id).eq('company_id', companyId).select('codigo')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Reporte no encontrado' }, { status: 404 })

  return NextResponse.json({ eliminado: data[0].codigo, matriz_eliminados: numeros })
}
