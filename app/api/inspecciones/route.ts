import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { puedeUsuario } from '@/lib/permisos'
import {
  consecutivoSiguiente, criteriosDe, criteriosDeLaHoja, loQueFalta, textoHallazgo, MARCAS, esInventario,
  type Marca, type Criterio,
} from '@/lib/inspecciones'

export const dynamic = 'force-dynamic'


const ID_MARCAS = new Set(MARCAS.map(m => m.id) as string[])

/** Solo marcas válidas, y solo de criterios que el formato de verdad tiene. */
function respuestasLimpias(
  crudas: any, idsDeCriterios: Set<string>,
): Record<string, Marca> {
  const limpio: Record<string, Marca> = {}
  for (const [clave, valor] of Object.entries(crudas ?? {})) {
    if (!idsDeCriterios.has(clave)) continue
    const v = String(valor).toUpperCase()
    if (ID_MARCAS.has(v)) limpio[clave] = v as Marca
  }
  return limpio
}

/**
 * Lo anotado de los insumos, limpio.
 *
 * Solo entra lo que el formato pide como inventario, y cada campo con su
 * forma: la cantidad un número que no sea negativo, el vencimiento una
 * fecha, y el estado bueno o malo. Lo demás se descarta: esto lo manda el
 * navegador y no se guarda lo que llegue.
 */
function inventarioLimpio(
  crudo: any, idsDeInventario: Set<string>,
): Record<string, any> {
  const limpio: Record<string, any> = {}
  for (const [clave, valor] of Object.entries(crudo ?? {})) {
    if (!idsDeInventario.has(clave)) continue
    const v = (valor ?? {}) as any
    const renglon: any = {}

    const n = Number(v.cantidad)
    if (v.cantidad !== undefined && v.cantidad !== null && v.cantidad !== ''
      && Number.isFinite(n) && n >= 0) renglon.cantidad = Math.floor(n)

    const f = String(v.vence ?? '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(f)) renglon.vence = f

    const e = String(v.estado ?? '').toLowerCase()
    if (e === 'bueno' || e === 'malo') renglon.estado = e

    if (Object.keys(renglon).length) limpio[clave] = renglon
  }
  return limpio
}

/** Una inspección completa, con su formato y sus elementos. */
async function armar(companyId: string, id: string) {
  const { data: ins } = await supabase.from('inspecciones')
    .select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!ins) return null

  const [{ data: formato }, { data: items }] = await Promise.all([
    supabase.from('inspeccion_formatos').select('*')
      .eq('id', (ins as any).formato_id).maybeSingle(),
    supabase.from('inspeccion_items')
      .select('id, recurso_id, orden, respuestas, inventario, notas, plan, '
        + 'grupos_na, hallazgo, foto, datos')
      .eq('inspeccion_id', id).order('orden'),
  ])

  // Los datos de identificación salen del inventario, no se vuelven a pedir.
  const ids = (items ?? []).map((i: any) => i.recurso_id).filter(Boolean)
  const porRecurso = new Map<string, any>()
  if (ids.length) {
    const { data: recursos } = await supabase.from('recursos')
      .select('id, codigo, ubicacion, datos, sitio_id, vence_at, estado').in('id', ids)
    for (const r of recursos ?? []) porRecurso.set((r as any).id, r)
  }
  const sitioIds = [...new Set([...porRecurso.values()]
    .map(r => r.sitio_id).filter(Boolean).concat((ins as any).sitio_id ?? []))]
  const nombreSitio = new Map<string, string>()
  if (sitioIds.length) {
    const { data: ss } = await supabase.from('sitios').select('id, nombre').in('id', sitioIds)
    for (const s of ss ?? []) nombreSitio.set((s as any).id, (s as any).nombre)
  }
  // El responsable del plan de acción es el de la Matriz de Mejoras, no la copia
  // que quedó en la hoja al aprobar el hallazgo. Si se cambia allá, el PDF de
  // esta inspección —y el de cualquiera— sale con el nuevo, sin tocar los datos.
  const registros = [...new Set((items ?? []).flatMap((i: any) =>
    Object.values(i.plan ?? {}).map((p: any) => p?.registro).filter(Boolean)))] as string[]
  if (registros.length) {
    const { data: mats } = await supabase.from('matriz_registros')
      .select('numero, responsable').eq('company_id', companyId).in('numero', registros)
    const porNumero = new Map<string, string>()
    for (const m of (mats ?? []) as any[]) porNumero.set(m.numero, m.responsable ?? '')
    for (const i of (items ?? []) as any[]) {
      if (!i.plan) continue
      for (const k of Object.keys(i.plan)) {
        const p = i.plan[k]
        if (p?.registro && porNumero.has(p.registro)) {
          i.plan[k] = { ...p, responsable: porNumero.get(p.registro) }
        }
      }
    }
  }

  // La rúbrica escogida, la misma lista que usa la lista de asistencia. Se
  // trae aquí y no se guarda copiada en la inspección: si él la corrige, el
  // PDF que se baje mañana sale con la buena.
  let firma: { imagen: string; nombre: string; cargo: string | null } | null = null
  if ((ins as any).firma_id) {
    const { data: fi } = await supabase.from('firmas_capacitador')
      .select('imagen, nombre, cargo').eq('id', (ins as any).firma_id).maybeSingle()
    firma = (fi as any) ?? null
  }

  let fincaNombre: string | null = null
  if ((ins as any).finca_id) {
    const { data: f } = await supabase.from('fincas').select('nombre')
      .eq('id', (ins as any).finca_id).maybeSingle()
    fincaNombre = (f as any)?.nombre ?? null
  }

  return {
    ...(ins as any),
    // Si hay rúbrica escogida, manda sobre lo que se haya dibujado a mano.
    firma: firma?.imagen ?? (ins as any).firma ?? null,
    firma_nombre: firma?.nombre ?? null,
    firma_cargo: firma?.cargo ?? null,
    finca_nombre: fincaNombre,
    sitio_nombre: (ins as any).sitio_id ? nombreSitio.get((ins as any).sitio_id) ?? null : null,
    formato: formato ?? null,
    items: (items ?? []).map((i: any) => {
      const r = i.recurso_id ? porRecurso.get(i.recurso_id) : null
      return {
        ...i,
        codigo: r?.codigo ?? null,
        ubicacion: r?.ubicacion ?? null,
        // Del inventario cuando el renglón es un equipo; cuando no lo es,
        // lo que se escribió en el renglón, que antes se perdía aquí.
        datos: r?.datos ?? i?.datos ?? {},
        vence_at: r?.vence_at ?? null,
        sitio_nombre: r?.sitio_id ? nombreSitio.get(r.sitio_id) ?? null : null,
      }
    }),
  }
}

