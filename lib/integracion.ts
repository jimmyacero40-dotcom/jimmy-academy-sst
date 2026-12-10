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

/**
 * Lo que de verdad no cumplió, para la descripción de la condición.
 *
 * La plataforma de contratistas mandaba como descripción el CRITERIO de la
 * lista de chequeo —«Materiales almacenados de forma segura», «Se delimita el
 * área»—, que está escrito en positivo y dice qué se exigía, no qué falló.
 * Leído en la matriz no tiene sentido: parece que el hallazgo fuera que las
 * cosas están bien. Y lo que el inspector sí vio llegaba pegado al final de
 * la propuesta («En especial en el bloque 7, donde está el módulo sin
 * señalización»), que es el otro campo y tampoco es su sitio.
 *
 * Aquí se arma la descripción con lo que haya, de lo más concreto a lo más
 * general: lo que el inspector escribió manda, y el criterio queda detrás
 * diciendo contra qué requisito se midió. Si solo llega el criterio —que es
 * lo que pasa mientras la otra plataforma no mande los campos separados—, al
 * menos se dice que ese requisito NO se cumplió, en vez de dejarlo en
 * positivo.
 */
export function descripcionDeHallazgo(h: {
  observacion?: string | null
  criterio?: string | null
  descripcion?: string | null
  respuesta?: string | null
  item?: string | null
}): string {
  const limpio = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ')
  const observacion = limpio(h.observacion)
  // Mientras no manden el criterio aparte, el que llegaba como descripción
  // es el criterio: no se pierde, se pone en su papel.
  const criterio = limpio(h.criterio) || limpio(h.descripcion)
  const respuesta = limpio(h.respuesta).toUpperCase()
  const item = limpio(h.item)

  // «NO CUMPLE» es lo normal; si respondieron otra cosa, se dice cuál.
  const veredicto = !respuesta || /^NO\s*CUMPLE/.test(respuesta) ? 'No cumple' : respuesta

  const partes: string[] = []
  if (criterio) {
    const conPunto = /[.!?]$/.test(criterio) ? criterio : criterio + '.'
    partes.push(`${veredicto}${item ? ` (ítem ${item})` : ''}: ${conPunto}`)
  } else if (observacion) {
    partes.push(`${veredicto}${item ? ` (ítem ${item})` : ''}.`)
  }
  if (observacion) partes.push(/[.!?]$/.test(observacion) ? observacion : observacion + '.')

  return partes.join(' ').trim()
}
