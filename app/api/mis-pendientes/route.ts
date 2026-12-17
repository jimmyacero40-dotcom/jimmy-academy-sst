import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'
import { estaCompleta } from '@/lib/peligros'

export const dynamic = 'force-dynamic'

/**
 * Lo que le falta por hacer al trabajador, contado para el menú.
 *
 * Va todo en una sola consulta y no una por módulo: son cuatro números que se
 * piden juntos en cada carga, y cuatro llamadas desde la barra lateral es
 * gastar cuatro veces lo mismo.
 *
 * Solo se cuenta lo que la persona puede atender hoy. Una ronda cerrada o una
 * participación de un periodo que ya cerró no son pendientes suyos: ponerle el
 * número encima sería mandarlo a una pantalla donde no puede hacer nada.
 */

/** ¿La ronda de la capacitación sigue admitiendo respuesta? */
function rondaAbierta(p: any): boolean {
  if (!p) return true
  if (p.estado === 'cancelada' || p.estado === 'cerrada') return false
  const hoy = new Date().toISOString().slice(0, 10)
  if (p.end_date && hoy > String(p.end_date).slice(0, 10)) return false
  return true
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const periodo = new Date().getFullYear()

  const [formacion, entregas, participacion, modulos, periodoFila] = await Promise.all([
    // ── SSTudio: capacitaciones asignadas que todavía no ha hecho ──
    supabase.from('enrollments')
      .select('id, status, plan_items(estado, end_date)').eq('user_id', user.id),

    // ── Entregas: lo que le entregaron y no ha confirmado ──
    supabase.from('entregas')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).is('confirmado_at', null),

    // ── Tú Cuentas: su participación anual ──
    supabase.from('hazard_participations')
      .select('*').eq('user_id', user.id).eq('periodo', periodo).maybeSingle(),

    // ── Tú Cuentas: los módulos abiertos que le tocan ──
    supabase.from('modulos').select('id, dirigido_a, dirigido_valor, estado, abre, cierra')
      .eq('company_id', user.company_id).eq('estado', 'abierto'),

    supabase.from('participacion_periodos')
      .select('estado, abre, cierra').eq('company_id', user.company_id)
      .eq('periodo', periodo).maybeSingle(),
  ])

  const sstudio = (formacion.data ?? [])
    .filter((e: any) => e.status !== 'completed' && rondaAbierta(e.plan_items)).length

  /*
   * La participación cuenta como pendiente si el periodo está abierto y
   * todavía no la terminó. Sin fila se considera abierto, igual que en el
   * módulo: así los años que ya existían se comportan como antes.
   */
  const hoy = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const p = periodoFila.data
  const periodoAbierto = (p?.estado ?? 'abierto') === 'abierto'
    && !(p?.abre && hoy < p.abre) && !(p?.cierra && hoy > p.cierra)
  const faltaParticipacion = periodoAbierto
    && !(participacion.data && estaCompleta(participacion.data as any))

  // Los módulos dirigidos a esta persona, que no haya respondido.
  const { data: perfil } = await supabase.from('worker_profiles')
    .select('centro_trabajo, cargo_confirmado, area_confirmada')
    .eq('user_id', user.id).maybeSingle()

  const suyos = (modulos.data ?? []).filter((m: any) => {
    if (m.abre && hoy < String(m.abre).slice(0, 10)) return false
    if (m.cierra && hoy > String(m.cierra).slice(0, 10)) return false
    if (m.dirigido_a === 'todos') return true
    const valor = (m.dirigido_valor ?? '').trim().toUpperCase()
    if (!valor) return true
    const propio = m.dirigido_a === 'area' ? (perfil?.area_confirmada || (user as any).area)
      : m.dirigido_a === 'cargo' ? (perfil?.cargo_confirmado || (user as any).cargo)
        : perfil?.centro_trabajo
    return (propio ?? '').trim().toUpperCase() === valor
  })

  const { data: respondidos } = suyos.length
    ? await supabase.from('modulo_respuestas')
        .select('modulo_id, estado').eq('user_id', user.id)
        .in('modulo_id', suyos.map((m: any) => m.id))
    : { data: [] as any[] }
  // Un borrador no está respondido: sigue siendo algo que le falta terminar.
  const yaRespondio = new Set((respondidos ?? [])
    .filter((r: any) => r.estado === 'enviado')
    .map((r: any) => r.modulo_id))

  const tuCuentas = suyos.filter((m: any) => !yaRespondio.has(m.id)).length
    + (faltaParticipacion ? 1 : 0)

  // ── Mi Salud: recomendaciones médicas que SST le publicó y debe firmar ──
  const { count: saludPorFirmar } = await supabase.from('salud_recomendaciones')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).eq('estado', 'por_firmar')

  return NextResponse.json({
    sstudio,
    tu_cuentas: tuCuentas,
    entregas: entregas.count ?? 0,
    salud: saludPorFirmar ?? 0,
  })
}
