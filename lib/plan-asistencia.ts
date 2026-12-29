/**
 * ¿Esta inscripción ya asistió? Hay dos caminos y los dos cuentan:
 *  - la asistencia marcada a mano en el plan (asistencia = 'asistio');
 *  - la persona completó la capacitación en SSTudio (status = 'completed').
 * Usar solo el primero dejaba en cero a un curso que ya tenía cincuenta personas
 * que lo terminaron y aprobaron.
 */
export function asistio(e: { asistencia?: string | null; status?: string | null }): boolean {
  return e.asistencia === 'asistio' || e.status === 'completed'
}
