import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'

export const dynamic = 'force-dynamic'

const BODEGA = 'tablero'
const CARPETA = 'recursos'

const ROLES = ['superadmin', 'admin', 'analista_sst']
const TIPOS_OK = new Set(['image/png', 'image/jpeg', 'image/webp'])

// El navegador comprime antes de subir; esto es la red por debajo. Vercel
// además corta las peticiones por encima de 4,5 MB.
const TOPE = 4_000_000

/**
 * Sube la foto de un recurso.
 *
 * La foto es para que quien va a inspeccionar confirme que el extintor que
 * tiene enfrente es el EXT-007 y no el de al lado. En una bodega con cuatro
 * extintores iguales, el código de la placa es lo único que los distingue y
 * las placas se borran.
 */
export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('emergencias.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo') as File | null
  if (!archivo) return NextResponse.json({ error: 'No llegó ninguna imagen' }, { status: 400 })

  if (!TIPOS_OK.has(archivo.type)) {
    return NextResponse.json({ error: 'Solo se aceptan imágenes PNG, JPG o WebP' }, { status: 400 })
  }
  if (archivo.size > TOPE) {
    const mb = (archivo.size / 1_048_576).toFixed(1)
    return NextResponse.json(
      { error: `La foto pesa ${mb} MB y el tope son 4 MB. Pruebe con una más liviana.` },
      { status: 413 })
  }

  const ext = archivo.type === 'image/png' ? 'png'
    : archivo.type === 'image/webp' ? 'webp' : 'jpg'
  // Nombre nuevo siempre: así cambiar la foto de un recurso no muestra la
  // vieja desde la caché del navegador.
  const ruta = `${companyId}/${CARPETA}/${crypto.randomUUID()}.${ext}`

  const { error } = await supabaseAdmin.storage.from(BODEGA)
    .upload(ruta, Buffer.from(await archivo.arrayBuffer()), { contentType: archivo.type })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data } = supabaseAdmin.storage.from(BODEGA).getPublicUrl(ruta)
  return NextResponse.json({ foto: data.publicUrl })
}
