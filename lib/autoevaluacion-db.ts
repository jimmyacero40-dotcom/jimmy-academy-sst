import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import {
  calcularResultados,
  type CriterioCatalogo,
  type RespuestaCriterio,
} from '@/lib/autoevaluacion'

/** Balde privado donde se guardan los archivos que se suben como evidencia. */
export const BALDE_AUTOEVALUACION = 'autoevaluacion'

/** Tamaño máximo de una evidencia subida: 10 MB. */
export const MAX_BYTES_EVIDENCIA = 10 * 1024 * 1024

/** Tipos de archivo admitidos como evidencia. */
export const TIPOS_EVIDENCIA: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
}

export const CAMPOS_RESPUESTA =
  'codigo, resultado, justificacion, observaciones, evidencias, plan_accion, plan_responsable, plan_fecha, plan_observaciones, respondida_por, respondida_at'

export const CAMPOS_EVALUACION =
  'id, company_id, tipo, titulo, periodo, fecha, base_id, realizado_por, cargo, asesorado_por, cargo_asesor, ciudad, departamento, sector, clase_riesgo, trabajadores_directos, trabajadores_indirectos, estado, puntaje, nivel, resultados, cerrada_at, cerrada_por, creada_por, created_at, updated_at'

export interface EvidenciaArchivo {
  id: string
  tipo: 'archivo'
  nombre: string
  path: string
  tamano: number
  mime: string
  subida_por: string | null
  subida_at: string
}

export interface EvidenciaDocumento {
  id: string
  tipo: 'documento'
  codigo: string
  titulo: string
}

export type Evidencia = EvidenciaArchivo | EvidenciaDocumento

export async function catalogo(): Promise<CriterioCatalogo[]> {
  const { data } = await supabase.from('estandares_criterios').select('*').order('orden')
  return (data ?? []) as CriterioCatalogo[]
}

/** La evaluación, solo si pertenece a la empresa activa. */
export async function evaluacionDeEmpresa(id: string, companyId: string | null) {
  let q = supabase.from('autoevaluaciones').select(CAMPOS_EVALUACION).eq('id', id)
  if (companyId) q = q.eq('company_id', companyId)
  const { data } = await q.maybeSingle()
  return data as any | null
}

export async function respuestasDe(evaluacionId: string) {
  const { data } = await supabase
    .from('autoevaluacion_respuestas')
    .select(CAMPOS_RESPUESTA)
    .eq('evaluacion_id', evaluacionId)
  return (data ?? []) as any[]
}

/** Todo lo que la pantalla necesita de una evaluación, con el resultado calculado. */
export async function cargarDetalle(evaluacionId: string, companyId: string | null) {
  const evaluacion = await evaluacionDeEmpresa(evaluacionId, companyId)
  if (!evaluacion) return null
  const [criterios, respuestas] = await Promise.all([catalogo(), respuestasDe(evaluacionId)])
  const porCodigo = new Map(respuestas.map(r => [r.codigo, r]))
  const resultados = calcularResultados(criterios, respuestas as RespuestaCriterio[])
  return { evaluacion, criterios, respuestas: porCodigo, resultados }
}

export function nombreDe(user: any): string {
  return String(user?.name ?? user?.email ?? 'Usuario')
}

export function fechaValida(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(v + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** Texto recortado; vacío se guarda como null. */
export function texto(v: unknown, max = 2000): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim().slice(0, max)
  return s || null
}

/** Quita lo que el navegador no debería mandar en un nombre de archivo. */
export function nombreSeguro(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'archivo'
}
