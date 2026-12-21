import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { puedeUsuario } from '@/lib/permisos'
import { TIPOS, ESTADOS, codigoSiguiente, tipoDe, limpiarInsumosBotiquin, limpiarPuntosReservorio } from '@/lib/recursos'
import { insumosDeBotiquin } from '@/lib/inspecciones'
import { anioEnCurso, filaDe, FILA_DE_TIPO, periodicidadDeFrecuencia } from '@/lib/matriz-inspecciones'
import { leerMatriz } from '@/lib/matriz-inspecciones-servidor'

export const dynamic = 'force-dynamic'

// Dar de baja un recurso es borrarlo del inventario para siempre.

const ID_TIPOS = TIPOS.map(t => t.id) as string[]
const ID_ESTADOS = ESTADOS.map(e => e.id) as string[]

/**
 * La periodicidad de cada tipo de recurso sale de la matriz de inspecciones
 * del año en curso. Es una sola fecha: si se cambia en la matriz, cambia aquí.
 * Los tipos que la matriz no programa no aparecen y conservan la suya.
 */
async function periodicidadesDelAnio(companyId: string): Promise<Map<string, string>> {
  const m = await leerMatriz(supabase, companyId, anioEnCurso())
  const porTipo = new Map<string, string>()
  for (const [tipo, n] of Object.entries(FILA_DE_TIPO)) {
    const p = periodicidadDeFrecuencia(filaDe(m.filas, n)?.frecuencia_id ?? null)
    if (p) porTipo.set(tipo, p)
  }
  return porTipo
}

/** Lo que de verdad entra a la base, filtrado contra el catálogo del tipo. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function datosLimpios(tipo: string, crudos: any): Record<string, any> {
  const def = tipoDe(tipo)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const limpio: Record<string, any> = {}
  for (const c of def.campos) {
    const v = crudos?.[c.clave]
    if (v === undefined || v === null || String(v).trim() === '') continue
    if (c.tipo === 'numero') {
      const n = Number(String(v).replace(',', '.'))
      if (!isNaN(n)) limpio[c.clave] = n
    } else if (c.tipo === 'opcion') {
      // Solo lo que está en la lista: un «agente» inventado hace que la
      // inspección no sepa qué fuego apaga ese extintor.
      const op = (c.opciones ?? []).find(o => o === String(v).trim())
      if (op) limpio[c.clave] = op
    } else {
      limpio[c.clave] = String(v).trim()
    }
  }
  // Los insumos del botiquín no son campos del tipo: se limpian aparte, si no se pierden al guardar.
  if (tipo === 'botiquin') {
    const insumos = limpiarInsumosBotiquin(crudos?.insumos, insumosDeBotiquin().map(i => i.id))
    if (insumos) limpio.insumos = insumos
  }
  // Los puntos de emergencia del reservorio y su equipo, igual que los insumos del botiquín.
  if (tipo === 'reservorio') Object.assign(limpio, limpiarPuntosReservorio(crudos))
  return limpio
}

/**
 * El inventario de recursos de emergencia.
 *
 * Es el dueño del dato: extintores, botiquines y camillas se registran aquí
 * una sola vez, y las inspecciones los consumen. Registrarlos aparte en cada
 * módulo es garantizar que un día el inventario diga 40 extintores y las
 * inspecciones digan 39.
 */
