/**
 * Lo que se sabe del espacio sin tocar la base: los topes, los escalones de
 * aviso y cómo se escribe un tamaño. Lo usan igual la pantalla y el servidor,
 * así que vive aparte de lo que solo puede correr en el servidor.
 */

/**
 * Los topes del plan contratado, en bytes.
 *
 * Los del plan gratuito de Supabase: medio giga de base y un giga de
 * archivos. Si se pasa a un plan pagado, se cambian aquí o por variable de
 * entorno, sin tocar nada más.
 */
export const TOPE_BASE = Number(process.env.TOPE_BASE_BYTES ?? 500 * 1024 * 1024)
export const TOPE_ARCHIVOS = Number(process.env.TOPE_ARCHIVOS_BYTES ?? 1024 * 1024 * 1024)

/** A partir de dónde conviene avisar, y con qué gravedad. */
export const AVISOS = [
  { desde: 0.90, nivel: 'grave' as const,
    titulo: 'El almacenamiento está casi lleno',
    que: 'Cuando se llene, la plataforma no podrá guardar nada más: ni una inspección, ni una foto, ni un reporte. Hay que ampliar el plan o liberar espacio hoy.' },
  { desde: 0.70, nivel: 'alto' as const,
    titulo: 'El almacenamiento va en siete de cada diez',
    que: 'Conviene ir decidiendo: ampliar el plan, o descargar y dar de baja lo que ya esté archivado.' },
  { desde: 0.50, nivel: 'medio' as const,
    titulo: 'El almacenamiento va por la mitad',
    que: 'Todavía no es urgente, pero ya es hora de mirarlo de vez en cuando.' },
]

export type Avance = {
  /** Lo que ocupa, en bytes. */
  ocupa: number
  /** El tope del plan, en bytes. */
  tope: number
  /** De 0 a 1. */
  parte: number
}

export type Medida = {
  base: Avance
  archivos: Avance
  /** El más lleno de los dos, que es el que manda para avisar. */
  parte: number
  aviso: (typeof AVISOS)[number] | null
  modulos: { nombre: string; ocupa: number; filas: number; borradas: number }[]
  bodegas: { nombre: string; ocupa: number; cuantos: number }[]
  /** Renglones borrados que el motor todavía no ha reciclado. */
  reciclable: number
  archivos_cuantos: number
  medido_en: string
}


/** Para escribirlo donde lo lea una persona: «1,4 MB». */
export function enTamano(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  const u = ['bytes', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(u.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const n = bytes / Math.pow(1024, i)
  return n.toLocaleString('es-CO', {
    maximumFractionDigits: i === 0 || n >= 100 ? 0 : 1,
  }) + ' ' + u[i]
}

