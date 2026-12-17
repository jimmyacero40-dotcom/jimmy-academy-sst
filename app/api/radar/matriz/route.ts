import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { leerMatrizPDF, aFecha, estadoDe } from '@/lib/matriz-pdf'
import { mesDe, estaCerrado } from '@/lib/matriz'

export const dynamic = 'force-dynamic'
// Leer ocho páginas de tabla toma su tiempo; el tope de diez segundos no basta.
export const maxDuration = 60

/**
 * Subir la Matriz de Mejoras en PDF.
 *
 * El archivo no se guarda: se lee, se sacan los registros y se tira. Las fotos
 * —que son lo que pesa— ni se miran.
 *
 * Con `?previo=1` solo muestra lo que leyó, sin guardar nada. Eso es a
 * propósito: leer un PDF por coordenadas es frágil, y antes de meter 179
 * registros a la base hay que poder ver si quedaron bien.
 *
 * Al guardar se compara con lo que ya había: el registro que cambió deja su
 * fecha de movimiento, y de ahí sale el «lleva 20 días quieto» del Radar.
 */

function huellaDe(r: any): string {
  const partes = [r.estado, r.fecha_ejecucion, r.evidencia_cierre, r.observaciones,
    r.fecha_compromiso, r.responsable, r.propuesta, r.accion_eficaz]
  return createHash('sha1').update(partes.map(p => p ?? '').join('¶')).digest('hex').slice(0, 16)
}

export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  const companyId = await getActiveCompanyId()
  const soloVer = req.nextUrl.searchParams.get('previo') === '1'

  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo')
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: 'Adjunte el PDF de la matriz' }, { status: 400 })
  }
  if (archivo.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: 'El archivo pesa más de 25 MB' }, { status: 400 })
  }

  let leidos
  try {
    leidos = await leerMatrizPDF(new Uint8Array(await archivo.arrayBuffer()))
  } catch (e: any) {
    return NextResponse.json({
      error: `No se pudo leer el PDF: ${e.message}. Exporte la matriz a PDF desde Excel, sin recortar columnas.`,
    }, { status: 400 })
  }

  if (!leidos.length) {
    return NextResponse.json({
      error: 'No se encontró ningún registro. ¿Es el PDF de la Matriz de Mejoras (AVC-MT08)?',
    }, { status: 400 })
  }

  const filas = leidos.map(r => ({
    company_id: companyId,
    numero: r.numero,
    // Si el PDF no trajo el mes, se deduce de la fecha: la columna existe en
    // el Excel y tiene que salir llena al bajarlo de nuevo.
    mes: r.mes || mesDe(aFecha(r.fecha)),
    fecha: aFecha(r.fecha),
    zona: r.zona,
    tarea: r.tarea,
    descripcion: r.descripcion,
    origen: r.origen,
    tipo_accion: r.tipo_accion,
    propuesta: r.propuesta,
    prioridad: r.prioridad,
    fecha_solicitud: aFecha(r.fecha_solicitud),
    responsable: r.responsable,
    fecha_ejecucion: aFecha(r.fecha_ejecucion),
    evidencia_cierre: r.evidencia_cierre,
    estado: estadoDe(r.estado),
    observaciones: r.observaciones,
    accion_eficaz: r.accion_eficaz,
    fecha_compromiso: aFecha(r.fecha_compromiso),
    dias_atraso: r.dias_atraso,
    estado_gestion: r.estado_gestion,
    antiguedad: r.antiguedad,
    huella: huellaDe(r),
  }))

  // Qué había antes, para saber qué se movió y qué no se debe pisar.
  let q = supabase.from('matriz_registros').select('numero, huella, estado, editado_en_plataforma')
  if (companyId) q = q.eq('company_id', companyId)
  const { data: antes } = await q
  const previo = new Map((antes ?? []).map((a: any) => [a.numero, a]))

  const nuevos = filas.filter(f => !previo.has(f.numero))
  const movidos = filas.filter(f => {
    const p = previo.get(f.numero)
    return p && p.huella !== f.huella
  })
  const cerradosAhora = movidos.filter(f => estaCerrado(f.estado) && !estaCerrado(previo.get(f.numero)?.estado))

  const protegidos = filas.filter(f => (previo.get(f.numero)?.editado_en_plataforma ?? []).length).length

  const resumen = {
    protegidos,
    leidos: filas.length,
    nuevos: nuevos.length,
    movidos: movidos.length,
    cerradosAhora: cerradosAhora.length,
    sinCambio: filas.length - nuevos.length - movidos.length,
    abiertos: filas.filter(f => !estaCerrado(f.estado)).length,
    muestra: filas.slice(0, 5),
    detalleMovidos: movidos.slice(0, 20).map(f => ({ numero: f.numero, estado: f.estado, descripcion: f.descripcion })),
  }

  if (soloVer) return NextResponse.json({ previo: true, ...resumen })

  const ahora = new Date().toISOString()
  const paraGuardar = filas.map(f => {
    const p = previo.get(f.numero)
    const cambio = !p || p.huella !== f.huella

    // La primera vez que entra un registro, su movimiento no es «hoy»: es la
    // fecha que él mismo trae. Si no, al cargar la matriz por primera vez
    // todo parecería recién movido y el Radar nacería mintiendo.
    const primeraVez = !p
    const suyo = f.fecha_ejecucion || f.fecha_solicitud || f.fecha
    const cuando = primeraVez && suyo ? `${suyo}T12:00:00-05:00` : ahora

    // Lo que se corrigió dentro de la plataforma no lo pisa la carga: si
    // alguien arregló aquí el responsable o le puso fecha compromiso, no
    // puede perderse al volver a subir el mismo PDF de siempre.
    const suyos = new Set<string>(p?.editado_en_plataforma ?? [])
    const respetado: Record<string, any> = { ...f }
    for (const campo of suyos) delete respetado[campo]

    return {
      ...respetado,
      // Solo se mueve la fecha de movimiento cuando de verdad cambió algo.
      ...(cambio ? { movido_at: cuando } : {}),
      visto_at: ahora,
      updated_at: ahora,
      importado_por: user.id,
      importado_por_nombre: user.name ?? null,
    }
  })

  // De a doscientos, que una sola petición con todo se cae por tamaño.
  for (let i = 0; i < paraGuardar.length; i += 200) {
    const { error } = await supabase
      .from('matriz_registros')
      .upsert(paraGuardar.slice(i, i + 200), { onConflict: 'company_id,numero' })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ guardado: true, ...resumen })
}

/** Los registros ya cargados, para consultarlos desde el Radar. */
export async function GET(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  const companyId = await getActiveCompanyId()
  const abiertos = req.nextUrl.searchParams.get('abiertos') === '1'

  let q = supabase
    .from('matriz_registros')
    .select(`numero, fecha, zona, descripcion, origen, prioridad, responsable,
      fecha_compromiso, fecha_ejecucion, estado, observaciones, movido_at`)
    .order('numero')
  if (companyId) q = q.eq('company_id', companyId)
  if (abiertos) q = q.neq('estado', 'CERRADA')

  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ registros: data ?? [] })
}
