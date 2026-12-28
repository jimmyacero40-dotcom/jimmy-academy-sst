import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'
import { parecido, pesosDe, estaCerrado, type Registro } from '@/lib/matriz'

/** Desde qué puntaje se muestra un registro como parecido. Con 25% salen solo coincidencias claras. */
const PUNTAJE_MINIMO = 25

function normalizarNombre(s: any): string {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export const dynamic = 'force-dynamic'

// Lista los hallazgos externos (de Gestión de Contratistas) para que SST los revise.
export async function GET() {
  const user = await getCurrentUser()
  if (!user || !tienePermiso(user.role, (user as any).permissions, 'contratistas.ver')) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  const companyId = await getActiveCompanyId()

  let q = supabase.from('integracion_hallazgos').select('*').order('created_at', { ascending: false }).limit(300)
  if (user.role !== 'superadmin' && companyId) q = q.eq('company_id', companyId)
  const { data } = await q

  const ids = [...new Set((data ?? []).map(h => h.company_id).filter(Boolean))]
  const nombres = new Map<string, string>()
  if (ids.length) {
    const { data: cs } = await supabase.from('companies').select('id, name').in('id', ids)
    for (const c of cs ?? []) nombres.set(c.id, c.name)
  }
  const hallazgos: any[] = (data ?? []).map(h => ({ ...h, empresa: nombres.get(h.company_id) ?? h.contratista_nombre ?? '—' }))

  // Registros ABIERTOS de la matriz que nacieron de inspecciones a contratistas,
  // del mismo contratista, y que se parecen a cada pendiente. Si la condición
  // sigue, se suma a ese registro: el contratista puede repetirla cada semana.
  const pendientes = hallazgos.filter(h => h.estado === 'pendiente_revision' && h.company_id)
  const abiertosPorEmpresa: Record<string, any[]> = {}
  for (const cid of [...new Set(pendientes.map(h => h.company_id as string))]) {
    const { data: mats } = await supabase.from('matriz_registros')
      .select('id, numero, estado, descripcion, propuesta, tarea, zona, origen, responsable, etiqueta')
      .eq('company_id', cid).limit(3000)
    const todosAbiertos = ((mats ?? []) as any[]).filter(m => !estaCerrado(m.estado))
    // Para buscar por número o palabra: cualquier registro abierto de la empresa.
    abiertosPorEmpresa[cid] = todosAbiertos.map(m => ({
      id: m.id, numero: m.numero, estado: m.estado, zona: m.zona, tarea: m.tarea, origen: m.origen,
      descripcion: m.descripcion ?? '', etiqueta: m.etiqueta ?? null,
    }))
    // Las sugerencias automáticas siguen siendo solo de los de origen contratista.
    const abiertos = todosAbiertos.filter(m => /CONTRATISTA/i.test(String(m.origen ?? '')))
    const pesos = pesosDe(abiertos as Registro[])
    for (const h of pendientes.filter(x => x.company_id === cid)) {
      const contratista = normalizarNombre(h.contratista_nombre)
      if (!contratista) { h.parecidos = []; continue }
      const este = { descripcion: h.descripcion, propuesta: h.propuesta, tarea: h.criterio ?? h.item ?? null, zona: h.zona } as unknown as Registro
      h.parecidos = abiertos
        .filter(m => normalizarNombre(m.responsable).includes(contratista))
        .map(m => ({
          id: m.id, numero: m.numero, estado: m.estado, zona: m.zona, descripcion: m.descripcion ?? '', etiqueta: m.etiqueta ?? null,
          puntaje: Math.round(parecido(este, m as Registro, pesos) * 100),
        }))
        .filter(p => p.puntaje >= PUNTAJE_MINIMO)
        .sort((a, b) => b.puntaje - a.puntaje)
        .slice(0, 3)
    }
  }
  return NextResponse.json({ hallazgos, abiertosPorEmpresa })
}