/**
 * Las inspecciones. Con `?id=` devuelve una completa, para diligenciarla.
 */
export async function GET(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ inspecciones: [] })

  const q = new URL(req.url).searchParams
  const id = q.get('id')

  if (id) {
    const ins = await armar(companyId, id)
    if (!ins) return NextResponse.json({ error: 'esa inspección no existe' }, { status: 404 })
    return NextResponse.json({
      inspeccion: ins,
      puedeEditar: puedeUsuario(user, 'inspecciones.editar'),
      puedeBorrar: puedeUsuario(user, 'inspecciones.eliminar'),
    })
  }

  const { data: filas } = await supabase.from('inspecciones')
    .select('id, formato_id, consecutivo, finca_id, sitio_id, fecha, hora, lugar, '
          + 'responsable_nombre, periodicidad, estado, cerrada_at, created_at')
    .eq('company_id', companyId).order('fecha', { ascending: false }).limit(500)

  // Para la lista basta el conteo de NC y de elementos: no hace falta traer
  // las respuestas de cada criterio de cada fila.
  const ids = (filas ?? []).map((f: any) => f.id)
  const porInspeccion = new Map<string, { items: number; nc: number }>()
  if (ids.length) {
    const { data: items } = await supabase.from('inspeccion_items')
      .select('inspeccion_id, respuestas').in('inspeccion_id', ids).limit(20000)
    for (const it of items ?? []) {
      const clave = (it as any).inspeccion_id
      const actual = porInspeccion.get(clave) ?? { items: 0, nc: 0 }
      actual.items++
      actual.nc += Object.values((it as any).respuestas ?? {})
        .filter(v => v === 'NC').length
      porInspeccion.set(clave, actual)
    }
  }

  const [{ data: formatos }, { data: fincas }, { data: sitios }] = await Promise.all([
    supabase.from('inspeccion_formatos').select('id, codigo, version, nombre, tipo_recurso')
      .eq('company_id', companyId),
    supabase.from('fincas').select('id, nombre').eq('company_id', companyId),
    supabase.from('sitios').select('id, nombre').eq('company_id', companyId),
  ])
  const nf = new Map((fincas ?? []).map((f: any) => [f.id, f.nombre]))
  const ns = new Map((sitios ?? []).map((s: any) => [s.id, s.nombre]))

  return NextResponse.json({
    inspecciones: (filas ?? []).map((f: any) => ({
      ...f,
      finca_nombre: f.finca_id ? nf.get(f.finca_id) ?? null : null,
      sitio_nombre: f.sitio_id ? ns.get(f.sitio_id) ?? null : null,
      elementos: porInspeccion.get(f.id)?.items ?? 0,
      nc: porInspeccion.get(f.id)?.nc ?? 0,
    })),
    formatos: formatos ?? [],
    puedeEditar: puedeUsuario(user, 'inspecciones.editar'),
    puedeBorrar: puedeUsuario(user, 'inspecciones.eliminar'),
  })
}

