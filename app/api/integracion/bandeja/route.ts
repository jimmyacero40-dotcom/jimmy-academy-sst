import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { tienePermiso } from '@/lib/permisos'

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
  const hallazgos = (data ?? []).map(h => ({ ...h, empresa: nombres.get(h.company_id) ?? h.contratista_nombre ?? '—' }))
  return NextResponse.json({ hallazgos })
}
