import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser, requierePermiso } from '@/lib/get-company'
import {
  medirEspacio, archivosSinDueno, recogerBasura,
} from '@/lib/almacenamiento'

/**
 * Cuánto espacio ocupa la plataforma, y la orden de liberar lo que sobra.
 *
 * Es cosa de quien responde por la cuenta, no de cada empresa: el tope es uno
 * solo para todas. Por eso lo ve y lo ejecuta únicamente el superadmin.
 */

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const autorizacion = await requierePermiso('sistema.mantenimiento')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'sin sesión' }, { status: 401 })
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  try {
    const medida = await medirEspacio()
    // El detalle de lo que sobra solo cuando se pide, que es recorrer la base
    // entera y no hace falta para pintar la barra.
    const conDetalle = new URL(req.url).searchParams.get('detalle') === '1'
    const sobran = conDetalle ? await archivosSinDueno() : null
    return NextResponse.json({
      medida,
      sobran: sobran && {
        cuantos: sobran.length,
        pesan: sobran.reduce((n, a) => n + a.bytes, 0),
        bodegas: [...new Set(sobran.map(a => a.bucket))],
      },
    })
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('sistema.mantenimiento')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'sin sesión' }, { status: 401 })
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  const b = await req.json().catch(() => ({}))
  try {
    // Primero sin borrar, para poder decir qué se va a quitar antes de
    // quitarlo: un archivo borrado no vuelve.
    const recogida = await recogerBasura({ simular: b?.simular === true })
    return NextResponse.json({ ...recogida, simulado: b?.simular === true })
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e) }, { status: 500 })
  }
}