/**
 * Abre una inspección.
 *
 * Los elementos no se escriben: se escogen del inventario. Si no se dice
 * cuáles, entran todos los recursos activos de ese tipo en el sitio —que es
 * lo que uno hace al caminar una bodega con el formato en la mano.
 */
export async function POST(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }

  const formatoId = String(b?.formato_id ?? '')
  if (!formatoId) return NextResponse.json({ error: 'Falta decir con qué formato' }, { status: 400 })

  const { data: formato } = await supabase.from('inspeccion_formatos')
    .select('*').eq('id', formatoId).eq('company_id', companyId).maybeSingle()
  if (!formato) return NextResponse.json({ error: 'ese formato no existe' }, { status: 404 })

  const sitioId = b?.sitio_id ? String(b.sitio_id) : null
  let fincaId = b?.finca_id ? String(b.finca_id) : null
  if (sitioId && !fincaId) {
    const { data: s } = await supabase.from('sitios').select('finca_id')
      .eq('id', sitioId).eq('company_id', companyId).maybeSingle()
    fincaId = (s as any)?.finca_id ?? null
  }

  // ── Qué elementos entran ────────────────────────────────────────────
  let recursoIds: string[] = Array.isArray(b?.recurso_ids)
    ? b.recurso_ids.map(String).filter(Boolean) : []
  if (!recursoIds.length) {
    let q = supabase.from('recursos').select('id')
      .eq('company_id', companyId)
      .eq('tipo', (formato as any).tipo_recurso)
      .eq('estado', 'activo')
    if (sitioId) q = q.eq('sitio_id', sitioId)
    const { data } = await q.order('codigo').limit(500)
    recursoIds = (data ?? []).map((r: any) => r.id)
  } else {
    // Que sean de verdad de la empresa y del tipo del formato: un id
    // llegado por la petición no se cree por su palabra.
    const { data } = await supabase.from('recursos').select('id')
      .eq('company_id', companyId)
      .eq('tipo', (formato as any).tipo_recurso)
      .in('id', recursoIds)
    const validos = new Set((data ?? []).map((r: any) => r.id))
    recursoIds = recursoIds.filter(id => validos.has(id))
  }

  // No todo lo que se inspecciona es un equipo del inventario: un almacén,
  // una caseta o un invernadero se inspeccionan enteros, por el lugar. Si no
  // hay nada del inventario, la hoja sale con sus renglones en blanco, como
  // el papel, y lo que no se use se cierra con la línea al cerrarla.
  const sinInventario = !recursoIds.length
  const renglonesEnBlanco = sinInventario
    ? Math.max(1, Number((formato as any).filas_elemento) || 1)
    : 0

  const { data: usados } = await supabase.from('inspecciones')
    .select('consecutivo').eq('company_id', companyId).limit(5000)
  const consecutivo = consecutivoSiguiente(
    (formato as any).codigo, (usados ?? []).map((u: any) => u.consecutivo))

  const { data: ins, error } = await supabase.from('inspecciones').insert({
    company_id: companyId,
    formato_id: formatoId,
    consecutivo,
    finca_id: fincaId,
    sitio_id: sitioId,
    fecha: b?.fecha ? String(b.fecha).slice(0, 10) : new Date().toISOString().slice(0, 10),
    hora: b?.hora ? String(b.hora).slice(0, 5) : null,
    responsable_id: user.id,
    responsable_nombre: b?.responsable_nombre
      ? String(b.responsable_nombre).trim() : (user.name ?? null),
    responsable_cargo: b?.responsable_cargo
      ? String(b.responsable_cargo).trim() : (user.cargo ?? null),
    responsable_lugar: b?.responsable_lugar ? String(b.responsable_lugar).trim() : null,
    // El lugar escrito a mano. Si no lo escriben, el PDF lo arma con la
    // finca y el sitio; pero no todo lo que se inspecciona está en un sitio
    // registrado, y obligar a registrarlo antes de poder inspeccionar es
    // poner el catálogo por delante de la ronda.
    lugar: b?.lugar ? String(b.lugar).trim() : null,
    periodicidad: String(b?.periodicidad ?? (formato as any).periodicidad),
    creado_por: user.id,
  }).select('id').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Lo que el recurso ya tiene anotado arranca puesto en el renglón: el
  // contenido del botiquín con sus vencimientos, para no volver a escribir
  // quince fechas en campo. Queda editable, y lo que se corrija allá vuelve
  // al recurso al guardarlo.
  const yaSabido = new Map<string, any>()
  if (!sinInventario && recursoIds.length) {
    const { data: traidos } = await supabase.from('recursos')
      .select('id, datos').in('id', recursoIds).eq('company_id', companyId)
    for (const r of (traidos ?? []) as any[]) {
      const insumos = r?.datos?.insumos
      if (!insumos || typeof insumos !== 'object') continue
      const inv: Record<string, any> = {}
      for (const [k, v] of Object.entries(insumos as Record<string, any>)) {
        const cantidad = (v as any)?.cantidad
        const vence = String((v as any)?.vence ?? '').trim()
        if (cantidad == null && !vence) continue
        inv[k] = {
          ...(cantidad != null ? { cantidad: Number(cantidad) } : {}),
          ...(vence ? { vence } : {}),
        }
      }
      if (Object.keys(inv).length) yaSabido.set(String(r.id), inv)
    }
  }

  const filas: {
    inspeccion_id: string; recurso_id: string | null; orden: number
    inventario?: any
  }[] = sinInventario
    ? Array.from({ length: renglonesEnBlanco }, (_, i) => ({
      inspeccion_id: (ins as any).id, recurso_id: null, orden: i,
    }))
    : recursoIds.map((rid, i) => ({
      inspeccion_id: (ins as any).id, recurso_id: rid, orden: i,
      ...(yaSabido.has(rid) ? { inventario: yaSabido.get(rid) } : {}),
    }))
  const { error: errItems } = await supabase.from('inspeccion_items').insert(filas)
  if (errItems) {
    // Una inspección sin elementos no sirve para nada y estorba en la lista.
    await supabase.from('inspecciones').delete().eq('id', (ins as any).id)
    return NextResponse.json({ error: errItems.message }, { status: 500 })
  }

  const completa = await armar(companyId, (ins as any).id)
  return NextResponse.json({ inspeccion: completa, elementos: recursoIds.length })
}

