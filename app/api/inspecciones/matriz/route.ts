import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import {
  ANIOS_MATRIZ, esFrecuencia, matrizSemilla, type FilaGuardada,
} from '@/lib/matriz-inspecciones'
import { leerMatriz } from '@/lib/matriz-inspecciones-servidor'

// La matriz de inspecciones de un año. Lo que se guarda son los meses y la
// frecuencia de cada inspección; los textos y el formato salen siempre del Excel.

function anioDe(valor: unknown): number | null {
  const n = Number(valor)
  return (ANIOS_MATRIZ as readonly number[]).includes(n) ? n : null
}

// Ver la matriz la necesitan también quienes administran emergencias: la
// periodicidad del inventario y las tarjetas salen de ella.
export async function GET(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.ver', 'emergencias.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  const anio = anioDe(new URL(req.url).searchParams.get('anio'))
  if (!anio) return NextResponse.json({ error: 'año no válido' }, { status: 400 })

  const m = await leerMatriz(supabase, companyId, anio)
  return NextResponse.json({ anio, ...m }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'sin empresa activa' }, { status: 400 })

  const b = await req.json().catch(() => null)
  const anio = anioDe(b?.anio)
  if (!anio) return NextResponse.json({ error: 'año no válido' }, { status: 400 })
  if (!Array.isArray(b?.filas)) return NextResponse.json({ error: 'faltan las filas de la matriz' }, { status: 400 })

  const conocidas = new Set(matrizSemilla(anio).map(f => f.n))
  const limpias: FilaGuardada[] = []
  for (const f of b.filas) {
    const n = Number(f?.n)
    if (!conocidas.has(n)) return NextResponse.json({ error: `la inspección ${f?.n} no está en la matriz de ${anio}` }, { status: 400 })
    const meses = [...new Set<number>((Array.isArray(f.meses) ? f.meses : []).map(Number))]
    if (meses.some(m => !Number.isInteger(m) || m < 1 || m > 12)) {
      return NextResponse.json({ error: 'los meses van de 1 (enero) a 12 (diciembre)' }, { status: 400 })
    }
    if (f.frecuencia_id !== undefined && f.frecuencia_id !== null && !esFrecuencia(f.frecuencia_id)) {
      return NextResponse.json({ error: `frecuencia no válida: ${f.frecuencia_id}` }, { status: 400 })
    }
    limpias.push({
      n,
      meses: meses.sort((a, c) => a - c),
      frecuencia_id: esFrecuencia(f.frecuencia_id) ? f.frecuencia_id : null,
    })
  }

  const { error } = await supabase.from('inspeccion_matriz').upsert({
    company_id: companyId,
    anio,
    filas: limpias,
    actualizado_por_nombre: user.name ?? null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'company_id,anio' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const m = await leerMatriz(supabase, companyId, anio)
  return NextResponse.json({ ok: true, anio, ...m })
}
