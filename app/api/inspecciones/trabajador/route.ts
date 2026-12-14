import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'

const supabase = supabaseAdmin

/**
 * Quién es el de esa cédula: el nombre y el cargo, nada más.
 *
 * Es para llenar la hoja de elementos de protección sin volver a escribir lo
 * que ya está en el personal. Devuelve solo esos dos datos —ni correo, ni
 * documento, ni nada de la cuenta— y únicamente de la empresa en la que se
 * está trabajando, así que no hace falta el permiso de personal: con poder
 * diligenciar una inspección basta.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'sin sesión' }, { status: 401 })

  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ persona: null })

  // Solo los dígitos: la cédula se escribe con puntos tantas veces como sin.
  const cedula = String(new URL(req.url).searchParams.get('cedula') ?? '')
    .replace(/\D/g, '')
  if (cedula.length < 4) return NextResponse.json({ persona: null })

  const { data } = await supabase.from('users')
    .select('name, cargo')
    .eq('company_id', companyId)
    .eq('cedula', cedula)
    .is('retired_at', null)
    .eq('active', true)
    .limit(1)
    .maybeSingle()

  return NextResponse.json({
    persona: data ? { nombre: data.name ?? '', labor: data.cargo ?? '' } : null,
  })
}
