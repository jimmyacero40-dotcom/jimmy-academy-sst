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
