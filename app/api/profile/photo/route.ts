import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser } from '@/lib/get-company'

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const formData = await req.formData()
  const file = formData.get('file') as File
  if (!file) return NextResponse.json({ error: 'Archivo requerido' }, { status: 400 })

  // Accept JPEG/PNG/WEBP only, max 4MB (already compressed client-side)
  const allowed = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowed.includes(file.type)) {
    return NextResponse.json({ error: 'Solo se aceptan imágenes JPG, PNG o WEBP' }, { status: 400 })
  }
  if (file.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'La imagen no puede superar 4 MB' }, { status: 400 })
  }

  const fileName = `${user.id}.jpg`

  const arrayBuffer = await file.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  /*
   * Las fotos de las personas tienen bodega propia.
   *
   * Antes iban en `training-covers`, la de las portadas de curso, dentro de
   * una carpeta. Funcionaba, pero mezclaba fotografías de trabajadores con
   * material de capacitación en el mismo sitio y con los mismos permisos: el
   * día que haya que limpiar portadas o cambiarle el acceso a una de las dos
   * cosas, no se puede tocar una sin tocar la otra.
   */
  const BUCKET = 'fotos-perfil'

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(fileName, buffer, { contentType: 'image/jpeg', upsert: true })

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(fileName)

  // El archivo siempre se llama igual, así que la dirección no cambiaba y el
  // navegador seguía mostrando la foto vieja. La marca de tiempo la obliga a
  // pedir la nueva, sin dejar archivos sueltos en el almacenamiento.
  const url = `${urlData.publicUrl}?v=${Date.now()}`

  // Se guarda de una: antes la foto solo quedaba en la pantalla, y si la
  // persona salía sin apretar GUARDAR, se perdía.
  const { error: guardar } = await supabase
    .from('worker_profiles')
    .upsert({ user_id: user.id, company_id: user.company_id, photo_url: url },
      { onConflict: 'user_id' })

  if (guardar) return NextResponse.json({ error: guardar.message }, { status: 500 })

  return NextResponse.json({ url })
}
