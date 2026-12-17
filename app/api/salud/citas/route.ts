import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { ESTADOS_CITA } from '@/lib/salud'

/**
 * SST ve las citas que registró cada trabajador y puede corregir su estado
 * (si asistió o no). La fecha, el lugar y el motivo los escribió el trabajador;
 * aquí no se cambian.
 */
export async function PATCH(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.cita.editar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la cita' }, { status: 400 })

  const b = await req.json().catch(() => ({}))
  if (!(b.estado in ESTADOS_CITA)) return NextResponse.json({ error: 'Estado no válido' }, { status: 400 })

  const { data, error } = await supabase.from('salud_citas')
    .update({ estado: b.estado, updated_at: new Date().toISOString() })
    .eq('id', id).eq('company_id', companyId).select().maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Esa cita no existe' }, { status: 404 })
  return NextResponse.json(data)
}
