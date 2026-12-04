import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { origenDeComite } from '@/lib/comites'

export const dynamic = 'force-dynamic'

/**
 * Lo del comité dentro de la Matriz de Mejoras.
 *
 * El comité ve los hallazgos que nacieron de sus actividades —los que SST le
 * aprobó— y puede escribir qué se ha hecho. Nada más: no cambia el estado, ni
 * el responsable, ni las fechas, y el cierre lo hace SST. Si el comité pudiera
 * cerrar lo suyo, la revisión de SST no serviría de nada y un hallazgo podría
 * darse por resuelto sin que nadie lo verificara.
 *
 * Que vea aquí lo aprobado es justamente lo que le dice que su acta sirvió de
 * algo: el compromiso dejó de ser un renglón del acta y es un hallazgo con
 * número.
 */

/** Los comités de esta cuenta, y el origen con el que entran sus hallazgos. */
async function comitesDeLaCuenta(user: any) {
  if (user.role === 'comite') {
    const { data } = await supabase.from('comites')
      .select('id, nombre, tipo').eq('cuenta_id', user.id)
    return data ?? []
  }
  // Un integrante entra por su grupo en Personal.
  const { data: grupos } = await supabase.from('user_groups')
    .select('group_id').eq('user_id', user.id)
  const ids = (grupos ?? []).map((g: any) => g.group_id)
  if (!ids.length) return []
  const { data } = await supabase.from('comites')
    .select('id, nombre, tipo').in('group_id', ids)
  return data ?? []
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const comites = await comitesDeLaCuenta(user)
  if (!comites.length) return NextResponse.json({ registros: [], comites: [] })

  const origenes = [...new Set(comites.map((c: any) => origenDeComite(c.tipo)))]

  const { data: registros } = await supabase.from('matriz_registros')
    .select('id, numero, fecha, zona, tarea, descripcion, origen, propuesta, prioridad, '
      + 'responsable, fecha_compromiso, fecha_ejecucion, estado, observaciones, evidencia_cierre')
    .in('origen', origenes)
    .order('numero')

  /*
   * Y los que vienen de sus propias actas, aunque SST los haya dejado con
   * otro origen o se los haya sumado a un hallazgo que ya estaba abierto.
   */
  const { data: actas } = await supabase.from('comite_reuniones')
    .select('id, numero_acta').in('comite_id', comites.map((c: any) => c.id))
  const actaDe = new Map((actas ?? []).map((a: any) => [a.id, a.numero_acta]))
  const { data: compromisos } = (actas ?? []).length
    ? await supabase.from('comite_compromisos')
        .select('reunion_id, accion, matriz_numero')
        .in('reunion_id', (actas ?? []).map((a: any) => a.id))
        .not('matriz_numero', 'is', null)
    : { data: [] as any[] }

  const suyos = [...new Set((compromisos ?? []).map((c: any) => c.matriz_numero))]
    .filter(n => !(registros ?? []).some((r: any) => r.numero === n))
  const { data: extra } = suyos.length
    ? await supabase.from('matriz_registros')
        .select('id, numero, fecha, zona, tarea, descripcion, origen, propuesta, prioridad, '
          + 'responsable, fecha_compromiso, fecha_ejecucion, estado, observaciones, evidencia_cierre')
        .in('numero', suyos)
    : { data: [] as any[] }

  const deDondeViene = new Map<string, string>()
  for (const c of compromisos ?? []) {
    if (c.matriz_numero) deDondeViene.set(c.matriz_numero, actaDe.get(c.reunion_id) ?? '')
  }

  const todos = [...(registros ?? []), ...(extra ?? [])]
    .map((r: any) => ({ ...r, acta_origen: deDondeViene.get(r.numero) ?? null }))
    .sort((a, b) => Number(String(a.numero).replace(/\D/g, '')) - Number(String(b.numero).replace(/\D/g, '')))

  return NextResponse.json({ registros: todos, comites })
}

/**
 * El avance que escribe el comité.
 *
 * Se agrega al final de las observaciones, firmado con quién y cuándo. No se
 * reemplaza lo que haya: ahí puede estar escrito algo de SST, y borrárselo
 * sería perder el hilo de la gestión.
 */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  const numero = String(b.numero ?? '').toUpperCase()
  const avance = String(b.avance ?? '').trim()
  if (!numero || !avance) {
    return NextResponse.json({ error: 'Escriba el avance' }, { status: 400 })
  }

  const comites = await comitesDeLaCuenta(user)
  if (!comites.length) return NextResponse.json({ error: 'No pertenece a un comité' }, { status: 403 })

  const { data: r } = await supabase.from('matriz_registros')
    .select('numero, origen, estado, observaciones').eq('numero', numero).maybeSingle()
  if (!r) return NextResponse.json({ error: `No existe ${numero}` }, { status: 404 })

  // Que el hallazgo sea de los suyos: por origen, o porque salió de su acta.
  const origenes = comites.map((c: any) => origenDeComite(c.tipo))
  let suyo = origenes.includes(String(r.origen))
  if (!suyo) {
    const { data: actas } = await supabase.from('comite_reuniones')
      .select('id').in('comite_id', comites.map((c: any) => c.id))
    const { data: c } = (actas ?? []).length
      ? await supabase.from('comite_compromisos').select('id')
          .in('reunion_id', (actas ?? []).map((a: any) => a.id)).eq('matriz_numero', numero).limit(1)
      : { data: [] as any[] }
    suyo = !!(c ?? []).length
  }
  if (!suyo) return NextResponse.json({ error: 'Ese hallazgo no es de su comité' }, { status: 403 })

  if (r.estado === 'CERRADA' || r.estado === 'NO VIABLE') {
    return NextResponse.json({
      error: 'Ese hallazgo ya lo cerró SST. Si hay algo nuevo, se lleva como un asunto nuevo del comité.',
    }, { status: 409 })
  }

  const hoy = new Date().toLocaleDateString('es-CO')
  const linea = `[${hoy} · ${user.name ?? 'comité'}] ${avance}`
  const { error } = await supabase.from('matriz_registros').update({
    observaciones: [r.observaciones, linea].filter(Boolean).join('\n'),
    movido_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('numero', numero)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
