import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { BALDE_AUTOEVALUACION, evaluacionDeEmpresa, respuestasDe, type EvidenciaArchivo } from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

// Enlace temporal (10 minutos) para abrir un archivo de evidencia. El balde es privado.
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.ver')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const evaluacion = await evaluacionDeEmpresa(params.id, companyId)
  if (!evaluacion) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const eid = new URL(req.url).searchParams.get('eid') ?? ''
  let archivo: EvidenciaArchivo | null = null
  for (const r of await respuestasDe(params.id)) {
    const hallada = (r.evidencias ?? []).find((e: any) => e?.id === eid && e?.tipo === 'archivo')
    if (hallada) { archivo = hallada; break }
  }
  if (!archivo) return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })

  const { data, error } = await supabase.storage.from(BALDE_AUTOEVALUACION).createSignedUrl(archivo.path, 600)
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'No se pudo abrir el archivo' }, { status: 500 })
  return NextResponse.json({ url: data.signedUrl, nombre: archivo.nombre })
}
