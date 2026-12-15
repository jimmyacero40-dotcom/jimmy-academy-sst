import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'

// Lista de documentos controlados del SG-SST, sin el texto íntegro ni la firma:
// eso se pide por documento, para que la lista cargue rápido.
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const companyId = (await getActiveCompanyId()) ?? user.company_id
  if (!companyId) return NextResponse.json([])

  const { data, error } = await supabase
    .from('documentos_controlados')
    .select('codigo, titulo, tipo, area, version, fecha_elaboracion, fecha_documento, firma_fecha, resumen, orden')
    .eq('company_id', companyId)
    .eq('activo', true)
    .order('orden')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
