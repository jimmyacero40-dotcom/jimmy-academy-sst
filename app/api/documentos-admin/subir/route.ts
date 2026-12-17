import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { isAdminOrSuper, requierePermiso } from '@/lib/get-company'
import { extraerDocx } from '@/lib/documentos-word'

export const runtime = 'nodejs'

const TAMANO_MAXIMO = 5 * 1024 * 1024

/**
 * Carga un documento controlado desde Word. Saca el código, la versión, las
 * fechas, el texto y la firma. Si el código ya existe, actualiza el texto y
 * la firma y lo deja oculto hasta que se vuelva a publicar: lo que el
 * trabajador ve no cambia solo.
 */
export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('documentos.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('documentos.crear')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (!companyId) return NextResponse.json({ error: 'Sin empresa activa' }, { status: 400 })

  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo')
  if (!(archivo instanceof File)) return NextResponse.json({ error: 'Falta el archivo' }, { status: 400 })
  if (!/\.docx$/i.test(archivo.name)) {
    return NextResponse.json({ error: 'Por ahora solo se aceptan documentos de Word (.docx)' }, { status: 400 })
  }
  if (archivo.size > TAMANO_MAXIMO) {
    return NextResponse.json({ error: 'El archivo pesa más de 5 MB' }, { status: 400 })
  }

  let doc
  try {
    doc = await extraerDocx(await archivo.arrayBuffer())
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'No se pudo leer el archivo' }, { status: 422 })
  }
  if (!doc.codigo) {
    return NextResponse.json({ error: 'No se pudo identificar el código del documento', avisos: doc.avisos }, { status: 422 })
  }

  const datos = {
    titulo: doc.titulo ?? doc.codigo,
    tipo: doc.tipo,
    area: doc.area,
    version: doc.version ?? '1',
    fecha_elaboracion: doc.fecha_elaboracion,
    fecha_documento: doc.fecha_documento,
    firma_nombre: doc.firma_nombre,
    firma_fecha: doc.firma_fecha,
    firma_imagen: doc.firma_imagen,
    contenido: doc.contenido,
    updated_at: new Date().toISOString(),
  }

  const { data: existente } = await supabase
    .from('documentos_controlados')
    .select('id')
    .eq('company_id', companyId)
    .eq('codigo', doc.codigo)
    .maybeSingle()

  if (existente) {
    const { error } = await supabase.from('documentos_controlados')
      .update({ ...datos, activo: false })
      .eq('id', existente.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ codigo: doc.codigo, accion: 'actualizado', avisos: doc.avisos })
  }

  const { data: ultimo } = await supabase.from('documentos_controlados')
    .select('orden').eq('company_id', companyId).order('orden', { ascending: false }).limit(1)
  const orden = (ultimo?.[0]?.orden ?? 0) + 1

  const { error } = await supabase.from('documentos_controlados')
    .insert({ ...datos, company_id: companyId, codigo: doc.codigo, resumen: [], activo: false, orden })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ codigo: doc.codigo, accion: 'creado', avisos: doc.avisos })
}
