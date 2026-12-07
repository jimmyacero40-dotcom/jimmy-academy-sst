// Autenticación server-to-server de la integración con Gestión de Contratistas
// (secreto compartido). Nunca se usa en el frontend.

export function autorizadoIntegracion(req: Request): boolean {
  const secret = process.env.INTEGRACION_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  return auth === `Bearer ${secret}`
}

export function cabecerasIntegracion(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${process.env.INTEGRACION_SECRET ?? ''}`,
  }
}

// Avisa a Gestión de Contratistas el consecutivo / la decisión / el cambio de estado.
export async function notificarGestion(payload: {
  external_id: string; decision?: 'aceptado' | 'rechazado'
  numero?: string; estado_mejora?: string; motivo?: string; responsable?: string
}): Promise<boolean> {
  const url = process.env.GESTION_URL
  if (!url) return false
  try {
    const resp = await fetch(`${url}/api/integracion/webhook`, {
      method: 'POST', headers: cabecerasIntegracion(), body: JSON.stringify(payload),
    })
    return resp.ok
  } catch { return false }
}

// Siguiente consecutivo R-### de la Matriz de Mejoras para una empresa.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function siguienteConsecutivo(supabase: any, companyId: string): Promise<string> {
  const { data } = await supabase.from('matriz_registros').select('numero').eq('company_id', companyId)
  let max = 0
  for (const r of (data ?? [])) { const m = /R-0*(\d+)/i.exec(r.numero ?? ''); if (m) max = Math.max(max, parseInt(m[1], 10)) }
  return `R-${String(max + 1).padStart(2, '0')}`
}
