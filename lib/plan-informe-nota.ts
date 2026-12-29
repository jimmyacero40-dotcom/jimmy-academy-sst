/**
 * Las frases que explican el informe, en un solo lugar para que la pantalla y
 * el PDF digan lo mismo.
 *
 * Evaluados y aprobados no son lo mismo: evaluado es quien tiene una calificación
 * guardada; aprobado es quien sacó 70 o más. Alguien puede completar el curso con
 * menos de 70 (en SSTudio se da por aprobado desde el 60 %), recibir el certificado,
 * y aun así quedar como evaluado y no como aprobado en el plan.
 */

export const UMBRAL_APROBACION = 70

/** Lo que significa cada columna; sirve para la pantalla y para el PDF. */
export const DEFINICIONES: string[] = [
  `Evaluados: personas con una calificación registrada en el curso.`,
  `Aprobados: evaluados que sacaron ${UMBRAL_APROBACION} o más.`,
  `Cohesión = aprobados ÷ evaluados.`,
]

/**
 * Si hay evaluados que no llegaron a 70, dice cuántos y por qué no cuentan como
 * aprobados. Si todos los evaluados aprobaron, no hace falta nota y devuelve null.
 */
export function notaEvaluadosSinAprobar(evaluados: number, aprobados: number): string | null {
  const sinAprobar = evaluados - aprobados
  if (sinAprobar <= 0) return null
  const personas = sinAprobar === 1 ? '1 persona' : `${sinAprobar} personas`
  const verbo = sinAprobar === 1 ? 'sacó' : 'sacaron'
  return `${personas} ${verbo} menos de ${UMBRAL_APROBACION}. Figuran como evaluadas, pero no como aprobadas, por eso la cohesión no llega a 100 %.`
}
