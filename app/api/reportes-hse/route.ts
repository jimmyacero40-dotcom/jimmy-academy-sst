import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { seguimientoDe, estadoReporteDesdeHallazgo } from '@/lib/seguimiento-reporte'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { puedeEnviarse, faltantes } from '@/lib/reportes-hse'

// Lo único que el trabajador puede escribir. El bloque de seguimiento queda
// fuera a propósito: lo diligencia después el responsable de SST.
const CAMPOS_TRABAJADOR = [
  'fecha_reporte', 'lugar', 'tipos', 'descripcion',
  'acciones_inmediatas', 'otra_accion', 'sugerencia_mejora',
] as const

/** Número legible del reporte: AVC-2026-0007, correlativo dentro de la empresa. */
async function siguienteCodigo(companyId: string): Promise<string> {
  const anio = new Date().getFullYear()
  const { data } = await supabase
    .from('hse_reports')
    .select('codigo')
    .eq('company_id', companyId)
    .like('codigo', `HSE-${anio}-%`)
    .order('codigo', { ascending: false })
    .limit(1)

  const ultimo = data?.[0]?.codigo
  const n = ultimo ? Number(ultimo.split('-')[2]) + 1 : 1
  return `HSE-${anio}-${String(n).padStart(4, '0')}`
}

/**
 * GET: los reportes del propio trabajador.
 * GET ?alcance=empresa: todos, solo para quien pueda gestionarlos. Queda listo
 * para la consola de SST, que se construye después.
 */
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('alcance') === 'empresa') {
    const { authorized, companyId } = await requierePermiso('sst.reportes.ver')
    if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

    const { data, error } = await supabase.from('hse_reports')
      .select('*').eq('company_id', companyId).neq('estado', 'borrador')
      .order('created_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    /*
     * El estado de lo que ya está en la matriz se deriva aquí, al leer.
     *
     * Antes se escribía en el reporte cada vez que alguien tocaba el
     * hallazgo. Funcionaba mientras el cambio pasara por la plataforma, pero
     * bastaba volver a subir el PDF de la matriz para que el reporte se
     * quedara diciendo algo que ya no era cierto. Derivándolo al leer no hay
     * forma de que las dos pantallas digan cosas distintas: la matriz manda, y
     * lo que se guarda en el reporte solo vale mientras no esté enlazado.
     */
    const { data: enlaces } = await supabase.from('registro_reportes')
      .select('reporte_id, numero')
    const numeroDe = new Map((enlaces ?? []).map((e: any) => [e.reporte_id, e.numero]))
    const numeros = [...new Set((data ?? [])
      .map((r: any) => numeroDe.get(r.id)).filter(Boolean))] as string[]

    const { data: hallazgos } = numeros.length
      ? await supabase.from('matriz_registros')
          .select('numero, estado, responsable, fecha_compromiso, fecha_ejecucion, evidencia_cierre, propuesta')
          .in('numero', numeros)
      : { data: [] as any[] }
    const hallazgoDe = new Map((hallazgos ?? []).map((h: any) => [h.numero, h]))

    const conMatriz = (data ?? []).map((r: any) => {
      const numero = numeroDe.get(r.id)
      const h = numero ? hallazgoDe.get(numero) : null
      if (!h) return { ...r, matriz_numero: null }
      return {
        ...r,
        matriz_numero: numero,
        estado: estadoReporteDesdeHallazgo(h.estado, !!h.responsable),
        responsable_nombre: h.responsable ?? r.responsable_nombre,
        fecha_compromiso: h.fecha_compromiso ?? r.fecha_compromiso,
        hallazgo_estado: h.estado,
      }
    })

    return NextResponse.json({ reportes: conMatriz })
  }

  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  // Acotado al propio usuario: nadie ve los reportes de otro por esta vía.
  const { data, error } = await supabase.from('hse_reports')
    .select('*').eq('user_id', user.id).order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  /**
   * En qué va cada uno, según el hallazgo de la matriz.
   *
   * Es lo que hace que reportar no se sienta como echar un papel por debajo de
   * una puerta: quien reportó ve que se recibió, a quién se le asignó, para
   * cuándo quedó y qué se hizo al final. Sale de la matriz, que es donde se
   * gestiona, para que no haya dos versiones de lo mismo.
   */
  const ids = (data ?? []).map((r: any) => r.id)
  const { data: enlaces } = ids.length
    ? await supabase.from('registro_reportes').select('reporte_id, numero').in('reporte_id', ids)
    : { data: [] as any[] }
  const numeros = [...new Set((enlaces ?? []).map((e: any) => e.numero))]
  const { data: hallazgos } = numeros.length
    ? await supabase.from('matriz_registros')
        .select('numero, estado, responsable, fecha_compromiso, fecha_ejecucion, evidencia_cierre, propuesta')
        .in('numero', numeros)
    : { data: [] as any[] }
  const porNumero = new Map((hallazgos ?? []).map((h: any) => [h.numero, h]))
  const numeroDe = new Map((enlaces ?? []).map((e: any) => [e.reporte_id, e.numero]))

  const conSeguimiento = (data ?? []).map((r: any) => ({
    ...r,
    seguimiento: seguimientoDe(r.estado, porNumero.get(numeroDe.get(r.id) ?? '') ?? null, r.motivo_devolucion),
  }))

  const { data: perfil } = await supabase.from('worker_profiles')
    .select('centro_trabajo, cargo_confirmado, area_confirmada').eq('user_id', user.id).maybeSingle()

  return NextResponse.json({
    reportes: conSeguimiento,
    // Lo que AgroSafe ya sabe del trabajador: no se le vuelve a preguntar.
    trabajador: {
      nombre: user.name,
      cedula: (user as any).cedula ?? null,
      cargo: perfil?.cargo_confirmado || (user as any).cargo || null,
      area: perfil?.area_confirmada || (user as any).area || null,
      centro_trabajo: perfil?.centro_trabajo || null,
    },
  })
}

