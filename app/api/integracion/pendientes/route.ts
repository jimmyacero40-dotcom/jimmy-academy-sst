import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { autorizadoIntegracion } from '@/lib/integracion'

export const dynamic = 'force-dynamic'

// Gestión consulta las mejoras ABIERTAS / EN PROCESO de la Matriz de un contratista
// (por NIT) para que el inspector pueda vincularlas a una nueva inspección sin duplicar.
// NO se pueden cerrar desde aquí: esto es solo lectura.
export async function GET(req: Request) {
  if (!autorizadoIntegracion(req)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const nit = (searchParams.get('nit') || '').trim()
  if (!nit) return NextResponse.json({ pendientes: [] })

  const { data: company } = await supabase.from('companies').select('id, name').eq('nit', nit).maybeSingle()
  if (!company) return NextResponse.json({ pendientes: [], empresa: null })

  const { data: regs } = await supabase
    .from('matriz_registros')
    .select('id, numero, fecha, zona, descripcion, propuesta, estado, origen, integracion_external_id')
    .eq('company_id', company.id)
    .in('estado', ['ABIERTA', 'EN PROCESO'])
    .order('numero', { ascending: true })

  const pendientes = (regs ?? []).map(r => ({
    matriz_registro_id: r.id,
    numero: r.numero,
    fecha: r.fecha ?? null,
    zona: r.zona ?? null,
    descripcion: r.descripcion ?? null,
    propuesta: r.propuesta ?? null,
    estado: r.estado,
    origen: r.origen ?? null,
    external_id: r.integracion_external_id ?? null,
  }))

  return NextResponse.json({ empresa: company.name, pendientes })
}