/**
 * Devuelve al recurso lo que se corrigió en la inspección.
 *
 * Lo que se vio en campo es lo cierto: si el botiquín tenía ocho gasas y no
 * veinte, o una fecha distinta de la anotada, esa pasa a ser la del recurso.
 * Así la próxima inspección arranca con lo último que se vio y nadie tiene
 * que acordarse de actualizar dos sitios.
 *
 * Solo viaja la cantidad y el vencimiento. Si el insumo estaba bueno o malo
 * es de esa inspección, no del inventario.
 */
async function alRecurso(
  companyId: string, itemId: string, inventario: any,
): Promise<void> {
  if (!inventario || typeof inventario !== 'object') return
  const { data: item } = await supabase.from('inspeccion_items')
    .select('recurso_id').eq('id', itemId).maybeSingle()
  const recursoId = (item as any)?.recurso_id
  if (!recursoId) return

  const { data: recurso } = await supabase.from('recursos')
    .select('datos').eq('id', recursoId).eq('company_id', companyId).maybeSingle()
  if (!recurso) return

  const antes = ((recurso as any)?.datos?.insumos ?? {}) as Record<string, any>
  const ahora: Record<string, any> = { ...antes }
  let cambio = false
  for (const [k, v] of Object.entries(inventario as Record<string, any>)) {
    const cantidad = (v as any)?.cantidad
    const vence = String((v as any)?.vence ?? '').trim()
    const nuevo = {
      ...(antes[k] ?? {}),
      ...(cantidad != null ? { cantidad: Number(cantidad) } : {}),
      ...(vence ? { vence } : {}),
    }
    if (JSON.stringify(nuevo) !== JSON.stringify(antes[k] ?? {})) {
      ahora[k] = nuevo; cambio = true
    }
  }
  if (!cambio) return

  await supabase.from('recursos')
    .update({ datos: { ...((recurso as any)?.datos ?? {}), insumos: ahora } })
    .eq('id', recursoId).eq('company_id', companyId)
}

