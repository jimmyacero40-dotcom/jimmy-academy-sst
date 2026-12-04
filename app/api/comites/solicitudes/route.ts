import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { mesDe, parecido, pesosDe, estaCerrado, type Registro } from '@/lib/matriz'
import { origenDeComite } from '@/lib/comites'

export const dynamic = 'force-dynamic'

/**
 * Lo que los comités proponen para la Matriz de Mejoras.
 *
 * Un comité no escribe en la matriz: propone. Lo que decide en su acta llega
 * aquí y SST revisa, igual que con los reportes de RePortal —y con el mismo
 * aviso de parecidos, porque el COPASST puede pedir lo mismo que ya reportó un
 * trabajador el mes pasado—.
 *
 * De la revisión salen tres caminos: abrir un hallazgo nuevo, sumarlo a uno
 * que ya está abierto, o devolverlo diciendo por qué. En los tres casos el
 * resultado vuelve al acta, a la columna «N° SEGUIMIENTO MT. MEJORAS» que el
 * formato AVC-FR46 ya traía.
 */

async function revisor() {
  const user = await getCurrentUser()
  if (!user) return null
  const puede = user.role === 'superadmin'
    || tienePermiso(user.role, (user as any).permissions, 'comites.administrar')
  return puede ? user : null
}

export async function GET() {
  const user = await revisor()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  /*
   * Solo lo de actas ya firmadas.
   *
   * Un acta en borrador todavía se está escribiendo y sus compromisos pueden
   * cambiar o desaparecer. Revisar eso sería revisar un borrador y abrir
   * hallazgos de algo que el comité no ha cerrado.
   */
  const { data: firmadas } = await supabase.from('comite_reuniones')
    .select('id, numero_acta, fecha, comite_id').eq('estado', 'firmada')
  const ids = (firmadas ?? []).map((r: any) => r.id)
  if (!ids.length) return NextResponse.json({ solicitudes: [], siguiente: 'R-01' })

  const { data: compromisos } = await supabase.from('comite_compromisos')
    .select('*').in('reunion_id', ids).eq('estado_solicitud', 'pendiente').order('created_at')

  const { data: comites } = await supabase.from('comites').select('id, nombre, tipo')
  const nombreComite = new Map((comites ?? []).map((c: any) => [c.id, c.nombre]))
  const tipoComite = new Map((comites ?? []).map((c: any) => [c.id, c.tipo]))
  const acta = new Map((firmadas ?? []).map((r: any) => [r.id, r]))

  let qr = supabase.from('matriz_registros')
    .select('numero, zona, tarea, descripcion, propuesta, origen, estado, responsable')
  if (companyId) qr = qr.eq('company_id', companyId)
  const { data: registros } = await qr

  const numeros = (registros ?? [])
    .map((r: any) => Number(String(r.numero).replace(/\D/g, ''))).filter(Number.isFinite)
  const siguiente = `R-${String((numeros.length ? Math.max(...numeros) : 0) + 1).padStart(2, '0')}`
  const pesos = pesosDe((registros ?? []) as Registro[])

  const solicitudes = (compromisos ?? []).map((c: any) => {
    const r = acta.get(c.reunion_id)
    const comoRegistro = {
      descripcion: c.accion, propuesta: c.evidencia,
      tarea: null, zona: null, responsable: c.responsable,
      origen: origenDeComite(tipoComite.get(r?.comite_id ?? '')),
    } as Registro

    const parecidos = (registros ?? [])
      .filter((x: any) => !estaCerrado(x.estado))
      .map((x: any) => ({ registro: x, puntaje: Math.round(parecido(comoRegistro, x as Registro, pesos) * 100) }))
      .filter((x: any) => x.puntaje >= 12)
      .sort((a: any, b: any) => b.puntaje - a.puntaje)
      .slice(0, 3)
      .map((x: any) => ({
        numero: x.registro.numero, puntaje: x.puntaje,
        descripcion: x.registro.descripcion, zona: x.registro.zona,
        estado: x.registro.estado, responsable: x.registro.responsable,
      }))

    return {
      ...c,
      acta: r?.numero_acta ?? null,
      fecha_acta: r?.fecha ?? null,
      comite: r ? nombreComite.get(r.comite_id) ?? null : null,
      parecidos,
    }
  })

  return NextResponse.json({ solicitudes, siguiente })
}

/**
 * La decisión de SST sobre un compromiso del comité.
 *
 * Lo que se decida queda escrito en el compromiso, con quién lo revisó y
 * cuándo: un número que aparece en un acta sin saber quién lo autorizó no
 * sirve de evidencia.
 */
