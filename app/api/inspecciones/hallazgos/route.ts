import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { quitarRegistroDeItems } from '@/lib/matriz-inspeccion-enlace'
import { parecido, pesosDe, estaCerrado, type Registro } from '@/lib/matriz'

/**
 * Los hallazgos de las inspecciones, antes y después de la Matriz de Mejoras.
 *
 * Cada hallazgo tiene uno de tres estados:
 *   pendiente  — por revisar (tabla inspeccion_hallazgos)
 *   aprobado   — ya está en la matriz (creado o sumado a un registro abierto)
 *   descartado — no aplica
 *
 * Los que se abrieron antes de esta revisión existen solo en la matriz. Aparecen
 * aquí con el id "m:<id de la matriz>" y estado aprobado, y se pueden devolver
 * a revisión para gestionarlos desde esta pantalla.
 *
 * GET:   todos los hallazgos. Cada pendiente trae los registros abiertos de la
 *        matriz que se le parecen, para sumarlo a uno en vez de crear otro.
 * PATCH: unir, separar, descartar, restaurar, o devolver a revisión.
 * POST:  aprobar una selección: crea UN registro en la matriz, o la suma a un
 *        registro abierto si viene `sumar_a`.
 */

const PRIORIDADES = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PREFIJO_LEGADO = 'm:'
/** El grupo general de la matriz para lo que sale de las inspecciones. Sin el código del formato. */
const ORIGEN_INSPECCION = 'INSPECCIONES DE SEGURIDAD'
/** Desde qué puntaje se muestra un registro como parecido. Con 25% salen solo coincidencias claras. */
const PUNTAJE_MINIMO = 25

async function cargarSesion(permiso: 'radar.ver' | 'radar.crear') {
  const autorizacion = await requierePermiso(permiso)
  if (!autorizacion.authorized) return { error: NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 }) }
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: 'no autorizado' }, { status: 401 }) }
  const companyId = await getActiveCompanyId()
  if (!companyId) return { error: NextResponse.json({ error: 'sin empresa activa' }, { status: 400 }) }
  return { user, companyId }
}

/** "AVC-FR25 FR25-2026-002" → formato FR25, consecutivo FR25-2026-002. */
function leerOrigen(origen: string | null) {
  const m = String(origen ?? '').replace(/^AVC-/, '').trim().split(/\s+/)
  return { formato: m[0] ?? null, consecutivo: m.length > 1 ? m[m.length - 1] : null }
}