/**
 * Guarda lo marcado, o cierra la inspección.
 *
 * Cerrar es lo que la vuelve un soporte del SG-SST, así que no se cierra a
 * medias: si falta un criterio por marcar, o hay un NC sin decir qué se
 * encontró, se dice exactamente qué falta y no se cierra.
 */
export async function PATCH(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const id = String(b?.id ?? '')
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: ins } = await supabase.from('inspecciones')
    .select('id, formato_id, estado').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!ins) return NextResponse.json({ error: 'esa inspección no existe' }, { status: 404 })

  const { data: formato } = await supabase.from('inspeccion_formatos')
    .select('grupos, cortes_f, cortes_h, criterios_nombrables, columnas_elemento, tipo_recurso')
    .eq('id', (ins as any).formato_id).maybeSingle()
  const criterios = criteriosDe({ grupos: (formato as any)?.grupos ?? [] })
  const idsDeCriterios = new Set(criterios.map(c => c.id))
  // Los que se anotan como inventario van por su propio camino.
  const idsDeInventario = new Set(criterios.filter(esInventario).map(c => c.id))

  // Qué puede llevar «notas», que no es solo lo que se anota en un criterio:
  // también el nombre que se le pone a una columna en blanco, lo que se
  // escribe en un formato que es formulario, y lo que se llena en la tabla
  // que cierra el formato. Sin esto, lo escrito se descartaba al guardar.
  const clavesDeNotas = new Set<string>(idsDeCriterios)
  {
    const F = formato as any
    if (F?.criterios_nombrables) {
      for (const id of idsDeCriterios) clavesDeNotas.add('titulo.' + id)
    }
    const enTabla = (clave: string, renglones: number, cols: any[]) => {
      for (let f = 0; f <= renglones; f++) {
        for (const col of cols ?? []) clavesDeNotas.add(`${clave}.${f}.${col?.clave}`)
      }
    }
    for (const sec of F?.cortes_h?.secciones ?? []) {
      for (const fila of sec?.filas ?? []) {
        if (fila?.clase === 'casillas') clavesDeNotas.add(String(fila.clave))
        else if (fila?.clase === 'campos') {
          for (const cp of fila.campos ?? []) clavesDeNotas.add(String(cp?.clave))
        } else if (fila?.clase === 'tabla') {
          enTabla(String(fila.clave), Number(fila.renglones) || 0, fila.columnas)
        }
      }
    }
    const TF = F?.cortes_f?.tablaFinal
    if (TF) enTabla(String(TF.id), Number(TF.renglones) || 0, TF.columnas)
  }

  // ── El encabezado ──────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cabeza: any = {}
  for (const campo of ['responsable_nombre', 'responsable_cargo',
                       'responsable_lugar', 'observaciones', 'hora', 'lugar']) {
    if (b?.[campo] !== undefined) cabeza[campo] = String(b[campo] ?? '').trim() || null
  }
  if (b?.fecha !== undefined && b.fecha) cabeza.fecha = String(b.fecha).slice(0, 10)
  if (b?.periodicidad !== undefined) cabeza.periodicidad = String(b.periodicidad)
  if (b?.firma !== undefined) cabeza.firma = b.firma ? String(b.firma) : null
  // La firma del responsable del lugar, que firma ahí mismo en el celular.
  // Va comprimida desde la pantalla; aquí solo se le pone un tope por si
  // llegara en crudo, para que una firma no se convierta en un archivo.
  if (b?.firma_responsable_lugar !== undefined) {
    const f = b.firma_responsable_lugar ? String(b.firma_responsable_lugar) : null
    if (f && f.length > 400_000) {
      return NextResponse.json(
        { error: 'La firma llegó demasiado pesada' }, { status: 400 })
    }
    cabeza.firma_responsable_lugar = f
  }
  if (b?.firma_id !== undefined) cabeza.firma_id = b.firma_id ? String(b.firma_id) : null
  if (Object.keys(cabeza).length) {
    await supabase.from('inspecciones').update(cabeza).eq('id', id)
  }

  // ── Lo marcado en cada elemento ────────────────────────────────────
  if (Array.isArray(b?.items)) {
    // Solo los items que de verdad son de esta inspección.
    const { data: mios } = await supabase.from('inspeccion_items')
      .select('id').eq('inspeccion_id', id)
    const validos = new Set((mios ?? []).map((i: any) => i.id))

    for (const it of b.items) {
      const itemId = String(it?.id ?? '')
      if (!validos.has(itemId)) continue
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cambios: any = {}
      if (it?.respuestas !== undefined) {
        cambios.respuestas = respuestasLimpias(it.respuestas, idsDeCriterios)
      }
      if (it?.grupos_na !== undefined) {
        // Solo bloques que de verdad son de este formato.
        const idsDeGrupos = new Set((formato?.grupos ?? []).map((g: any) => g.id))
        cambios.grupos_na = (Array.isArray(it.grupos_na) ? it.grupos_na : [])
          .map(String).filter((g: string) => idsDeGrupos.has(g))
      }
      if (it?.notas !== undefined) {
        // Solo lo que es de un criterio del formato, y como texto.
        const limpio: Record<string, string> = {}
        for (const [k, v] of Object.entries(it.notas ?? {})) {
          if (!clavesDeNotas.has(k)) continue
          const t = String(v ?? '').trim()
          if (t) limpio[k] = t.slice(0, 500)
        }
        cambios.notas = limpio
      }
      // Los datos del renglón, cuando no salen del inventario sino que se
      // escriben: la cédula, el nombre y la labor del trabajador en la hoja
      // de elementos de protección personal.
      if (it?.datos !== undefined) {
        const columnas = ((formato as any)?.columnas_elemento ?? [])
          .flatMap((b: any) => b?.columnas ?? [])
          .map((col: any) => String(col?.clave))
        const permitidas = new Set<string>(columnas)
        const limpio: Record<string, string> = {}
        for (const [k, v] of Object.entries(it.datos ?? {})) {
          if (!permitidas.has(k)) continue
          const t = String(v ?? '').trim()
          if (t) limpio[k] = t.slice(0, 200)
        }
        cambios.datos = limpio
      }
      if (it?.inventario !== undefined) {
        cambios.inventario = inventarioLimpio(it.inventario, idsDeInventario)
        // Y lo que se corrigió en campo vuelve al recurso: la fecha que se vio
        // en el botiquín es la buena, y así la próxima inspección arranca con
        // ella y no con la vieja. Solo la cantidad y el vencimiento; si está
        // bueno o malo es de esta inspección, no del inventario.
        await alRecurso(companyId ?? '', itemId, cambios.inventario)
      }
      if (it?.hallazgo !== undefined) {
        cambios.hallazgo = String(it.hallazgo ?? '').trim() || null
      }
      // Las fotos de evidencia ya no se guardan: pesan y llenan la
      // plataforma, igual que se decidió en la matriz. Lo que se vio se
      // escribe en el hallazgo. Las que ya estaban sí se pueden quitar.
      if (it?.foto !== undefined) cambios.foto = null
      if (Object.keys(cambios).length) {
        await supabase.from('inspeccion_items').update(cambios).eq('id', itemId)
      }
    }
  }

  // ── Cerrar, o volver a abrir ───────────────────────────────────────
  if (b?.cerrar === true) {
    const completa = await armar(companyId ?? '', id)
    const deLaHoja = criteriosDeLaHoja(
      formato as any, (completa as any)?.items ?? [])
    const faltas = loQueFalta((completa as any)?.items ?? [], deLaHoja)
    if (faltas.length) {
      return NextResponse.json({
        error: 'Todavía no se puede cerrar', faltas,
      }, { status: 400 })
    }
    await supabase.from('inspecciones')
      .update({ estado: 'cerrada', cerrada_at: new Date().toISOString() }).eq('id', id)
    // Lo que salió mal pasa a revisión (pestaña de hallazgos de inspecciones
    // de la Matriz de Mejoras); la matriz lo recibe al aprobarlo. Si falla, la inspección queda cerrada igual: no se
    // pierde el trabajo de campo por un tropiezo de la matriz.
    try {
      await pasarARevision(companyId ?? '', completa, criterios, user)
    } catch { /* se reintenta al volver a cerrar */ }
  } else if (b?.cerrar === false) {
    await supabase.from('inspecciones')
      .update({ estado: 'borrador', cerrada_at: null }).eq('id', id)
  }

  const completa = await armar(companyId ?? '', id)
  return NextResponse.json({ inspeccion: completa })
}


