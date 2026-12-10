import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId } from '@/lib/get-company'
import { FR20 } from '@/lib/inspecciones'

export const dynamic = 'force-dynamic'

const ROLES = ['superadmin', 'admin', 'analista_sst']
// Cambiar los criterios de un formato cambia lo que se le pregunta a todo el
// que inspeccione: lo maneja quien responde por el sistema.
const ROLES_EDICION = ['superadmin', 'admin']

/** Los formatos sembrados de fábrica. Se crean la primera vez que se entra. */
const DE_FABRICA = [FR20]

/**
 * Los formatos de inspección de la empresa.
 *
 * Un formato nuevo es una fila más, no una pantalla nueva: los criterios
 * viven en el dato. El AVC-FR20 se siembra solo la primera vez, con los
 * mismos 17 criterios del Excel y en el mismo orden, para que el PDF que
 * sale se pueda poner al lado del archivo de siempre.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user || !ROLES.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()
  if (!companyId) return NextResponse.json({ formatos: [] })

  const { data } = await supabase.from('inspeccion_formatos')
    .select('*').eq('company_id', companyId).order('codigo')

  let formatos = data ?? []

  // Siembra: solo lo que falta, comparando por código y versión. Correrlo dos
  // veces no duplica nada.
  const faltan = DE_FABRICA.filter(f => !formatos.some((x: any) =>
    String(x.codigo).toUpperCase() === f.codigo.toUpperCase() && x.version === f.version))
  if (faltan.length) {
    const { data: nuevos } = await supabase.from('inspeccion_formatos')
      .insert(faltan.map(f => ({ ...f, company_id: companyId }))).select('*')
    formatos = [...formatos, ...(nuevos ?? [])]
      .sort((a: any, b: any) => String(a.codigo).localeCompare(String(b.codigo)))
  }

  return NextResponse.json({
    formatos,
    puedeEditar: ROLES_EDICION.includes(user.role),
  })
}

/** Cambia un formato: su nombre, su periodicidad o sus criterios. */
export async function PATCH(req: Request) {
  const user = await getCurrentUser()
  if (!user || !ROLES_EDICION.includes(user.role)) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }
  const companyId = await getActiveCompanyId()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }) }
  const id = String(b?.id ?? '')
  if (!id) return NextResponse.json({ error: 'falta el id' }, { status: 400 })

  const { data: actual } = await supabase.from('inspeccion_formatos')
    .select('id').eq('id', id).eq('company_id', companyId ?? '').maybeSingle()
  if (!actual) return NextResponse.json({ error: 'ese formato no existe' }, { status: 404 })

  // Si ya se usó, cambiarle los criterios dejaría las inspecciones viejas
  // respondiendo preguntas que el formato ya no hace. Se avisa, no se impide:
  // la decisión es del superadministrador.
  const { count } = await supabase.from('inspecciones')
    .select('id', { count: 'exact', head: true }).eq('formato_id', id)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cambios: any = {}
  for (const campo of ['nombre', 'version', 'periodicidad', 'indicaciones']) {
    if (b?.[campo] !== undefined) cambios[campo] = String(b[campo] ?? '').trim() || null
  }
  if (typeof b?.activo === 'boolean') cambios.activo = b.activo
  if (Array.isArray(b?.grupos)) cambios.grupos = b.grupos
  if (Array.isArray(b?.campos_elemento)) cambios.campos_elemento = b.campos_elemento
  if (!Object.keys(cambios).length) {
    return NextResponse.json({ error: 'nada que cambiar' }, { status: 400 })
  }
  if (!cambios.nombre && b?.nombre !== undefined) {
    return NextResponse.json({ error: 'El nombre no puede quedar vacío' }, { status: 400 })
  }

  const { error } = await supabase.from('inspeccion_formatos').update(cambios).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true, inspeccionesQueLoUsan: count ?? 0 })
}