export async function PATCH(req: NextRequest) {
  const user = await revisor()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const id = String(b.id ?? '')
  if (!id) return NextResponse.json({ error: 'Falta la solicitud' }, { status: 400 })

  const { data: c } = await supabase.from('comite_compromisos')
    /*
     * Se nombra la llave a propósito.
     *
     * El compromiso apunta dos veces a `comite_reuniones`: por el acta donde
     * nació y por el acta donde se informó su cierre. Sin decir cuál de las
     * dos, PostgREST no adivina y rechaza la consulta.
     */
    .select('*, comite_reuniones!comite_compromisos_reunion_id_fkey(numero_acta, fecha, comite_id)')
    .eq('id', id).maybeSingle()
  if (!c) return NextResponse.json({ error: 'Esa solicitud no existe' }, { status: 404 })
  if (c.estado_solicitud !== 'pendiente') {
    return NextResponse.json({ error: 'Esa solicitud ya se revisó' }, { status: 409 })
  }

  const r: any = (c as any).comite_reuniones
  const { data: comite } = await supabase.from('comites')
    .select('tipo').eq('id', r?.comite_id ?? '').maybeSingle()
  const sello = {
    revisado_por: user.id,
    revisado_por_nombre: user.name ?? null,
    revisado_at: new Date().toISOString(),
  }

  // ── Devolverlo ──
  if (b.decision === 'rechazar') {
    const motivo = String(b.motivo ?? '').trim()
    if (!motivo) return NextResponse.json({ error: 'Escriba por qué no se pasa' }, { status: 400 })
    await supabase.from('comite_compromisos')
      .update({ ...sello, estado_solicitud: 'rechazado', motivo_rechazo: motivo }).eq('id', id)
    return NextResponse.json({ ok: true })
  }

  // ── Sumarlo a un hallazgo que ya está abierto ──
  if (b.decision === 'adjuntar') {
    const numero = String(b.numero ?? '').toUpperCase()
    if (!numero) return NextResponse.json({ error: 'Falta el número del hallazgo' }, { status: 400 })

    let qh = supabase.from('matriz_registros').select('numero, observaciones').eq('numero', numero)
    if (companyId) qh = qh.eq('company_id', companyId)
    const { data: h } = await qh.maybeSingle()
    if (!h) return NextResponse.json({ error: `No existe ${numero}` }, { status: 404 })

    const linea = `Acta ${r?.numero_acta ?? ''} del ${String(r?.fecha ?? '').slice(0, 10)}: ${c.accion}`
      .replace(/\s+/g, ' ').trim()
    let qu = supabase.from('matriz_registros').update({
      observaciones: [h.observaciones, linea].filter(Boolean).join('\n'),
      movido_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      editado_por_nombre: user.name ?? null,
      editado_at: new Date().toISOString(),
    }).eq('numero', numero)
    if (companyId) qu = qu.eq('company_id', companyId)
    await qu

    await supabase.from('comite_compromisos')
      .update({ ...sello, estado_solicitud: 'adjuntado', matriz_numero: numero }).eq('id', id)
    return NextResponse.json({ ok: true, numero })
  }

  // ── Abrirlo como hallazgo nuevo ──
  const numero = String(b.numero ?? '').toUpperCase()
  if (!numero) return NextResponse.json({ error: 'Falta el número del hallazgo' }, { status: 400 })

  const hoy = new Date().toISOString().slice(0, 10)
  const fecha = String(r?.fecha ?? hoy).slice(0, 10)
  const { error } = await supabase.from('matriz_registros').insert({
    company_id: companyId,
    numero,
    mes: mesDe(fecha),
    fecha,
    zona: null,
    tarea: r?.numero_acta ? `ACTA ${r.numero_acta}` : null,
    descripcion: c.accion,
    origen: origenDeComite(comite?.tipo),
    tipo_accion: 'MEJORA',
    propuesta: c.evidencia,
    foto_antes: 'Fotografía en el registro de Excel',
    prioridad: 'MEDIA',
    fecha_solicitud: fecha,
    responsable: c.responsable,
    fecha_compromiso: c.fecha_compromiso,
    estado: 'ABIERTA',
    observaciones: `Viene del ${r?.numero_acta ?? 'acta del comité'}.`,
    origen_dato: 'plataforma',
    editado_por_nombre: user.name ?? null,
    editado_at: new Date().toISOString(),
    movido_at: new Date().toISOString(),
  })
  if (error) {
    const repetido = /duplicate key/i.test(error.message)
    return NextResponse.json({
      error: repetido ? `Ya existe un registro ${numero}` : error.message,
    }, { status: repetido ? 409 : 500 })
  }

  await supabase.from('comite_compromisos')
    .update({ ...sello, estado_solicitud: 'aprobado', matriz_numero: numero }).eq('id', id)
  return NextResponse.json({ ok: true, numero })
}
