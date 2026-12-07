import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'

export const dynamic = 'force-dynamic'
const ROLES = ['superadmin', 'admin', 'analista_sst']

/**
 * Las fincas y los lugares que ya se usan en la Matriz de Mejoras.
 *
 * No hay una tabla de fincas: la zona se escribe «FINCA BLUE ESMERALDA -
 * BLOQUE 8», y la finca es lo que va antes del guion. La lista se saca de lo
 * que ya está escrito, así que crece sola cuando se abre una finca nueva y no
 * hay que mantener un catálogo aparte que se desactualice.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()

  let q = supabase.from('matriz_registros').select('zona')
  if (companyId) q = q.eq('company_id', companyId)
  const { data } = await q

  const cuenta = new Map<string, number>()
  const lugares = new Map<string, Set<string>>()
  for (const r of data ?? []) {
    const zona = String((r as any).zona ?? '').trim()
    if (!zona) continue
    const corte = zona.indexOf(' - ')
    if (corte < 0) continue                       // sin finca: no dice de dónde
    const finca = zona.slice(0, corte).trim().toUpperCase()
    const lugar = zona.slice(corte + 3).trim().toUpperCase()
    if (!finca) continue
    cuenta.set(finca, (cuenta.get(finca) ?? 0) + 1)
    if (lugar) {
      if (!lugares.has(finca)) lugares.set(finca, new Set())
      lugares.get(finca)!.add(lugar)
    }
  }

  // La más usada primero: casi siempre es la que se va a escoger.
  const fincas = [...cuenta.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([nombre, usos]) => ({
      nombre, usos,
      lugares: [...(lugares.get(nombre) ?? [])].sort((a, b) => a.localeCompare(b, 'es')),
    }))

  return NextResponse.json({ fincas })
}
