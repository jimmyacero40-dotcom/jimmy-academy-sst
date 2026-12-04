import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'

export const dynamic = 'force-dynamic'

/**
 * Las actas de los comités, en la estructura del AVC-FR46.
 *
 * La cuenta de un comité solo ve y escribe lo suyo. Quien administra el SG-SST
 * ve todos, menos los reservados de los que no haga parte: el comité de
 * convivencia trata casos con nombres y su reserva se respeta aquí, no solo
 * escondiendo un botón.
 */

async function quien() {
  const user = await getCurrentUser()
  if (!user) return null
  const puede = user.role === 'superadmin' || user.role === 'comite'
    || tienePermiso(user.role, (user as any).permissions, 'comites.ver')
  return puede ? user : null
}

/** Los comités que esta cuenta puede abrir. */
async function susComites(user: any, companyId: string | null) {
  let q = supabase.from('comites').select('*')
  if (companyId) q = q.eq('company_id', companyId)
  if (user.role === 'comite') q = q.eq('cuenta_id', user.id)
  const { data } = await q
  return data ?? []
}

/** El consecutivo del acta: COPASST-2026-001. */
async function siguienteNumero(comiteId: string, tipo: string, fecha: string) {
  const anio = String(fecha ?? '').slice(0, 4) || String(new Date().getFullYear())
  const prefijo = `${tipo.toUpperCase()}-${anio}-`
  const { data } = await supabase.from('comite_reuniones')
    .select('numero_acta').eq('comite_id', comiteId)
    .like('numero_acta', `${prefijo}%`)
    .order('numero_acta', { ascending: false }).limit(1)
  const ultimo = data?.[0]?.numero_acta
  const n = ultimo ? Number(String(ultimo).split('-').pop()) + 1 : 1
  return `${prefijo}${String(n).padStart(3, '0')}`
}

