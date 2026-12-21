import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import {
  ANIOS_MATRIZ, matrizSemilla, type FilaMatriz,
} from '@/lib/matriz-inspecciones'

// La matriz de inspecciones de un año. Lo que no cambia (textos, frecuencia,
// formato) sale siempre del Excel; lo que se guarda aquí son solo los meses.

type MesesGuardados = { n: number; meses: number[] }

function mezclar(anio: number, guardadas: MesesGuardados[] | null): FilaMatriz[] {
  const semilla = matrizSemilla(anio)
  if (!guardadas) return semilla
  const porN = new Map(guardadas.map(g => [g.n, g.meses]))
  return semilla.map(f => ({ ...f, meses: porN.get(f.n) ?? f.meses }))
}

function anioDe(valor: unknown): number | null {
  const n = Number(valor)
  return (ANIOS_MATRIZ as readonly number[]).includes(n) ? n : null
}

export async function GET(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()

  const anio = anioDe(new URL(req.url).searchParams.get('anio'))
  if (!anio) return NextResponse.json({ error: 'año no válido' }, { status: 400 })

  const { data } = await supabase.from('inspeccion_matriz')
    .select('filas, actualizado_por_nombre, updated_at')
    .eq('company_id', companyId).eq('anio', anio).maybeSingle()

  return NextResponse.json({
    anio,
    filas: mezclar(anio, (data?.filas as MesesGuardados[] | null) ?? null),
    personalizada: !!data,
    actualizado_por_nombre: data?.actualizado_por_nombre ?? null,
    updated_at: data?.updated_at ?? null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => null)
  const anio = anioDe(b?.anio)
  if (!anio) return NextResponse.json({ error: 'año no válido' }, { status: 400 })
  if (!Array.isArray(b?.filas)) return NextResponse.json({ error: 'faltan las filas de la matriz' }, { status: 400 })

  const conocidas = new Set(matrizSemilla(anio).map(f => f.n))
  const limpias: MesesGuardados[] = []
  for (const f of b.filas) {
    const n = Number(f?.n)
    if (!conocidas.has(n)) return NextResponse.json({ error: `la inspección ${f?.n} no está en la matriz de ${anio}` }, { status: 400 })
    const meses = [...new Set<number>((Array.isArray(f.meses) ? f.meses : []).map(Number))]
    if (meses.some(m => !Number.isInteger(m) || m < 1 || m > 12)) {
      return NextResponse.json({ error: 'los meses van de 1 (enero) a 12 (diciembre)' }, { status: 400 })
    }
    limpias.push({ n, meses: meses.sort((a, c) => a - c) })
  }

  const { error } = await supabase.from('inspeccion_matriz').upsert({
    company_id: companyId,
    anio,
    filas: limpias,
    actualizado_por_nombre: user.name ?? null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'company_id,anio' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true, anio, filas: mezclar(anio, limpias) })
}
