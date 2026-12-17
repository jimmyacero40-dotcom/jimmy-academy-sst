import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import {
  FR20, FR21, FR22, FR23, FR24, FR25, FR26, FR27, FR28, FR29, FR30, FR31, FR34, FR42, FR116,
} from '@/lib/inspecciones'

export const dynamic = 'force-dynamic'

const ROLES = ['superadmin', 'admin', 'analista_sst']
// Cambiar los criterios de un formato cambia lo que se le pregunta a todo el
// que inspeccione: lo maneja quien responde por el sistema.
const ROLES_EDICION = ['superadmin', 'admin']

/** Los formatos sembrados de fábrica. Se crean la primera vez que se entra. */
const DE_FABRICA = [FR20, FR21, FR22, FR23, FR24, FR25, FR26, FR27, FR28, FR29, FR30, FR31,
  FR34, FR42, FR116]

/**
 * Los formatos de inspección de la empresa.
 *
 * Un formato nuevo es una fila más, no una pantalla nueva: los criterios
 * viven en el dato. El AVC-FR20 se siembra solo la primera vez, con los
 * mismos 17 criterios del Excel y en el mismo orden, para que el PDF que
 * sale se pueda poner al lado del archivo de siempre.
 */
export async function GET() {
  const autorizacion = await requierePermiso('inspecciones.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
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
    // Todos los objetos de un insert en bloque tienen que traer las mismas
    // claves: si uno lleva los cortes de su hoja y otro no, PostgREST lo
    // rechaza entero. Se completan con nulos los que no las usan.
    const claves = new Set<string>()
    for (const f of faltan) for (const k of Object.keys(f)) claves.add(k)

    // Con qué llenar la clave que a un formato le falta. Las columnas de
    // sí/no no admiten nulo, así que esas van en false.
    const vacio = (clave: string) => {
      for (const f of faltan) {
        const v = (f as Record<string, unknown>)[clave]
        if (typeof v === 'boolean') return false
      }
      return null
    }

    const parejos = faltan.map(f => {
      const fila: Record<string, unknown> = { company_id: companyId }
      for (const k of claves) {
        const v = (f as Record<string, unknown>)[k]
        fila[k] = v === undefined || v === null ? vacio(k) : v
      }
      return fila
    })
    const { data: nuevos, error: errSiembra } = await supabase
      .from('inspeccion_formatos').insert(parejos).select('*')
    if (errSiembra) console.error('[inspecciones] no se pudo sembrar:', errSiembra.message)
    formatos = [...formatos, ...(nuevos ?? [])]
      .sort((a: any, b: any) => String(a.codigo).localeCompare(String(b.codigo)))
  }

  // Un formato ya sembrado no se entera de las correcciones que se le hagan
  // al dibujo de la hoja, porque la siembra solo mira si el código existe.
  // Por eso el dibujo lleva número de revisión: si el guardado va atrás, se
  // pone al día solo al leerlo.
  //
  // Esto se cambia solo del dibujo —columnas, lámina y fechas del documento—.
  // Los criterios y las indicaciones no se tocan: eso es lo que él puede
  // haber cambiado, y pisárselo sería perderle el trabajo.
  for (const f of formatos) {
    const base = DE_FABRICA.find(x =>
      x.codigo.toUpperCase() === String((f as any).codigo).toUpperCase()
      && x.version === (f as any).version)
    if (!base) continue
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parches: any = {}
    const atrasado = ((f as any).revision ?? 0) < (base.revision ?? 0)

    if (atrasado || !((f as any).columnas_elemento ?? []).length) {
      parches.columnas_elemento = base.columnas_elemento
      parches.revision = base.revision
    }
    // La forma de la hoja —cómo se dibuja y cuántos renglones trae— también
    // es del dibujo, no contenido que él edite.
    if (atrasado) {
      parches.orientacion = base.orientacion
      // Cómo reparte la hoja: es parte del dibujo, no de lo que él edita.
      parches.cortes_v = base.cortes_v ?? null
      parches.cortes_t = base.cortes_t ?? null
      parches.cortes_f = base.cortes_f ?? null
      parches.cortes_h = base.cortes_h ?? null
      parches.criterios_nombrables = base.criterios_nombrables ?? false
      parches.aplica_por_grupo = base.aplica_por_grupo ?? false
      parches.filas_elemento = base.filas_elemento
      parches.revision = base.revision
      // Las indicaciones y la periodicidad van tal cual las trae el Excel:
      // si se corrigieron aquí, tienen que llegar al formato sembrado.
      parches.indicaciones = base.indicaciones
      parches.periodicidad = base.periodicidad
      parches.nombre = base.nombre
      parches.fecha_responsable = base.fecha_responsable
      // De qué sale cada renglón: unos formatos salen del inventario y
      // otros se llenan a mano, y eso es parte del formato.
      parches.tipo_recurso = base.tipo_recurso ?? null
      parches.columnas_elemento = base.columnas_elemento ?? []
      // Cómo se responde cada grupo es parte de la forma de la hoja, no del
      // contenido: se pone al día sin tocar los criterios que él escribió.
      const porId = new Map((base.grupos ?? []).map(g => [g.id, g.respuesta]))
      const guardados = ((f as any).grupos ?? []).map((g: any) =>
        porId.has(g.id) ? { ...g, respuesta: porId.get(g.id) } : g)

      // Un bloque del formato original que falte se añade donde va. Es para
      // corregir una lectura incompleta del Excel: lo que él escribió no se
      // toca, y un bloque que él haya quitado a propósito no vuelve, porque
      // esto solo corre cuando sube el número de revisión.
      const tiene = new Set(guardados.map((g: any) => String(g.id)))
      parches.grupos = (base.grupos ?? []).reduce((lista: any[], g, i) => {
        if (tiene.has(g.id)) return lista
        lista.splice(Math.min(i, lista.length), 0, g)
        return lista
      }, [...guardados])
    }
    if (atrasado || !(f as any).pie_imagen) {
      if (base.pie_imagen) {
        parches.pie_imagen = base.pie_imagen
        parches.pie_titulo = base.pie_titulo
      }
    }
    if (atrasado || !(f as any).fecha_responsable) {
      if (base.fecha_responsable) parches.fecha_responsable = base.fecha_responsable
    }

    if (Object.keys(parches).length) {
      await supabase.from('inspeccion_formatos').update(parches).eq('id', (f as any).id)
      Object.assign(f as any, parches)
    }
  }


  return NextResponse.json({
    formatos,
    puedeEditar: ROLES_EDICION.includes(user.role),
  })
}

/** Cambia un formato: su nombre, su periodicidad o sus criterios. */
export async function PATCH(req: Request) {
  const autorizacion = await requierePermiso('inspecciones.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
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