export async function GET(req: NextRequest) {
  const user = await quien()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const comites = await susComites(user, companyId)
  const ids = comites.map((c: any) => c.id)
  if (!ids.length) return NextResponse.json({ reuniones: [], comites: [] })

  const pedido = req.nextUrl.searchParams.get('comite')
  const filtrar = pedido && ids.includes(pedido) ? [pedido] : ids

  const { data: reuniones, error } = await supabase.from('comite_reuniones')
    .select('*').in('comite_id', filtrar).order('fecha', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const reunionIds = (reuniones ?? []).map((r: any) => r.id)
  const [{ data: asistentes }, { data: compromisos }] = await Promise.all([
    reunionIds.length
      ? supabase.from('comite_asistentes').select('*').in('reunion_id', reunionIds).order('orden')
      : Promise.resolve({ data: [] as any[] }),
    reunionIds.length
      ? supabase.from('comite_compromisos').select('*').in('reunion_id', reunionIds).order('orden')
      : Promise.resolve({ data: [] as any[] }),
  ])

  const salida = (reuniones ?? []).map((r: any) => ({
    ...r,
    asistentes: (asistentes ?? []).filter((a: any) => a.reunion_id === r.id),
    compromisos: (compromisos ?? []).filter((c: any) => c.reunion_id === r.id),
  }))

  /*
   * §4 del formato: los compromisos de las actas anteriores.
   *
   * No se vuelven a escribir: se arrastra el mismo registro, con su número de
   * la matriz, su responsable y su acta de origen. Si ya tiene número, el
   * estado sale del hallazgo, así que cuando SST lo cierra en la matriz aquí
   * aparece cerrado sin que el comité toque nada.
   *
   * Van todos y el filtro queda en `seArrastra`, que es el mismo que usa la
   * pantalla y el PDF: cada acta necesita un corte distinto —la que informó un
   * cierre lo sigue mostrando— y tener dos criterios los haría discrepar.
   */
  const numeros = [...new Set((compromisos ?? [])
    .map((c: any) => c.matriz_numero).filter(Boolean))] as string[]
  const { data: hallazgos } = numeros.length
    ? await supabase.from('matriz_registros')
        .select('numero, estado, responsable, fecha_compromiso, fecha_ejecucion, evidencia_cierre')
        .in('numero', numeros)
    : { data: [] as any[] }
  const hallazgo = new Map((hallazgos ?? []).map((h: any) => [h.numero, h]))

  const pendientes = (compromisos ?? []).map((c: any) => {
    const h = c.matriz_numero ? hallazgo.get(c.matriz_numero) : null
    const dueno = (reuniones ?? []).find((r: any) => r.id === c.reunion_id)
    return {
      ...c,
      comite_id: dueno?.comite_id ?? null,
      acta: dueno?.numero_acta ?? null,
      fecha_acta: dueno?.fecha ?? null,
      estado_hallazgo: h?.estado ?? null,
      responsable_hallazgo: h?.responsable ?? null,
      fecha_cierre_hallazgo: h?.fecha_ejecucion ?? null,
    }
  })

  return NextResponse.json({ reuniones: salida, comites, pendientes })
}

/** Abrir el acta de una reunión. Los asistentes se copian del comité. */
export async function POST(req: NextRequest) {
  const user = await quien()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const comites = await susComites(user, companyId)
  const comite = comites.find((c: any) => c.id === b.comite_id)
  if (!comite) return NextResponse.json({ error: 'Ese comité no es suyo' }, { status: 403 })

  const fecha = String(b.fecha ?? new Date().toISOString().slice(0, 10))
  const numero = await siguienteNumero(comite.id, comite.tipo, fecha)

  const { data: reunion, error } = await supabase.from('comite_reuniones').insert({
    company_id: companyId,
    comite_id: comite.id,
    numero_acta: numero,
    tipo_reunion: b.tipo_reunion === 'extraordinaria' ? 'extraordinaria' : 'ordinaria',
    fecha,
    lugar: String(b.lugar ?? '').trim() || null,
    hora_inicio: b.hora_inicio || null,
    creada_por: user.id,
    creada_por_nombre: user.name ?? null,
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  /*
   * Los asistentes se copian al abrir el acta, no se leen después.
   *
   * Si alguien se retira del comité el mes entrante, el acta de hoy tiene que
   * seguir diciendo quién estuvo hoy y con qué cargo. Un acta que cambia sola
   * cuando cambia el grupo no sirve como registro.
   */
  if (comite.group_id) {
    const { data: miembros } = await supabase.from('user_groups')
      .select('user_id, rol_comite, condicion_comite').eq('group_id', comite.group_id)
    const ids = (miembros ?? []).map((m: any) => m.user_id)
    const { data: personas } = ids.length
      ? await supabase.from('users').select('id, name, cedula, cargo').in('id', ids)
      : { data: [] as any[] }
    const p = new Map((personas ?? []).map((x: any) => [x.id, x]))

    // Si nadie marcó principal o suplente, cuentan todos: es lo mismo que hace
    // el cálculo del quórum, y así el acta no se contradice con la pantalla.
    const hayMarcas = (miembros ?? []).some((m: any) => m.condicion_comite)

    const filas = (miembros ?? []).map((m: any, i: number) => ({
      reunion_id: reunion.id,
      user_id: m.user_id,
      nombre: p.get(m.user_id)?.name ?? 'Sin nombre',
      cedula: p.get(m.user_id)?.cedula ?? null,
      cargo: p.get(m.user_id)?.cargo ?? null,
      rol_comite: m.rol_comite ?? null,
      es_invitado: false,
      cuenta_quorum: hayMarcas ? m.condicion_comite === 'principal' : true,
      /*
       * Los suplentes arrancan sin asistir.
       *
       * Van cuando falta su principal, no siempre. Marcarlos a todos daría
       * una asistencia falsa y un quórum inflado; dejarlos fuera de la lista
       * obligaría a escribirlos a mano el día que sí van.
       */
      asistio: hayMarcas ? m.condicion_comite !== 'suplente' : true,
      orden: i,
    }))
    if (filas.length) await supabase.from('comite_asistentes').insert(filas)
  }

  return NextResponse.json(reunion, { status: 201 })
}
