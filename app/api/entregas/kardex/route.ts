import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { exportarKardex, type FilaKardex } from '@/lib/entregas-kardex'
import { rangoValido, todasLasFilas, ventana } from '@/lib/entregas-consulta'

/**
 * El kardex de entregas en Excel, para un periodo: ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD.
 * Solo salidas, por ahora. Cubre todos los elementos, no uno solo.
 */
export async function GET(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.entregas.ver', 'sst.entregas.registrar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const p = req.nextUrl.searchParams
  const desde = p.get('desde') ?? ''
  const hasta = p.get('hasta') ?? ''
  if (!rangoValido(desde, hasta)) {
    return NextResponse.json({ error: 'Rango de fechas no válido' }, { status: 400 })
  }
  const v = ventana(desde, hasta)

  const { data, error } = await todasLasFilas(() => {
    let q = supabase
      .from('entregas')
      // `users!entregas_user_id_fkey`: la tabla apunta dos veces a users; hay que decir por cuál.
      .select('id, user_id, cantidad, talla, referencia, lote_id, entregado_at, entregado_por_nombre, confirmado_at, entrega_tipos(nombre, unidad, categoria), users!entregas_user_id_fkey(name, cedula, cargo, area)')
      .gte('entregado_at', v.desde)
      .lte('entregado_at', v.hasta)
      .order('entregado_at')
      .order('id')
    if (companyId) q = q.eq('company_id', companyId)
    return q
  })
  if (error) return NextResponse.json({ error }, { status: 500 })

  const filas: FilaKardex[] = data.map((e: any) => ({
    user_id: e.user_id,
    fecha: e.entregado_at,
    elemento: e.entrega_tipos?.nombre ?? '',
    categoria: e.entrega_tipos?.categoria ?? '',
    talla: e.talla ?? '',
    referencia: e.referencia ?? '',
    unidad: e.entrega_tipos?.unidad ?? 'unidad',
    cantidad: Number(e.cantidad),
    trabajador: e.users?.name ?? '',
    cedula: e.users?.cedula ?? '',
    cargo: e.users?.cargo ?? '',
    area: e.users?.area ?? '',
    entregado_por: e.entregado_por_nombre ?? '',
    confirmado_at: e.confirmado_at ?? null,
    remision: e.lote_id ? String(e.lote_id).slice(0, 8).toUpperCase() : '',
  }))

  const { data: empresa } = companyId
    ? await supabase.from('companies').select('name').eq('id', companyId).maybeSingle()
    : { data: null }

  const buffer = await exportarKardex(filas, { desde, hasta }, empresa?.name ?? 'AgroVenture Capital')
  const nombre = `KARDEX_ENTREGAS_${desde}_a_${hasta}.xlsx`
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
