import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { puedeUsuario, SALUD_ESCRIBIR } from '@/lib/permisos'

/**
 * La matriz de salud ocupacional de la empresa: los trabajadores activos, sus
 * exámenes, sus recomendaciones y las citas que ellos registraron. La pantalla
 * arma la matriz con esto; no se guarda nada aquí.
 *
 * Los datos de salud son solo para quien tenga el permiso: el superadministrador
 * los concede a mano, no vienen con el rol de administrador.
 */
export async function GET() {
  const { authorized, companyId, user } = await requierePermiso('sst.salud.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const [usuarios, examenes, recomendaciones, citas] = await Promise.all([
    supabase.from('users')
      .select('id, name, cedula, cargo, area, cargo_id')
      .eq('company_id', companyId).eq('role', 'worker').eq('active', true).is('retired_at', null)
      .order('name'),
    supabase.from('salud_examenes')
      .select('id, user_id, tipo, nombre, estado, fecha_realizado, vence, prestador, concepto, observacion, cargo, recomendaciones, accion, seguimiento')
      .eq('company_id', companyId)
      .order('fecha_realizado', { ascending: false, nullsFirst: false }),
    supabase.from('salud_recomendaciones')
      .select('id, user_id, examen_id, tipo, texto, fecha_emision, fecha_limite, estado, publicada_at, firmada_at, firmada_nombre, cumplida_at, seguimiento, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false }),
    supabase.from('salud_citas')
      .select('id, user_id, recomendacion_id, fecha, hora, lugar, motivo, estado, created_at')
      .eq('company_id', companyId)
      .order('fecha', { ascending: true }),
  ])
  const cargos = await supabase.from('salud_cargos')
    .select('id, nombre, periodicidad_meses, activo')
    .eq('company_id', companyId).order('orden')

  const prestadores = await supabase.from('salud_prestadores')
    .select('id, nombre, activo').eq('company_id', companyId).order('nombre')

  const error = usuarios.error || examenes.error || recomendaciones.error || citas.error || cargos.error || prestadores.error
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({
    cargos: cargos.data ?? [],
    prestadores: prestadores.data ?? [],
    trabajadores: usuarios.data ?? [],
    examenes: examenes.data ?? [],
    recomendaciones: recomendaciones.data ?? [],
    citas: citas.data ?? [],
    // Talento humano consulta el profesiograma por cargo; no administra la matriz.
    // Solo lectura: la vista de consulta por cargo es para quien no escribe nada de salud.
    consulta: !SALUD_ESCRIBIR.some(p => puedeUsuario(user, p)),
  })
}
