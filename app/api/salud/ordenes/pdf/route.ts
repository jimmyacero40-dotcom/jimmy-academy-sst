import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { TIPOS_EXAMEN, esFirmaValida } from '@/lib/salud'
import { generarOrdenIPS } from '@/lib/orden-ips'
import { nombrePropio } from '@/lib/mayusculas'

/** La orden de una IPS en PDF. Sale de una vez: el PDF no se guarda en ningún lado. */
export async function GET(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver', 'sst.salud.gestionar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la orden' }, { status: 400 })

  const { data: orden } = await supabase.from('salud_ordenes')
    .select('numero, fecha, prestador, tipo, cargo, examenes, personas, notas, creado_por, creado_por_nombre')
    .eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!orden) return NextResponse.json({ error: 'Esa orden no existe' }, { status: 404 })

  const { data: empresa } = await supabase.from('companies').select('name, logo_url').eq('id', companyId).maybeSingle()

  // Quien firma la orden es quien la creó: su nombre y cargo, y su firma registrada si la tiene.
  const { data: creador } = orden.creado_por
    ? await supabase.from('users').select('name, cargo').eq('id', orden.creado_por).maybeSingle()
    : { data: null }
  const { data: registrada } = orden.creado_por
    ? await supabase.from('signatures').select('signature_data').eq('user_id', orden.creado_por)
        .order('created_at', { ascending: false }).limit(1).maybeSingle()
    : { data: null }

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
    logo: empresa?.logo_url?.startsWith('data:image/') ? empresa.logo_url : null,
    firmante: {
      nombre: nombrePropio(creador?.name ?? orden.creado_por_nombre ?? ''),
      cargo: creador?.cargo ?? null,
      firma: esFirmaValida(registrada?.signature_data) ? registrada!.signature_data : null,
    },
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