export async function GET(req: Request) {
  const autorizacion = await requierePermiso('emergencias.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ recursos: [], sitios: [], fincas: [] })

  const q = new URL(req.url).searchParams
  const tipo = q.get('tipo') ?? ''
  const fincaId = q.get('finca') ?? ''

  let consulta = supabase.from('recursos')
    .select('id, sitio_id, codigo, tipo, ubicacion, estado, cantidad, vence_at, '
          + 'foto, datos, periodicidad, observaciones, created_at, updated_at')
    .eq('company_id', companyId)
  if (tipo && ID_TIPOS.includes(tipo)) consulta = consulta.eq('tipo', tipo)

  const [{ data: recursos }, { data: sitios }, { data: fincas }] = await Promise.all([
    consulta.order('codigo').limit(5000),
    supabase.from('sitios').select('id, nombre, finca_id, activo')
      .eq('company_id', companyId).order('nombre'),
    supabase.from('fincas').select('id, nombre, activa')
      .eq('company_id', companyId).order('nombre'),
  ])

  const sitioDe = new Map<string, any>()
  for (const s of sitios ?? []) sitioDe.set((s as any).id, s)
  const fincaDe = new Map<string, string>()
  for (const f of fincas ?? []) fincaDe.set((f as any).id, (f as any).nombre)

  const perTipo = await periodicidadesDelAnio(companyId)
  let lista = (recursos ?? []).map((r: any) => {
    const s = r.sitio_id ? sitioDe.get(r.sitio_id) : null
    return {
      ...r,
      periodicidad: perTipo.get(r.tipo) ?? r.periodicidad,
      sitio_nombre: s?.nombre ?? null,
      finca_id: s?.finca_id ?? null,
      finca_nombre: s?.finca_id ? fincaDe.get(s.finca_id) ?? null : null,
    }
  })
  // El filtro por finca se hace aquí: la finca del recurso sale de su sitio,
  // no está guardada en el recurso. Guardarla también sería tener el mismo
  // dato en dos lados, que es exactamente lo que se quiso evitar.
  if (fincaId) lista = lista.filter(r => r.finca_id === fincaId)

  return NextResponse.json({
    recursos: lista,
    sitios: sitios ?? [],
    fincas: fincas ?? [],
    puedeEditar: puedeUsuario(user, 'emergencias.editar'),
    puedeBorrar: puedeUsuario(user, 'emergencias.eliminar'),
  })
}

/**
 * Registra uno o varios recursos.
 *
 * Acepta `recursos: []` para el pegado desde Excel: así una ronda de 40
 * extintores entra en una sola llamada y, si uno falla, el que falló se dice
 * por su fila en vez de dejar al usuario adivinando.
 */
export async function POST(req: Request) {
  const autorizacion = await requierePermiso('emergencias.crear')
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

  const entrantes = Array.isArray(b?.recursos) ? b.recursos : [b]
  if (!entrantes.length) return NextResponse.json({ error: 'nada que guardar' }, { status: 400 })

  // Los códigos que ya existen, para generar el que sigue y para avisar de
  // los repetidos antes de que la base los rechace de a uno.
  const { data: usados } = await supabase.from('recursos')
    .select('codigo').eq('company_id', companyId).limit(10000)
  const perTipo = await periodicidadesDelAnio(companyId)
  const yaEstan = new Set((usados ?? []).map((r: any) => String(r.codigo).toUpperCase()))
  const codigosDeLaTanda = (usados ?? []).map((r: any) => String(r.codigo))

  const filas: any[] = []
  const problemas: { fila: number; error: string }[] = []

  entrantes.forEach((e: any, i: number) => {
    const tipo = String(e?.tipo ?? '').trim()
    if (!ID_TIPOS.includes(tipo)) {
      problemas.push({ fila: i + 1, error: 'Tipo de recurso desconocido' }); return
    }

    let codigo = String(e?.codigo ?? '').trim().toUpperCase()
    if (!codigo) {
      codigo = codigoSiguiente(tipo, codigosDeLaTanda)
      codigosDeLaTanda.push(codigo)
    }
    if (yaEstan.has(codigo)) {
      problemas.push({ fila: i + 1, error: `El código ${codigo} ya está en uso` }); return
    }
    yaEstan.add(codigo)

    const estado = ID_ESTADOS.includes(String(e?.estado)) ? String(e.estado) : 'activo'
    // La periodicidad no se escribe a mano: la pone la matriz de inspecciones.
    const periodicidad = perTipo.get(tipo) ?? tipoDe(tipo).periodicidadSugerida

    const cantidad = Math.max(1, parseInt(String(e?.cantidad ?? '1'), 10) || 1)

    filas.push({
      company_id: companyId,
      sitio_id: e?.sitio_id ? String(e.sitio_id) : null,
      codigo, tipo, estado, periodicidad, cantidad,
      ubicacion: e?.ubicacion ? String(e.ubicacion).trim() : null,
      vence_at: e?.vence_at ? String(e.vence_at).slice(0, 10) : null,
      foto: e?.foto ? String(e.foto) : null,
      datos: datosLimpios(tipo, e?.datos),
      observaciones: e?.observaciones ? String(e.observaciones).trim() : null,
      creado_por: user.id,
    })
  })

  if (!filas.length) {
    return NextResponse.json({ error: 'No se guardó nada', problemas }, { status: 400 })
  }

  const { data, error } = await supabase.from('recursos').insert(filas)
    .select('id, codigo, tipo, sitio_id')
  if (error) return NextResponse.json({ error: error.message, problemas }, { status: 500 })

  return NextResponse.json({ recursos: data ?? [], guardados: (data ?? []).length, problemas })
}

/** Cambia un recurso. */
export async function PATCH(req: Request) {
  const autorizacion = await requierePermiso('emergencias.editar')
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

  const { data: actual } = await supabase.from('recursos')
    .select('id, tipo, datos').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!actual) return NextResponse.json({ error: 'ese recurso no existe' }, { status: 404 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cambios: any = { updated_at: new Date().toISOString() }

  // El tipo sí se puede cambiar —alguien registró un extintor y era un
  // botiquín—, pero entonces sus campos propios ya no sirven: los del tipo
  // viejo no significan nada en el nuevo.
  const tipoFinal = ID_TIPOS.includes(String(b?.tipo))
    ? String(b.tipo) : String((actual as any).tipo)
  if (tipoFinal !== (actual as any).tipo) cambios.tipo = tipoFinal

  if (b?.codigo !== undefined) {
    const c = String(b.codigo).trim().toUpperCase()
    if (!c) return NextResponse.json({ error: 'El código no puede quedar vacío' }, { status: 400 })
    cambios.codigo = c
  }
  if (b?.sitio_id !== undefined) cambios.sitio_id = b.sitio_id ? String(b.sitio_id) : null
  if (b?.ubicacion !== undefined) cambios.ubicacion = String(b.ubicacion ?? '').trim() || null
  if (b?.observaciones !== undefined) cambios.observaciones = String(b.observaciones ?? '').trim() || null
  if (b?.foto !== undefined) cambios.foto = b.foto ? String(b.foto) : null
  if (b?.vence_at !== undefined) cambios.vence_at = b.vence_at ? String(b.vence_at).slice(0, 10) : null
  if (b?.cantidad !== undefined) {
    cambios.cantidad = Math.max(1, parseInt(String(b.cantidad), 10) || 1)
  }
  if (ID_ESTADOS.includes(String(b?.estado))) cambios.estado = String(b.estado)
  // La periodicidad la pone la matriz: si el tipo cambia, sigue la del tipo nuevo.
  if (cambios.tipo && companyId) {
    const p = (await periodicidadesDelAnio(companyId)).get(tipoFinal)
    if (p) cambios.periodicidad = p
  }
  if (b?.datos !== undefined || cambios.tipo) {
    const base = cambios.tipo ? {} : ((actual as any).datos ?? {})
    cambios.datos = datosLimpios(tipoFinal, { ...base, ...(b?.datos ?? {}) })
  }

  const { error } = await supabase.from('recursos').update(cambios).eq('id', id)
  if (error) {
    const repetido = error.code === '23505' || String(error.message).includes('duplicate')
    return NextResponse.json(
      { error: repetido ? 'Ese código ya está en uso por otro recurso' : error.message },
      { status: repetido ? 409 : 500 })
  }
  return NextResponse.json({ ok: true })
}

/**
 * Borra un recurso del inventario.
 *
 * Lo normal NO es borrar: es ponerlo en «Dado de baja», que lo saca de los
 * conteos y de las inspecciones pero conserva el histórico de lo que se le
 * revisó. Borrar es para limpiar pruebas y no tiene vuelta atrás.
 */
export async function DELETE(req: Request) {
  const autorizacion = await requierePermiso('emergencias.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: r } = await supabase.from('recursos')
    .select('id, codigo').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!r) return NextResponse.json({ error: 'ese recurso no existe' }, { status: 404 })

  const { error } = await supabase.from('recursos').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, codigo: (r as any).codigo })
}
