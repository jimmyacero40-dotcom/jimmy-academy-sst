import { NextResponse } from 'next/server'
import { autorizadoIntegracion } from '@/lib/integracion'

export const dynamic = 'force-dynamic'

// Prueba de conectividad y del secreto compartido entre los dos ERP.
export async function GET(req: Request) {
  if (!autorizadoIntegracion(req)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  return NextResponse.json({ ok: true, sistema: 'agrosafe', ts: new Date().toISOString() })
}
