import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { isAdminOrSuper, requierePermiso } from '@/lib/get-company'

// Administración de los documentos controlados. El texto íntegro y la firma
// no se editan aquí: son el documento controlado tal cual, y se cargan desde
// su fuente. Lo que sí se administra es qué se muestra, cómo se resume, y si
// está publicado.
const CAMPOS = ['titulo', 'version', 'fecha_elaboracion', 'fecha_documento', 'firma_fecha', 'resumen', 'activo', 'orden'] as const

export async function GET() {
  const autorizacion = await requierePermiso('documentos.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('documentos.ver')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (!companyId) return NextResponse.json([])

  const { data, error } = await supabase
    .from('documentos_controlados')
    .select('id, codigo, titulo, tipo, area, version, fecha_elaboracion, fecha_documento, firma_fecha, resumen, activo, orden')
    .eq('company_id', companyId)
    .order('orden')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function PATCH(req: NextRequest) {
  const autorizacion = await requierePermiso('documentos.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('documentos.editar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (!companyId) return NextResponse.json({ error: 'Sin empresa activa' }, { status: 400 })

  const body = await req.json().catch(() => ({}))
  if (typeof body.id !== 'string') return NextResponse.json({ error: 'Falta el documento' }, { status: 400 })

  const cambios: Record<string, unknown> = {}
  for (const c of CAMPOS) if (body[c] !== undefined) cambios[c] = body[c]

  if (typeof cambios.titulo === 'string' && !cambios.titulo.trim()) {
    return NextResponse.json({ error: 'El título no puede quedar vacío' }, { status: 400 })
  }
  if (Array.isArray(cambios.resumen)) {
    cambios.resumen = (cambios.resumen as unknown[]).map(s => String(s).trim()).filter(Boolean)
  }
  if (Object.keys(cambios).length === 0) {
    return NextResponse.json({ error: 'No hay cambios' }, { status: 400 })
  }
  cambios.updated_at = new Date().toISOString()

  const { data, error } = await supabase
    .from('documentos_controlados')
    .update(cambios)
    .eq('id', body.id)
    .eq('company_id', companyId)
    .select('id, titulo, version, fecha_elaboracion, fecha_documento, resumen, activo, orden')
    .maybeSingle()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 })
  return NextResponse.json(data)
}
