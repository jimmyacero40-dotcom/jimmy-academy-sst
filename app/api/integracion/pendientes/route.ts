import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { autorizadoIntegracion } from '@/lib/integracion'

export const dynamic = 'force-dynamic'

const ABIERTOS = ['ABIERTA', 'EN PROCESO']
const CERRADOS = ['CERRADA', 'NO VIABLE']
// Lo cerrado hace poco es lo que todavía hay que verificar en campo.
const DIAS_VERIFICACION = 180
const normalizar = (v: unknown) => String(v ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

/*
 * Lo que un contratista tiene ABIERTO en la Matriz de Mejoras, por NIT.
 *
 * Gestión de Contratistas lo consulta al empezar una inspección, para que el
 * inspector vea lo que quedó pendiente la vez pasada: si sigue igual, lo suma
 * a lo que ya está abierto en vez de abrir otro; si ya se resolvió, verifica
 * el cierre. Es solo lectura: desde aquí no se cierra nada.
 *
 * El hallazgo de un contratista NO vive en la matriz del contratista: vive en
 * la matriz de la empresa contratante, con el contratista como responsable.
 * Buscar por `companies.nit = nit` devolvía siempre vacío, que es justamente
 * por lo que la inspección no avisaba de nada.
 */
export async function GET(req: Request) {
  if (!autorizadoIntegracion(req)) return NextResponse.json({ error: 'no autorizado' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const nit = (searchParams.get('nit') || '').trim()
  if (!nit) return NextResponse.json({ pendientes: [] })

  // Por dónde han entrado los hallazgos de este contratista: de ahí sale la
  // empresa dueña de la matriz y el nombre con el que quedó como responsable.
  const { data: hallazgos } = await supabase.from('integracion_hallazgos')
    .select('contratista_nombre, matriz_registro_id, external_id').eq('contratista_nit', nit)

  const idsConocidos = (hallazgos ?? []).map((h: any) => h.matriz_registro_id).filter(Boolean)
  const nombre = (hallazgos ?? []).find((h: any) => h.contratista_nombre)?.contratista_nombre ?? null

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let registros: any[] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let cerrados: any[] = []
  let empresa: string | null = null

  if (idsConocidos.length) {
    const { data: previos } = await supabase.from('matriz_registros')
      .select('company_id').in('id', idsConocidos).limit(1)
    const companyId = previos?.[0]?.company_id ?? null
    if (companyId) {
      const { data: c } = await supabase.from('companies').select('name').eq('id', companyId).maybeSingle()
      empresa = c?.name ?? null
      // El `limit` explícito no sobra: sin él la consulta devolvía una fila
      // menos de las que hay (se perdía justo la última del orden).
      const { data: regs } = await supabase.from('matriz_registros')
        .select('id, numero, fecha, zona, descripcion, propuesta, estado, origen, responsable, fecha_compromiso, fecha_ejecucion, integracion_external_id')
        .eq('company_id', companyId).in('estado', [...ABIERTOS, ...CERRADOS]).order('numero').limit(5000)
      // Lo suyo: lo que entró por la integración de este contratista, o lo que
      // esté a su nombre como responsable (p. ej. lo que SST le abrió a mano).
      const suNombre = normalizar(nombre)
      const suyos = (regs ?? []).filter((r: any) =>
        idsConocidos.includes(r.id)
        || (!!suNombre && normalizar(r.responsable).includes(suNombre)))

      registros = suyos.filter((r: any) => ABIERTOS.includes(r.estado))

      // Cerrados hace poco: el inspector tiene que verificar en campo que de
      // verdad quedó resuelto antes de darlo por bueno.
      const corte = Date.now() - DIAS_VERIFICACION * 24 * 3600 * 1000
      cerrados = suyos.filter((r: any) => {
        if (!CERRADOS.includes(r.estado)) return false
        const f = r.fecha_ejecucion ?? r.fecha
        return !f || new Date(String(f)).getTime() >= corte
      })
    }
  }

  const mapear = (r: any) => ({
    matriz_registro_id: r.id,
    numero: r.numero,
    fecha: r.fecha ?? null,
    zona: r.zona ?? null,
    descripcion: r.descripcion ?? null,
    propuesta: r.propuesta ?? null,
    estado: r.estado,
    origen: r.origen ?? null,
    responsable: r.responsable ?? null,
    fecha_compromiso: r.fecha_compromiso ?? null,
    fecha_cierre: r.fecha_ejecucion ?? null,
    external_id: r.integracion_external_id ?? null,
  })

  return NextResponse.json({
    empresa, contratista: nombre, nit,
    pendientes: registros.map(mapear),
    cerradas: cerrados.map(mapear),
  })
}
