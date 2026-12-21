import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso, getCurrentUser } from '@/lib/get-company'
import { todasLasFilas, ventana } from '@/lib/entregas-consulta'
import { periodicidadDias } from '@/lib/entregas-catalogo'

/**
 * Las entregas: quién recibió qué, cuándo y de manos de quién.
 *
 * Se registra cuando ocurre. No hay programación ni plazo: si un día no se
 * aplicó agroquímico, no hubo entrega y no falta nada. Lo que sí se calcula
 * es a quién le hace falta según la periodicidad del tipo, que es una ayuda
 * para no dejar a nadie por fuera, no una obligación que se incumpla.
 */

/** Hoy en Colombia, 'YYYY-MM-DD'. Sin pasar por UTC, que corre el día. */
function hoy(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Desde cuándo cuenta «ya recibió», según cada cuánto se entrega. */
function desdeCuando(periodicidad: string): string | null {
  const cubre = periodicidadDias(periodicidad)
  if (cubre === null) return null
  // Los días que cubre la periodicidad, contando hoy: diaria mira solo hoy, semanal siete días.
  const dias = cubre - 1
  const d = new Date(Date.now() - 5 * 60 * 60 * 1000 - dias * 86400000)
  return d.toISOString().slice(0, 10)
}

export async function GET(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.entregas.ver', 'sst.entregas.registrar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const p = req.nextUrl.searchParams
  const tipoId = p.get('tipo_id')
  if (!tipoId) return NextResponse.json({ error: 'tipo_id requerido' }, { status: 400 })

  // «todos»: la consola mirando todo lo que se entregó, no un solo
  // entregable. Hace falta porque el formato de la empresa es por trabajador
  // y cruza elementos distintos en la misma hoja.
  const todos = tipoId === 'todos'

  const tipo = todos
    ? { id: 'todos', nombre: 'Todos los entregables', referencia: null, unidad: 'unidad', periodicidad: 'ninguna', company_id: companyId }
    : (await supabase
      .from('entrega_tipos')
      .select('id, nombre, referencia, unidad, periodicidad, company_id')
      .eq('id', tipoId)
      .maybeSingle()).data

  if (!tipo || (companyId && tipo.company_id !== companyId)) {
    return NextResponse.json({ error: 'Ese entregable no existe' }, { status: 404 })
  }

  // La ventana que se consulta. Por defecto, hoy.
  const desde = p.get('desde') || hoy()
  const hasta = p.get('hasta') || hoy()

  // Paginado: un periodo largo pasa de las mil filas que devuelve Supabase
  // por consulta, y la vista por trabajador saldría con cifras cortadas.
  const v = ventana(desde, hasta)
  const { data, error } = await todasLasFilas(() => {
    let q = supabase
      .from('entregas')
      // `users!entregas_user_id_fkey`: la tabla apunta dos veces a users —quien
      // recibe y quien entrega—, así que hay que decir por cuál se une.
      .select('id, user_id, cantidad, referencia, entregado_at, entregado_por_nombre, observacion, firma, confirmado_at, talla, lote_id, entrega_tipos(nombre, unidad), users!entregas_user_id_fkey(name, cedula, cargo, area)')
      .gte('entregado_at', v.desde)
      .lte('entregado_at', v.hasta)
      .order('entregado_at', { ascending: false })
      .order('id')
    if (!todos) q = q.eq('tipo_id', tipoId)
    if (companyId) q = q.eq('company_id', companyId)
    return q
  })
  if (error) return NextResponse.json({ error }, { status: 500 })

  // Quién ya recibió dentro del periodo que marca la periodicidad: es lo que
  // la pantalla usa para no entregarle dos veces al mismo el mismo día.
  const corte = todos ? null : desdeCuando(tipo.periodicidad)
  const recientes: Record<string, string> = {}
  if (corte) {
    let qr = supabase
      .from('entregas')
      .select('user_id, entregado_at')
      .eq('tipo_id', tipoId)
      .gte('entregado_at', `${corte}T00:00:00-05:00`)
      .order('entregado_at', { ascending: false })
    if (companyId) qr = qr.eq('company_id', companyId)
    const { data: ult } = await qr
    for (const e of ult ?? []) if (!recientes[e.user_id]) recientes[e.user_id] = e.entregado_at
  }

  return NextResponse.json({
    tipo,
    desde,
    hasta,
    recientes,
    entregas: (data ?? []).map((e: any) => ({
      id: e.id,
      user_id: e.user_id,
      nombre: e.users?.name ?? '',
      cedula: e.users?.cedula ?? '',
      cargo: e.users?.cargo ?? '',
      area: e.users?.area ?? '',
      cantidad: Number(e.cantidad),
      elemento: e.entrega_tipos?.nombre ?? '',
      unidad: e.entrega_tipos?.unidad ?? 'unidad',
      // La talla va en la referencia: así la lista, el PDF y el FR06 la muestran sin cambios.
      referencia: [e.talla ? `Talla ${e.talla}` : null, e.referencia].filter(Boolean).join(' · ') || null,
      talla: e.talla ?? null,
      lote_id: e.lote_id ?? null,
      entregado_at: e.entregado_at,
      entregado_por_nombre: e.entregado_por_nombre,
      observacion: e.observacion,
      tiene_firma: Boolean(e.firma),
      confirmado_at: e.confirmado_at ?? null,
      // La firma solo cuando se pide: son imágenes y el listado se consulta
      // muchas veces, el soporte se arma una.
      firma: p.get('firmas') === '1' ? (e.firma ?? null) : undefined,
    })),
  })
}

/**
 * Registrar entregas. Acepta dos formas:
 *  - una entrega: tipo_id, cantidad, referencia y talla, para varias personas;
 *  - un lote: lineas (cada una con su elemento, talla, cantidad y referencia),
 *    para una o varias personas. Cada persona recibe todas las líneas.
 * Todo lo que se registra en un mismo envío comparte un número de lote: es la
 * remisión de esa entrega.
 */
export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.entregas.registrar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const ids: string[] = Array.isArray(b.user_ids) ? b.user_ids.filter(Boolean).slice(0, 300) : []
  if (!ids.length) return NextResponse.json({ error: 'No se marcó a nadie' }, { status: 400 })

  // Las líneas: la forma de lote, o la de una sola entrega convertida en una línea.
  const crudas: any[] = Array.isArray(b.lineas)
    ? b.lineas
    : [{ tipo_id: b.tipo_id, cantidad: b.cantidad, referencia: b.referencia, talla: b.talla }]
  if (!crudas.length) return NextResponse.json({ error: 'No hay nada que entregar' }, { status: 400 })
  if (crudas.length > 30) return NextResponse.json({ error: 'Máximo 30 elementos por entrega' }, { status: 400 })
  const lineas = crudas.map(l => ({
    tipo_id: typeof l?.tipo_id === 'string' ? l.tipo_id : '',
    cantidad: Number.isFinite(Number(l?.cantidad)) && Number(l?.cantidad) > 0 ? Number(l.cantidad) : 1,
    referencia: String(l?.referencia ?? '').trim().slice(0, 200) || null,
    talla: String(l?.talla ?? '').trim().slice(0, 30) || null,
  }))
  if (lineas.some(l => !l.tipo_id)) return NextResponse.json({ error: 'Falta el elemento de una línea' }, { status: 400 })

  // Los elementos de la empresa: un id de otra empresa se rechaza aquí.
  const tipoIds = [...new Set(lineas.map(l => l.tipo_id))]
  let qt = supabase.from('entrega_tipos').select('id, referencia, company_id').in('id', tipoIds)
  const { data: tipos } = await qt
  const tipoPorId = new Map((tipos ?? []).map((t: any) => [t.id, t]))
  if (tipoIds.some(id => !tipoPorId.has(id) || (companyId && tipoPorId.get(id)!.company_id !== companyId))) {
    return NextResponse.json({ error: 'Ese entregable no existe' }, { status: 404 })
  }

  // Se vuelve a leer de la base a quién se le entrega: un id de otra empresa
  // o de alguien retirado se cae aquí.
  let qu = supabase
    .from('users')
    .select('id, name')
    .in('id', ids)
    .is('retired_at', null)
  if (companyId) qu = qu.eq('company_id', companyId)
  const { data: personas } = await qu
  if (!personas?.length) return NextResponse.json({ error: 'Nadie de esa lista está activo' }, { status: 400 })
  // La firma que cada uno tiene registrada, copiada al soporte. Si mañana
  // cambia su firma, la de ayer no puede cambiar con ella.
  const { data: firmas } = await supabase
    .from('signatures')
    .select('user_id, signature_data')
    .in('user_id', personas.map(p => p.id))
  const firmaDe = new Map((firmas ?? []).map((f: any) => [f.user_id, f.signature_data]))
  const quien = await getCurrentUser()
  /**
   * Cuándo se entregó, con su hora de verdad.
   *
   * Antes toda entrega quedaba a las 12:00: la fecha venía sin hora y se le
   * ponía el mediodía para que la zona horaria no la corriera al día
   * anterior. El soporte decía la hora equivocada en todas.
   *
   * Ahora manda la hora que se escriba; si no se escribe ninguna y la entrega
   * es de hoy, queda la hora del reloj. Solo cuando se registra un día pasado
   * sin hora se deja el mediodía: esa hora nadie la sabe.
   */
  const hoyCol = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const fechaOk = typeof b.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha)
  const horaOk = typeof b.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.hora)
  const cuando = !fechaOk
    ? new Date().toISOString()
    : horaOk
      ? `${b.fecha}T${b.hora}:00-05:00`
      : b.fecha === hoyCol
        ? new Date().toISOString()
        : `${b.fecha}T12:00:00-05:00`
  const loteId = randomUUID()
  const observacion = String(b.observacion ?? '').trim() || null
  const entregadoPor = String(b.entregado_por_nombre ?? '').trim() || quien?.name || null

  const filas = personas.flatMap(p => lineas.map(l => ({
    company_id: companyId,
    tipo_id: l.tipo_id,
    user_id: p.id,
    cantidad: l.cantidad,
    talla: l.talla,
    referencia: l.referencia || tipoPorId.get(l.tipo_id)?.referencia || null,
    lote_id: loteId,
    entregado_at: cuando,
    entregado_por: quien?.id ?? null,
    // El formato pide nombres y apellidos de quien entregó. La cuenta
    // puede ser la del almacén —un puesto, no una persona—, así que el
    // nombre se escribe en cada entrega y solo si no viene se usa el de la
    // cuenta.
    entregado_por_nombre: entregadoPor,
    firma: firmaDe.get(p.id) ?? null,
    observacion,
  })))
  const { data, error } = await supabase.from('entregas').insert(filas).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({
    registradas: data?.length ?? 0,
    lote_id: loteId,
    sinFirma: personas.filter(p => !firmaDe.get(p.id)).map(p => p.name),
  }, { status: 201 })
}
/** Deshacer una entrega mal registrada. */
export async function DELETE(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.entregas.registrar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  let q = supabase.from('entregas').delete().eq('id', id)
  if (companyId) q = q.eq('company_id', companyId)

  const { error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
