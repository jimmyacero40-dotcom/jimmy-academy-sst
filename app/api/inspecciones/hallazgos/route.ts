import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'

/**
 * Los hallazgos de las inspecciones, antes de la Matriz de Mejoras.
 *
 * GET: lo que está pendiente de revisar.
 * PATCH: unir varios que se parecen en uno, separarlos, o descartar.
 * POST: aprobar una selección: crea UN registro en la matriz con el texto
 *   que se revisó, y deja su número en cada elemento inspeccionado.
 */

const PRIORIDADES = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA']

async function cargarSesion(permiso: 'radar.ver' | 'radar.crear') {
  const autorizacion = await requierePermiso(permiso)
  if (!autorizacion.authorized) return { error: NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 }) }
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: 'no autorizado' }, { status: 401 }) }
  const companyId = await getActiveCompanyId()
  if (!companyId) return { error: NextResponse.json({ error: 'sin empresa activa' }, { status: 400 }) }
  return { user, companyId }
}

export async function GET() {
  const s = await cargarSesion('radar.ver')
  if ('error' in s) return s.error
  const { data, error } = await supabase.from('inspeccion_hallazgos')
    .select('id, inspeccion_id, inspeccion_item_id, criterio_id, formato_codigo, consecutivo, tarea, zona, descripcion, responsable, fecha, grupo, estado')
    .eq('company_id', s.companyId).eq('estado', 'pendiente')
    .order('fecha', { ascending: false }).order('created_at', { ascending: false })
    .limit(1000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ pendientes: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(req: Request) {
  const s = await cargarSesion('radar.crear')
  if ('error' in s) return s.error
  const b = await req.json().catch(() => null)
  const ids: string[] = Array.isArray(b?.ids) ? b.ids.filter((x: any) => typeof x === 'string') : []
  if (!ids.length) return NextResponse.json({ error: 'Seleccione al menos un hallazgo' }, { status: 400 })

  const { data: filas } = await supabase.from('inspeccion_hallazgos')
    .select('id, estado').eq('company_id', s.companyId).in('id', ids)
  if (!filas || filas.length !== ids.length || filas.some((f: any) => f.estado !== 'pendiente')) {
    return NextResponse.json({ error: 'Alguno de los hallazgos ya no está pendiente. Recargue la lista.' }, { status: 409 })
  }

  if (b?.accion === 'unir') {
    if (ids.length < 2) return NextResponse.json({ error: 'Para unir, escoja al menos dos hallazgos' }, { status: 400 })
    const grupo = randomUUID()
    const { error } = await supabase.from('inspeccion_hallazgos').update({ grupo }).in('id', ids).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, grupo })
  }
  if (b?.accion === 'separar') {
    const { error } = await supabase.from('inspeccion_hallazgos').update({ grupo: null }).in('id', ids).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if (b?.accion === 'descartar') {
    const { error } = await supabase.from('inspeccion_hallazgos').update({
      estado: 'descartado', grupo: null,
      revisado_por_nombre: s.user.name ?? null, revisado_at: new Date().toISOString(),
    }).in('id', ids).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'acción no válida' }, { status: 400 })
}

export async function POST(req: Request) {
  const s = await cargarSesion('radar.crear')
  if ('error' in s) return s.error
  const b = await req.json().catch(() => null)
  const ids: string[] = Array.isArray(b?.ids) ? b.ids.filter((x: any) => typeof x === 'string') : []
  const descripcion = String(b?.descripcion ?? '').trim()
  const responsable = String(b?.responsable ?? '').trim() || null
  const prioridad = PRIORIDADES.includes(b?.prioridad) ? b.prioridad : 'MEDIA'
  if (!ids.length) return NextResponse.json({ error: 'Seleccione los hallazgos a pasar a la matriz' }, { status: 400 })
  if (!descripcion) return NextResponse.json({ error: 'Escriba el texto del hallazgo' }, { status: 400 })

  const { data: filas } = await supabase.from('inspeccion_hallazgos')
    .select('*').eq('company_id', s.companyId).in('id', ids)
  if (!filas || filas.length !== ids.length || filas.some((f: any) => f.estado !== 'pendiente')) {
    return NextResponse.json({ error: 'Alguno de los hallazgos ya no está pendiente. Recargue la lista.' }, { status: 409 })
  }

  // El consecutivo siguiente, como en el resto de la matriz.
  const { data: numeros } = await supabase.from('matriz_registros').select('numero').eq('company_id', s.companyId)
  const n = Math.max(0, ...(numeros ?? []).map((x: any) => Number(String(x.numero).replace(/\D/g, '')) || 0)) + 1
  const numero = `R-${String(n).padStart(2, '0')}`

  const unicos = (campo: string) => [...new Set(filas.map((f: any) => f[campo]).filter(Boolean))] as string[]
  const fechas = filas.map((f: any) => f.fecha).filter(Boolean).sort()
  const fecha = fechas[0] ?? new Date().toISOString().slice(0, 10)
  const ahora = new Date().toISOString()
  const quien = s.user

  const { data: reg, error } = await supabase.from('matriz_registros').insert({
    company_id: s.companyId,
    numero,
    origen_dato: 'plataforma',
    fecha,
    mes: fecha.slice(0, 7),
    zona: unicos('zona').join(' · ') || null,
    tarea: unicos('tarea').join(' · ') || null,
    descripcion,
    origen: [...new Set(filas.map((f: any) => `${f.formato_codigo ?? 'Inspección'} ${f.consecutivo ?? ''}`.trim()))].join(' · '),
    tipo_accion: 'CORRECTIVA',
    prioridad,
    estado: 'ABIERTA',
    fecha_solicitud: fecha,
    responsable,
    creado_por: quien.id ?? null,
    creado_por_nombre: quien.name ?? null,
    editado_at: ahora,
    movido_at: ahora,
  }).select('id').single()
  if (error || !reg) return NextResponse.json({ error: error?.message ?? 'No se pudo crear el hallazgo' }, { status: 500 })

  await supabase.from('inspeccion_hallazgos').update({
    estado: 'aprobado', matriz_numero: numero, matriz_registro_id: (reg as any).id,
    revisado_por_nombre: quien.name ?? null, revisado_at: ahora,
  }).in('id', ids).eq('company_id', s.companyId)

  // El número queda en cada elemento, que es la columna N° REGISTRO de la hoja.
  const itemIds = [...new Set(filas.map((f: any) => f.inspeccion_item_id).filter(Boolean))] as string[]
  const { data: items } = await supabase.from('inspeccion_items').select('id, plan').in('id', itemIds)
  for (const it of (items ?? []) as any[]) {
    const plan: Record<string, any> = { ...(it.plan ?? {}) }
    for (const f of filas.filter((x: any) => x.inspeccion_item_id === it.id) as any[]) {
      plan[f.criterio_id] = {
        ...(plan[f.criterio_id] ?? {}),
        responsable: plan[f.criterio_id]?.responsable ?? responsable,
        registro: numero,
      }
    }
    await supabase.from('inspeccion_items').update({ plan }).eq('id', it.id)
  }

  return NextResponse.json({ ok: true, numero }, { status: 201 })
}
