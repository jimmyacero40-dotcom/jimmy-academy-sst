import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'

// Un documento completo: texto íntegro, firma y fechas. Solo consulta; no hay
// ruta de descarga, porque el documento controlado no sale de la plataforma.
export async function GET(_req: Request, { params }: { params: { codigo: string } }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const companyId = (await getActiveCompanyId()) ?? user.company_id
  if (!companyId) return NextResponse.json({ error: 'Sin empresa activa' }, { status: 400 })

  const { data, error } = await supabase
    .from('documentos_controlados')
    .select('codigo, titulo, tipo, area, version, fecha_elaboracion, fecha_documento, firma_nombre, firma_fecha, firma_imagen, resumen, contenido, orden')
    .eq('company_id', companyId)
    .eq('codigo', params.codigo)
    .eq('activo', true)
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 })
  return NextResponse.json(data)
}