export async function GET() {
  const s = await cargarSesion('radar.ver')
  if ('error' in s) return s.error

  const { data: filas, error } = await supabase.from('inspeccion_hallazgos')
    .select('id, inspeccion_id, inspeccion_item_id, criterio_id, formato_codigo, consecutivo, tarea, zona, descripcion, responsable, fecha, grupo, estado, matriz_numero, matriz_registro_id, revisado_por_nombre, revisado_at, created_at')
    .eq('company_id', s.companyId)
    .order('fecha', { ascending: false }).order('created_at', { ascending: false })
    .limit(1000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Los que ya están en la matriz desde inspecciones, pero sin pasar por esta revisión.
  const vinculados = new Set((filas ?? []).map((f: any) => f.matriz_registro_id).filter(Boolean))
  const { data: mats } = await supabase.from('matriz_registros')
    .select('id, numero, origen, tarea, zona, descripcion, responsable, fecha, estado')
    .eq('company_id', s.companyId).like('origen', 'AVC-%')
    .order('fecha', { ascending: false }).limit(500)
  const legados = (mats ?? []).filter((m: any) => !vinculados.has(m.id)).map((m: any) => {
    const { formato, consecutivo } = leerOrigen(m.origen)
    return {
      id: `${PREFIJO_LEGADO}${m.id}`, inspeccion_id: null, inspeccion_item_id: null, criterio_id: '',
      formato_codigo: formato, consecutivo, tarea: m.tarea, zona: m.zona,
      descripcion: m.descripcion || m.tarea || '', responsable: m.responsable, fecha: m.fecha,
      grupo: null, estado: 'aprobado', matriz_numero: m.numero, matriz_registro_id: m.id,
      revisado_por_nombre: null, revisado_at: null, matriz_estado: m.estado, legado: true,
    }
  })

  // Los registros abiertos de la matriz, contra los que se compara cada pendiente.
  const { data: todos } = await supabase.from('matriz_registros')
    .select('id, numero, estado, descripcion, propuesta, tarea, zona, origen, responsable, fecha, etiqueta')
    .eq('company_id', s.companyId).limit(3000)
  const abiertos = ((todos ?? []) as any[]).filter(m => !estaCerrado(m.estado))
  const pesos = pesosDe(abiertos as Registro[])

  const hallazgos = (filas ?? []).map((f: any) => {
    if (f.estado !== 'pendiente') return f
    const este = { descripcion: f.descripcion, tarea: f.tarea, zona: f.zona } as unknown as Registro
    const parecidos = abiertos
      .map(m => ({
        numero: m.numero, estado: m.estado, zona: m.zona, descripcion: m.descripcion ?? '', etiqueta: m.etiqueta ?? null,
        puntaje: Math.round(parecido(este, m as Registro, pesos) * 100),
      }))
      .filter(p => p.puntaje >= PUNTAJE_MINIMO)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 3)
    return { ...f, parecidos }
  })

  return NextResponse.json({
    hallazgos: [...hallazgos, ...legados],
    abiertos: abiertos.map(m => ({ id: m.id, numero: m.numero, estado: m.estado, zona: m.zona, tarea: m.tarea, origen: m.origen, descripcion: m.descripcion ?? '', etiqueta: m.etiqueta ?? null })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(req: Request) {
  const s = await cargarSesion('radar.crear')
  if ('error' in s) return s.error
  const b = await req.json().catch(() => null)
  const ids: string[] = Array.isArray(b?.ids) ? b.ids.filter((x: any) => typeof x === 'string') : []
  if (!ids.length) return NextResponse.json({ error: 'Seleccione al menos un hallazgo' }, { status: 400 })

  const legadoIds = ids.filter(i => i.startsWith(PREFIJO_LEGADO)).map(i => i.slice(PREFIJO_LEGADO.length))
  const stagingIds = ids.filter(i => !i.startsWith(PREFIJO_LEGADO))
  if (![...legadoIds, ...stagingIds].every(i => UUID.test(i))) {
    return NextResponse.json({ error: 'Identificador de hallazgo no válido' }, { status: 400 })
  }

  if (b?.accion === 'devolver') return devolver(s.companyId, stagingIds, legadoIds)
  if (legadoIds.length) {
    return NextResponse.json({ error: 'Ese hallazgo ya está en la matriz. Use Devolver a revisión para gestionarlo aquí.' }, { status: 400 })
  }

  const { data: filas } = stagingIds.length
    ? await supabase.from('inspeccion_hallazgos').select('id, estado').eq('company_id', s.companyId).in('id', stagingIds)
    : { data: [] as any[] }
  if (!filas || filas.length !== stagingIds.length) {
    return NextResponse.json({ error: 'Alguno de los hallazgos ya no existe. Recargue la lista.' }, { status: 409 })
  }
  const estadoEsperado: Record<string, string> = { unir: 'pendiente', descartar: 'pendiente', restaurar: 'descartado' }
  const requerido = estadoEsperado[b?.accion]
  if (requerido && filas.some((f: any) => f.estado !== requerido)) {
    return NextResponse.json({ error: 'Alguno de los hallazgos no está en el estado que requiere esta acción. Recargue la lista.' }, { status: 409 })
  }

  if (b?.accion === 'unir') {
    if (stagingIds.length < 2) return NextResponse.json({ error: 'Para unir, escoja al menos dos hallazgos' }, { status: 400 })
    const grupo = randomUUID()
    const { error } = await supabase.from('inspeccion_hallazgos').update({ grupo }).in('id', stagingIds).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, grupo })
  }
  if (b?.accion === 'separar') {
    const { error } = await supabase.from('inspeccion_hallazgos').update({ grupo: null }).in('id', stagingIds).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if (b?.accion === 'descartar') {
    const { error } = await supabase.from('inspeccion_hallazgos').update({
      estado: 'descartado', grupo: null,
      revisado_por_nombre: s.user.name ?? null, revisado_at: new Date().toISOString(),
    }).in('id', stagingIds).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if (b?.accion === 'restaurar') {
    const { error } = await supabase.from('inspeccion_hallazgos').update({
      estado: 'pendiente', revisado_por_nombre: null, revisado_at: null,
    }).in('id', stagingIds).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'acción no válida' }, { status: 400 })
}

/**
 * Devuelve hallazgos de la matriz a revisión: borra el registro de la matriz y
 * deja el hallazgo como pendiente. Solo si el registro sigue abierto y sin
 * avance: lo que ya se está gestionando no se devuelve.
 */
async function devolver(companyId: string, stagingIds: string[], legadoIds: string[]) {
  const porMatriz: { matrizId: string; numero: string; estado: string; origen: string | null; stagingId: string | null; itemId: string | null; tarea: string | null; zona: string | null; descripcion: string; responsable: string | null; fecha: string | null }[] = []

  if (stagingIds.length) {
    const { data: filas } = await supabase.from('inspeccion_hallazgos').select('*').eq('company_id', companyId).in('id', stagingIds)
    if (!filas || filas.length !== stagingIds.length || filas.some((f: any) => f.estado !== 'aprobado' || !f.matriz_registro_id)) {
      return NextResponse.json({ error: 'Solo se devuelven hallazgos que ya están en la matriz. Recargue la lista.' }, { status: 409 })
    }
    const { data: mats } = await supabase.from('matriz_registros').select('id, numero, estado, origen, tarea, zona, descripcion, responsable, fecha')
      .eq('company_id', companyId).in('id', filas.map((f: any) => f.matriz_registro_id))
    for (const f of filas as any[]) {
      const m = (mats ?? []).find((x: any) => x.id === f.matriz_registro_id)
      if (!m) return NextResponse.json({ error: `El registro de ${f.matriz_numero ?? 'la matriz'} ya no existe. Recargue la lista.` }, { status: 409 })
      porMatriz.push({ matrizId: m.id, numero: m.numero, estado: m.estado, origen: m.origen, stagingId: f.id, itemId: f.inspeccion_item_id, tarea: m.tarea, zona: m.zona, descripcion: m.descripcion ?? '', responsable: m.responsable, fecha: m.fecha })
    }
  }

  if (legadoIds.length) {
    const { data: mats } = await supabase.from('matriz_registros').select('id, numero, estado, origen, tarea, zona, descripcion, responsable, fecha')
      .eq('company_id', companyId).like('origen', 'AVC-%').in('id', legadoIds)
    if (!mats || mats.length !== legadoIds.length) {
      return NextResponse.json({ error: 'Alguno de los registros ya no existe. Recargue la lista.' }, { status: 409 })
    }
    for (const m of mats as any[]) {
      porMatriz.push({ matrizId: m.id, numero: m.numero, estado: m.estado, origen: m.origen, stagingId: null, itemId: null, tarea: m.tarea, zona: m.zona, descripcion: m.descripcion ?? '', responsable: m.responsable, fecha: m.fecha })
    }
  }

  const avanzados = porMatriz.filter(p => p.estado !== 'ABIERTA')
  if (avanzados.length) {
    return NextResponse.json({ error: `No se devuelve ${avanzados.map(c => c.numero).join(', ')}: ya no está ABIERTA en la matriz (hay avance o está cerrado).` }, { status: 409 })
  }

  // 1) Los de la matriz sin revisión previa entran como pendientes.
  const nuevos = porMatriz.filter(p => !p.stagingId)
  for (const p of nuevos) {
    const { formato, consecutivo } = leerOrigen(p.origen)
    let inspeccionId: string | null = null
    if (consecutivo) {
      const { data: insp } = await supabase.from('inspecciones').select('id').eq('company_id', companyId).eq('consecutivo', consecutivo).limit(1)
      inspeccionId = (insp?.[0] as any)?.id ?? null
    }
    const { error } = await supabase.from('inspeccion_hallazgos').insert({
      company_id: companyId, inspeccion_id: inspeccionId, inspeccion_item_id: null,
      criterio_id: `devuelto:${p.numero}`, formato_codigo: formato, consecutivo,
      tarea: p.tarea, zona: p.zona, descripcion: p.descripcion || p.tarea || '',
      responsable: p.responsable, fecha: p.fecha, estado: 'pendiente',
      matriz_numero: null, matriz_registro_id: null,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // 2) Los que ya tenían revisión vuelven a pendiente.
  const ligados = porMatriz.filter(p => p.stagingId).map(p => p.stagingId as string)
  if (ligados.length) {
    const { error } = await supabase.from('inspeccion_hallazgos').update({
      estado: 'pendiente', matriz_numero: null, matriz_registro_id: null,
      revisado_por_nombre: null, revisado_at: null,
    }).in('id', ligados).eq('company_id', companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // 3) Se quita el número de la matriz de cada elemento inspeccionado.
  for (const p of porMatriz) {
    if (p.itemId) await quitarRegistroDeItems(p.numero, [p.itemId])
    else if (!p.stagingId) {
      const { consecutivo } = leerOrigen(p.origen)
      if (!consecutivo) continue
      const { data: insp } = await supabase.from('inspecciones').select('id').eq('company_id', companyId).eq('consecutivo', consecutivo)
      const inspIds = (insp ?? []).map((x: any) => x.id)
      if (!inspIds.length) continue
      const { data: its } = await supabase.from('inspeccion_items').select('id').in('inspeccion_id', inspIds)
      await quitarRegistroDeItems(p.numero, (its ?? []).map((x: any) => x.id))
    }
  }

  // 4) Se borran los registros de la matriz.
  const { error: errBorrar } = await supabase.from('matriz_registros').delete()
    .eq('company_id', companyId).in('id', porMatriz.map(p => p.matrizId))
  if (errBorrar) return NextResponse.json({ error: errBorrar.message }, { status: 500 })

  return NextResponse.json({ ok: true, devueltos: porMatriz.map(p => p.numero) })
}

export async function POST(req: Request) {
  const s = await cargarSesion('radar.crear')
  if ('error' in s) return s.error
  const b = await req.json().catch(() => null)
  const ids: string[] = Array.isArray(b?.ids) ? b.ids.filter((x: any) => typeof x === 'string' && UUID.test(x)) : []
  const descripcion = String(b?.descripcion ?? '').trim()
  const responsable = String(b?.responsable ?? '').trim() || null
  const prioridad = PRIORIDADES.includes(b?.prioridad) ? b.prioridad : 'MEDIA'
  const sumarA = typeof b?.sumar_a === 'string' && b.sumar_a.trim() ? b.sumar_a.trim().toUpperCase() : null
  if (!ids.length) return NextResponse.json({ error: 'Seleccione los hallazgos a pasar a la matriz' }, { status: 400 })
  if (!descripcion) return NextResponse.json({ error: 'Escriba el texto del hallazgo' }, { status: 400 })

  const { data: filas } = await supabase.from('inspeccion_hallazgos')
    .select('*').eq('company_id', s.companyId).in('id', ids)
  if (!filas || filas.length !== ids.length || filas.some((f: any) => f.estado !== 'pendiente')) {
    return NextResponse.json({ error: 'Alguno de los hallazgos ya no está pendiente. Recargue la lista.' }, { status: 409 })
  }

  const unicos = (campo: string) => [...new Set(filas.map((f: any) => f[campo]).filter(Boolean))] as string[]
  const fechas = filas.map((f: any) => f.fecha).filter(Boolean).sort()
  const fecha = fechas[0] ?? new Date().toISOString().slice(0, 10)
  const ahora = new Date().toISOString()
  const quien = s.user

  let numero: string
  let registroId: string
  let creado = false

  if (sumarA) {
    // Se agrega a un registro que ya está abierto, sin crear otro.
    const { data: m } = await supabase.from('matriz_registros')
      .select('id, numero, estado, descripcion, responsable, editado_en_plataforma')
      .eq('company_id', s.companyId).eq('numero', sumarA).maybeSingle()
    if (!m) return NextResponse.json({ error: `No existe el registro ${sumarA} en la matriz.` }, { status: 404 })
    if (estaCerrado((m as any).estado)) {
      return NextResponse.json({ error: `${sumarA} ya está cerrado. Escoja un registro abierto, o apruebe como nuevo.` }, { status: 409 })
    }
    const anadido = `Nuevo hallazgo de inspección (${fecha}): ${descripcion}`
    const nuevaDescripcion = [String((m as any).descripcion ?? '').trim(), anadido].filter(Boolean).join(' ')
    const editados = new Set<string>([...((m as any).editado_en_plataforma ?? []), 'descripcion'])
    if (responsable && !(m as any).responsable) editados.add('responsable')
    const { error } = await supabase.from('matriz_registros').update({
      descripcion: nuevaDescripcion,
      responsable: (m as any).responsable || responsable,
      editado_en_plataforma: [...editados],
      editado_at: ahora,
      editado_por_nombre: quien.name ?? null,
    }).eq('id', (m as any).id).eq('company_id', s.companyId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    numero = (m as any).numero
    registroId = (m as any).id
  } else {
    // El consecutivo siguiente, como en el resto de la matriz.
    const { data: numeros } = await supabase.from('matriz_registros').select('numero').eq('company_id', s.companyId)
    const n = Math.max(0, ...(numeros ?? []).map((x: any) => Number(String(x.numero).replace(/\D/g, '')) || 0)) + 1
    numero = `R-${String(n).padStart(2, '0')}`

    const { data: reg, error } = await supabase.from('matriz_registros').insert({
      company_id: s.companyId,
      numero,
      origen_dato: 'plataforma',
      fecha,
      mes: fecha.slice(0, 7),
      zona: unicos('zona').join(' · ') || null,
      tarea: unicos('tarea').join(' · ') || null,
      descripcion,
      origen: ORIGEN_INSPECCION,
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
    registroId = (reg as any).id
    creado = true
  }

  await supabase.from('inspeccion_hallazgos').update({
    estado: 'aprobado', matriz_numero: numero, matriz_registro_id: registroId,
    revisado_por_nombre: quien.name ?? null, revisado_at: ahora,
  }).in('id', ids).eq('company_id', s.companyId)

  // El número queda en cada elemento, que es la columna N° REGISTRO de la hoja.
  const itemIds = [...new Set(filas.map((f: any) => f.inspeccion_item_id).filter(Boolean))] as string[]
  const { data: items } = itemIds.length
    ? await supabase.from('inspeccion_items').select('id, plan').in('id', itemIds)
    : { data: [] as any[] }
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

  return NextResponse.json({ ok: true, numero, sumado: !creado }, { status: creado ? 201 : 200 })
}