/** Crea un reporte a nombre de quien está autenticado. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ error: 'Sin empresa activa' }, { status: 400 })

  const body = await req.json().catch(() => ({}))

  const datos: Record<string, any> = {}
  for (const campo of CAMPOS_TRABAJADOR) {
    if (body[campo] === undefined) continue
    datos[campo] = (campo === 'tipos' || campo === 'acciones_inmediatas')
      ? (Array.isArray(body[campo]) ? body[campo] : [])
      : body[campo]
  }

  if (!puedeEnviarse(datos)) {
    return NextResponse.json({ error: `Falta ${faltantes(datos).join(', ')}` }, { status: 400 })
  }

  const { data: perfil } = await supabase.from('worker_profiles')
    .select('centro_trabajo, cargo_confirmado, area_confirmada').eq('user_id', user.id).maybeSingle()

  const base = {
    ...datos,
    company_id: companyId,
    user_id: user.id,
    reporta_nombre: user.name,
    reporta_cedula: (user as any).cedula ?? null,
    cargo: perfil?.cargo_confirmado || (user as any).cargo || null,
    area: perfil?.area_confirmada || (user as any).area || null,
    centro_trabajo: perfil?.centro_trabajo || null,
    // Entra a la bandeja de SST como nuevo.
    estado: 'nuevo' as const,
    enviado_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  // Dos reportes a la vez pueden pedir el mismo consecutivo; si choca, se
  // vuelve a calcular en lugar de perder el reporte del trabajador.
  for (let intento = 0; intento < 5; intento++) {
    const codigo = await siguienteCodigo(companyId)
    const { data, error } = await supabase.from('hse_reports')
      .insert({ ...base, codigo }).select().single()

    if (!error) return NextResponse.json({ reporte: data })
    if (error.code !== '23505') return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ error: 'No fue posible asignar el número del reporte' }, { status: 500 })
}

/**
 * La respuesta del trabajador a un reporte que le devolvieron.
 *
 * No reabre la tarjeta: lo que escribió el día del hecho queda intacto, y su
 * aclaración se suma. Al responder, el reporte vuelve solo a la bandeja de
 * SST; nadie tiene que acordarse de moverlo.
 */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const b = await req.json().catch(() => ({}))
  const id = String(b.id ?? '')
  const texto = String(b.ampliacion ?? '').trim()
  if (!id) return NextResponse.json({ error: 'Falta el reporte' }, { status: 400 })
  if (!texto) return NextResponse.json({ error: 'Escriba lo que le preguntaron' }, { status: 400 })

  // Solo sobre el reporte propio, y solo cuando se lo devolvieron.
  const { data: actual } = await supabase.from('hse_reports')
    .select('id, estado, ampliacion').eq('id', id).eq('user_id', user.id).maybeSingle()
  if (!actual) return NextResponse.json({ error: 'Ese reporte no es suyo' }, { status: 403 })
  if (actual.estado !== 'devuelto') {
    return NextResponse.json({ error: 'Ese reporte no está esperando una aclaración' }, { status: 409 })
  }

  const ahora = new Date()
  const linea = `${ahora.toLocaleDateString('es-CO')}: ${texto}`
  const { error } = await supabase.from('hse_reports').update({
    ampliacion: [actual.ampliacion, linea].filter(Boolean).join('\n'),
    ampliacion_at: ahora.toISOString(),
    estado: 'nuevo',
    updated_at: ahora.toISOString(),
  }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
