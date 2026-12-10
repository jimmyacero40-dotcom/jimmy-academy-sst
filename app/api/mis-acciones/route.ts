import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { estadoReporteDesdeHallazgo } from '@/lib/seguimiento-reporte'
import {
  indicadores, puedeFijarFecha, hoy,
  type CambioDeFecha, type Derivacion,
} from '@/lib/gestion-tareas'
import { tienePermiso as puede } from '@/lib/permisos'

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
  fecha_ejecucion, evidencia_cierre, estado, observaciones, movido_at,
  compromiso_cambios, compromiso_historial, derivaciones`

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

  // A quién se le puede derivar: las cuentas reales de la empresa que
  // gestionan tareas, menos ella misma. La lista va aquí y no en una ruta
  // aparte porque quien gestiona no tiene el permiso que pide aquella, y
  // darle ese permiso para ver una lista sería abrirle el módulo entero.
  const { data: cuentas } = await supabase.from('users')
    .select('id, name, cargo, role, permissions')
    .eq('company_id', (user as any).company_id).eq('active', true)
    .is('retired_at', null)
    .in('role', ['superadmin', 'admin', 'responsable'])
    .order('name')
  const aQuienDerivar = (cuentas ?? [])
    .filter((u: any) => u.id !== user.id)
    .filter((u: any) => puede(u.role, u.permissions, 'sst.reportes.gestionar')
      || puede(u.role, u.permissions, 'sst.reportes.responder'))
    .map((u: any) => ({ id: u.id, nombre: u.name, cargo: u.cargo ?? null }))

  const acciones = (data ?? []).map((r: any) => ({
    ...r,
    reportes: (deNumero.get(r.numero) ?? []).filter(Boolean),
    // La regla de la fecha se resuelve aquí y no en la pantalla: así no
    // ofrece un botón que el servidor después rechaza.
    fecha_editable: puedeFijarFecha(r),
  }))

  return NextResponse.json({
    acciones,
    indicadores: indicadores(data ?? []),
    aQuienDerivar,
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
  const accion = String(b.accion ?? 'registrar')
  if (!numero) return NextResponse.json({ error: 'Falta la acción' }, { status: 400 })

  const nombre = (user.name ?? '').trim().toUpperCase()
  // La lista de campos partida en dos líneas deja a Supabase sin poder
  // deducir el tipo de la fila, así que se nombra aquí.
  const { data: fila } = await supabase.from('matriz_registros')
    .select('numero, estado, observaciones, responsable, responsable_id, '
      + 'fecha_compromiso, compromiso_cambios, compromiso_historial, derivaciones')
    .eq('numero', numero).maybeSingle()
  if (!fila) return NextResponse.json({ error: 'Esa acción no existe' }, { status: 404 })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const actual = fila as any

  const esSuyo = actual.responsable_id === user.id
    || (actual.responsable ?? '').trim().toUpperCase() === nombre
  if (!esSuyo) return NextResponse.json({ error: 'Esa acción no es suya' }, { status: 403 })
  if (actual.estado === 'CERRADA') {
    return NextResponse.json({
      error: 'Ese hallazgo ya lo cerró SST. Si falta algo, avísele al profesional de SST.',
    }, { status: 409 })
  }

  const ahoraISO = new Date().toISOString()

  // ── Comprometerse con una fecha ──────────────────────────────────────
  if (accion === 'fecha') {
    const fecha = String(b.fecha_compromiso ?? '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return NextResponse.json({ error: 'Escoja una fecha' }, { status: 400 })
    }
    if (fecha < hoy()) {
      return NextResponse.json({
        error: 'Esa fecha ya pasó. Comprométase con una fecha de hoy en adelante.',
      }, { status: 400 })
    }

    const permiso = puedeFijarFecha(actual)
    if (!permiso.puede) {
      return NextResponse.json({ error: permiso.porque }, { status: 409 })
    }
    const motivo = String(b.motivo ?? '').trim()
    // Ponerla la primera vez no pide explicación; moverla sí. Una fecha que
    // se corre sin decir por qué no le sirve a nadie después.
    if (!permiso.esPrimera && !motivo) {
      return NextResponse.json({
        error: 'Diga por qué se mueve la fecha. Es el único cambio que puede hacer.',
      }, { status: 400 })
    }

    const renglon: CambioDeFecha = {
      fecha, anterior: actual.fecha_compromiso ?? null,
      por: user.name ?? 'Responsable', por_id: user.id,
      at: ahoraISO, motivo: motivo || null,
    }
    const { error: e1 } = await supabase.from('matriz_registros').update({
      fecha_compromiso: fecha,
      // Ponerla no gasta el cambio; moverla sí.
      compromiso_cambios: (actual.compromiso_cambios ?? 0) + (permiso.esPrimera ? 0 : 1),
      compromiso_historial: [...((actual.compromiso_historial as any[]) ?? []), renglon],
      updated_at: ahoraISO,
      editado_por_nombre: user.name ?? null,
      editado_at: ahoraISO,
    }).eq('numero', numero)
    if (e1) return NextResponse.json({ error: e1.message }, { status: 500 })
    return NextResponse.json({ ok: true, quedanCambios: permiso.esPrimera })
  }

  // ── Derivar al que sí le corresponde ────────────────────────────────
  if (accion === 'derivar') {
    const aId = String(b.a_id ?? '')
    const motivo = String(b.motivo ?? '').trim()
    if (!aId) return NextResponse.json({ error: 'Escoja a quién se le deriva' }, { status: 400 })
    if (aId === user.id) {
      return NextResponse.json({ error: 'Esa tarea ya es suya' }, { status: 400 })
    }
    if (!motivo) {
      return NextResponse.json({
        error: 'Diga por qué no le corresponde. Quien la reciba necesita saberlo.',
      }, { status: 400 })
    }

    // El destinatario tiene que ser una cuenta real que gestione tareas: una
    // tarea derivada a quien no puede atenderla desaparece sin cerrarse.
    const { data: dest } = await supabase.from('users')
      .select('id, name, role, permissions, company_id, active, retired_at')
      .eq('id', aId).maybeSingle()
    const sirve = dest && dest.active && !dest.retired_at
      && dest.company_id === (user as any).company_id
      && (puede(dest.role, (dest as any).permissions, 'sst.reportes.gestionar')
        || puede(dest.role, (dest as any).permissions, 'sst.reportes.responder'))
    if (!sirve) {
      return NextResponse.json({
        error: 'Esa cuenta no puede recibir tareas',
      }, { status: 400 })
    }

    const paso: Derivacion = {
      de: user.name ?? 'Responsable', a: dest!.name ?? '', a_id: dest!.id,
      por_id: user.id, at: ahoraISO, motivo,
    }
    const linea = `${new Date().toLocaleDateString('es-CO')} · `
      + `${user.name ?? 'Responsable'} derivó a ${dest!.name}: ${motivo}`
    const { error: e2 } = await supabase.from('matriz_registros').update({
      responsable_id: dest!.id,
      responsable: dest!.name ?? null,
      derivaciones: [...((actual.derivaciones as any[]) ?? []), paso],
      observaciones: [actual.observaciones, linea].filter(Boolean).join('\n'),
      updated_at: ahoraISO,
      editado_por_nombre: user.name ?? null,
      editado_at: ahoraISO,
    }).eq('numero', numero)
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 })
    return NextResponse.json({ ok: true, derivadaA: dest!.name })
  }

  // ── Dejar constancia de lo que se hizo ──────────────────────────────
  const texto = String(b.ejecucion_descripcion ?? b.gestion ?? '').trim()
  if (!texto) return NextResponse.json({ error: 'Escriba qué se hizo' }, { status: 400 })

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