/**
 * Lo que la inspección encontró mal, a revisión antes de la Matriz.
 *
 * Cada criterio en no cumple llega como pendiente a la pestaña de hallazgos
 * de inspecciones de la Matriz de Mejoras. Ahí se revisa, se pueden unir los
 * que se parecen y se aprueba: solo entonces se crea el registro en la matriz
 * y el número queda en el elemento.
 *
 * El texto sale del criterio, y en los formatos donde el elemento tiene su
 * propio nombre (el FR25), del nombre que escribió el inspector en ese
 * elemento. Así no quedan hallazgos con «No cumple: .» vacío.
 *
 * No duplica: un criterio ya pendiente o ya en la matriz no se vuelve a
 * meter, y lo que dejó de ser no conforme sale de la revisión.
 */
async function pasarARevision(
  companyId: string, inspeccion: any, criterios: Criterio[], quien: any,
): Promise<void> {
  const items = inspeccion?.items ?? []
  const porId = new Map(criterios.map(c => [c.id, c]))
  const fecha = String(inspeccion.fecha ?? new Date().toISOString()).slice(0, 10)

  const filas: Record<string, any>[] = []
  const vigentes = new Set<string>()
  for (const it of items) {
    for (const [critId, marca] of Object.entries(it.respuestas ?? {})) {
      if (marca !== 'NC') continue
      if (it.plan?.[critId]?.registro) continue      // ya está en la matriz
      const cr = porId.get(critId)
      if (!cr) continue

      vigentes.add(`${it.id}|${critId}`)
      const nota = String(it.notas?.[critId] ?? '').trim()
      const nombre = String(it.notas?.['titulo.' + critId] ?? '').trim()
        || cr.titulo.replace(/\.\s*$/, '').trim()
      const donde = [it.codigo, it.ubicacion].filter(Boolean).join(' - ')
      filas.push({
        company_id: companyId,
        inspeccion_id: inspeccion.id,
        inspeccion_item_id: it.id,
        criterio_id: critId,
        formato_codigo: inspeccion.formato?.codigo ?? null,
        consecutivo: inspeccion.consecutivo ?? null,
        tarea: inspeccion.formato?.nombre ?? 'Inspección',
        zona: donde || null,
        // Lo que pasó: la nota del requisito, o si no la hay, lo que el inspector
        // escribió en «Qué se encontró» del elemento.
        descripcion: textoHallazgo(
          nombre || ('elemento sin nombre' + (donde ? ' en ' + donde : '')), nota, it.hallazgo),
        responsable: inspeccion.responsable_lugar || null,
        fecha,
      })
    }
  }
  if (filas.length) {
    await supabase.from('inspeccion_hallazgos')
      .upsert(filas, { onConflict: 'inspeccion_item_id,criterio_id', ignoreDuplicates: true })
  }

  // Lo que ya no es no conforme y sigue sin revisar sale de la lista.
  const { data: pendientes } = await supabase.from('inspeccion_hallazgos')
    .select('id, inspeccion_item_id, criterio_id')
    .eq('inspeccion_id', inspeccion.id).eq('estado', 'pendiente')
  const sobran = (pendientes ?? [])
    .filter((p: any) => !vigentes.has(`${p.inspeccion_item_id}|${p.criterio_id}`))
    .map((p: any) => p.id)
  if (sobran.length) {
    await supabase.from('inspeccion_hallazgos').delete().in('id', sobran)
  }
}

/** Borra una inspección. Sus elementos se van con ella. */
export async function DELETE(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: ins } = await supabase.from('inspecciones')
    .select('consecutivo, estado').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!ins) return NextResponse.json({ error: 'esa inspección no existe' }, { status: 404 })

  const { error } = await supabase.from('inspecciones').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, consecutivo: (ins as any).consecutivo })
}
