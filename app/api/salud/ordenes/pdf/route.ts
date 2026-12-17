import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { TIPOS_EXAMEN } from '@/lib/salud'
import { generarOrdenIPS } from '@/lib/orden-ips'

/** La orden de una IPS en PDF. Sale de una vez: el PDF no se guarda en ningún lado. */
export async function GET(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver', 'sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la orden' }, { status: 400 })

  const { data: orden } = await supabase.from('salud_ordenes')
    .select('numero, fecha, prestador, tipo, cargo, examenes, personas, notas, creado_por_nombre')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!orden) return NextResponse.json({ error: 'Esa orden no existe' }, { status: 404 })

  const { data: empresa } = await supabase.from('companies').select('name').eq('id', companyId).maybeSingle()

  const buffer = generarOrdenIPS({
    empresa: empresa?.name ?? '',
    numero: orden.numero,
    fecha: String(orden.fecha).slice(0, 10),
    prestador: orden.prestador,
    tipo: TIPOS_EXAMEN.find(t => t.id === orden.tipo)?.label ?? orden.tipo,
    cargo: orden.cargo ?? null,
    examenes: orden.examenes ?? [],
    personas: orden.personas ?? [],
    notas: orden.notas ?? null,
    expide: orden.creado_por_nombre ?? '',
  })

  const nombre = `Orden-IPS-${String(orden.numero).padStart(4, '0')}.pdf`
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
