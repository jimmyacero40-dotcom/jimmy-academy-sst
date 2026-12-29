import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import {
  BALDE_AUTOEVALUACION, MAX_BYTES_EVIDENCIA, TIPOS_EVIDENCIA, evaluacionDeEmpresa, nombreDe, nombreSeguro,
  type Evidencia, type EvidenciaArchivo, type EvidenciaDocumento,
} from '@/lib/autoevaluacion-db'

export const dynamic = 'force-dynamic'

async function filaDelCriterio(evaluacionId: string, codigo: string) {
  const { data } = await supabase
    .from('autoevaluacion_respuestas')
    .select('id, evidencias')
    .eq('evaluacion_id', evaluacionId)
    .eq('codigo', codigo)
    .maybeSingle()
  return data as { id: string; evidencias: Evidencia[] } | null
}

/**
 * Agrega una evidencia a un criterio. Dos formas:
 *  - Un archivo nuevo (multipart, campo «archivo»): se guarda en el balde privado.
 *  - Un documento que ya existe en AgroSafe (JSON con «codigo_documento»): solo se
 *    relaciona por su código; el archivo no se copia.
 */
export async function POST(req: Request, { params }: { params: { id: string; codigo: string } }) {
  const { authorized, user, companyId } = await requierePermiso('autoevaluacion.editar')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const evaluacion = await evaluacionDeEmpresa(params.id, companyId)
  if (!evaluacion) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (evaluacion.estado === 'cerrada') return NextResponse.json({ error: 'Esta autoevaluación ya está cerrada y no se modifica' }, { status: 409 })

  const fila = await filaDelCriterio(params.id, params.codigo)
  if (!fila) return NextResponse.json({ error: 'Criterio no encontrado en esta evaluación' }, { status: 404 })
  const actuales: Evidencia[] = Array.isArray(fila.evidencias) ? fila.evidencias : []
  const ahora = new Date().toISOString()
  const quien = nombreDe(user)

  let nueva: Evidencia
  const tipoEntrada = req.headers.get('content-type') ?? ''

  if (tipoEntrada.includes('multipart/form-data')) {
    const form = await req.formData().catch(() => null)
    const archivo = form?.get('archivo')
    if (!archivo || typeof archivo === 'string') return NextResponse.json({ error: 'Seleccione un archivo' }, { status: 400 })
    if (archivo.size > MAX_BYTES_EVIDENCIA) return NextResponse.json({ error: 'El archivo pasa de 10 MB' }, { status: 400 })
    const extension = TIPOS_EVIDENCIA[archivo.type]
    if (!extension) return NextResponse.json({ error: 'Solo se admiten PDF, Word, Excel o imágenes' }, { status: 400 })

    const id = randomUUID()
    const path = `${companyId ?? 'sin-empresa'}/${params.id}/${params.codigo}/${id}-${nombreSeguro(archivo.name.replace(/\.[^.]+$/, ''))}.${extension}`
    const { error } = await supabase.storage.from(BALDE_AUTOEVALUACION).upload(path, Buffer.from(await archivo.arrayBuffer()), {
      contentType: archivo.type, upsert: false,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    nueva = {
      id, tipo: 'archivo', nombre: archivo.name, path, tamano: archivo.size,
      mime: archivo.type, subida_por: quien, subida_at: ahora,
    } as EvidenciaArchivo
  } else {
    const b = await req.json().catch(() => null)
    const codigoDoc = typeof b?.codigo_documento === 'string' ? b.codigo_documento.trim() : ''
    if (!codigoDoc) return NextResponse.json({ error: 'Indique el documento que se relaciona' }, { status: 400 })

    if (actuales.some(e => e.tipo === 'documento' && e.codigo === codigoDoc)) {
      return NextResponse.json({ error: 'Ese documento ya está relacionado con este criterio' }, { status: 409 })
    }
    const { data: doc } = await supabase
      .from('documentos_controlados')
      .select('codigo, titulo')
      .eq('company_id', companyId ?? '')
      .eq('codigo', codigoDoc)
      .eq('activo', true)
      .maybeSingle()
    if (!doc) return NextResponse.json({ error: 'El documento no existe en AgroSafe' }, { status: 404 })

    nueva = { id: randomUUID(), tipo: 'documento', codigo: doc.codigo, titulo: doc.titulo } as EvidenciaDocumento
  }

  const { error } = await supabase
    .from('autoevaluacion_respuestas')
    .update({ evidencias: [...actuales, nueva], respondida_por: quien, respondida_at: ahora })
    .eq('id', fila.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(nueva, { status: 201 })
}

// Quita una evidencia del criterio. Si era un archivo subido, también sale del balde.
export async function DELETE(req: Request, { params }: { params: { id: string; codigo: string } }) {
  const { authorized, companyId } = await requierePermiso('autoevaluacion.editar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const evaluacion = await evaluacionDeEmpresa(params.id, companyId)
  if (!evaluacion) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (evaluacion.estado === 'cerrada') return NextResponse.json({ error: 'Esta autoevaluación ya está cerrada y no se modifica' }, { status: 409 })

  const eid = new URL(req.url).searchParams.get('eid') ?? ''
  const fila = await filaDelCriterio(params.id, params.codigo)
  if (!fila) return NextResponse.json({ error: 'Criterio no encontrado en esta evaluación' }, { status: 404 })
  const actuales: Evidencia[] = Array.isArray(fila.evidencias) ? fila.evidencias : []
  const quitada = actuales.find(e => e.id === eid)
  if (!quitada) return NextResponse.json({ error: 'La evidencia no existe' }, { status: 404 })

  const { error } = await supabase
    .from('autoevaluacion_respuestas')
    .update({ evidencias: actuales.filter(e => e.id !== eid) })
    .eq('id', fila.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (quitada.tipo === 'archivo') await supabase.storage.from(BALDE_AUTOEVALUACION).remove([quitada.path])
  return NextResponse.json({ ok: true })
}
