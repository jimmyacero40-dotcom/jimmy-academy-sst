/**
 * En qué va lo que reportó un trabajador.
 *
 * Él reporta en RePortal y la gestión ocurre en la Matriz de Mejoras. Si el
 * trabajador no ve nada de eso, reportar se siente como echar un papel por
 * debajo de una puerta: la próxima vez no reporta.
 *
 * Por eso el estado del reporte se deriva del hallazgo —no se escribe aparte—:
 * recibido, asignado a alguien, en ejecución, resuelto. Una sola verdad, la de
 * la matriz, contada en palabras del trabajador.
 */

export type PasoReporte = 'enviado' | 'recibido' | 'devuelto' | 'asignado' | 'en_gestion' | 'resuelto'

export interface SeguimientoReporte {
  paso: PasoReporte
  titulo: string
  detalle: string
  /** El número del hallazgo, cuando ya entró a la matriz. */
  numero?: string | null
  responsable?: string | null
  fecha_compromiso?: string | null
  fecha_cierre?: string | null
  que_se_hizo?: string | null
  /** Lo que falta para poder gestionarlo. Solo cuando se devolvió. */
  falta?: string | null
}

/**
 * Los pasos del camino normal.
 *
 * «Devuelto» no está aquí a propósito: no es una etapa más adelante, es un
 * desvío que regresa al principio. Mostrarlo como paso haría creer que el
 * reporte avanzó cuando en realidad se detuvo.
 */
export const PASOS: { id: PasoReporte; label: string }[] = [
  { id: 'enviado',    label: 'Enviado' },
  { id: 'recibido',   label: 'Recibido por SST' },
  { id: 'asignado',   label: 'Asignado' },
  { id: 'en_gestion', label: 'En ejecución' },
  { id: 'resuelto',   label: 'Resuelto' },
]

interface HallazgoMinimo {
  numero: string
  estado: string | null
  responsable: string | null
  fecha_compromiso: string | null
  fecha_ejecucion: string | null
  evidencia_cierre: string | null
  propuesta: string | null
}

const enLetras = (f?: string | null) => {
  if (!f) return null
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? null : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

/**
 * El seguimiento que se le muestra al trabajador.
 *
 * Sin hallazgo todavía, su reporte está recibido y nada más; decirle «en
 * gestión» cuando nadie lo ha mirado sería mentirle.
 */
export function seguimientoDe(
  estadoReporte: string | null | undefined,
  hallazgo: HallazgoMinimo | null,
  /** Lo que SST pidió aclarar, cuando el reporte se devolvió. */
  motivoDevolucion?: string | null,
): SeguimientoReporte {
  /**
   * Devuelto manda sobre todo lo demás.
   *
   * Si falta información, el reporte no está «en revisión» esperando turno:
   * está esperando a que el trabajador conteste. Decirle otra cosa haría que
   * se quedara esperando a que alguien se mueva, cuando quien se tiene que
   * mover es él.
   */
  if (estadoReporte === 'devuelto') {
    return {
      paso: 'devuelto',
      titulo: 'Necesitamos que nos cuente un poco más',
      detalle: motivoDevolucion
        ? 'Para poder gestionarlo nos falta un dato. Responda abajo y vuelve a la bandeja de SST.'
        : 'SST necesita más detalle para poder gestionarlo. Responda abajo con lo que sepa.',
      falta: motivoDevolucion ?? null,
      numero: hallazgo?.numero ?? null,
    }
  }

  if (!hallazgo) {
    return estadoReporte === 'nuevo'
      ? {
          paso: 'enviado',
          titulo: 'Tu reporte llegó',
          detalle: 'Está en la bandeja del área de Seguridad y Salud en el Trabajo, pendiente de revisión.',
        }
      : {
          paso: 'recibido',
          titulo: 'Recibido por SST',
          detalle: 'El área de SST lo está revisando para definir qué se hace.',
        }
  }

  const base = {
    numero: hallazgo.numero,
    responsable: hallazgo.responsable,
    fecha_compromiso: hallazgo.fecha_compromiso,
  }

  if (hallazgo.estado === 'CERRADA') {
    return {
      ...base,
      paso: 'resuelto',
      titulo: 'Resuelto',
      fecha_cierre: hallazgo.fecha_ejecucion,
      que_se_hizo: hallazgo.evidencia_cierre ?? hallazgo.propuesta,
      detalle: hallazgo.fecha_ejecucion
        ? `Se cerró el ${enLetras(hallazgo.fecha_ejecucion)}.`
        : 'Quedó resuelto.',
    }
  }

  if (hallazgo.responsable) {
    const plazo = hallazgo.fecha_compromiso ? ` Fecha comprometida: ${enLetras(hallazgo.fecha_compromiso)}.` : ''
    return {
      ...base,
      paso: hallazgo.estado === 'EN PROCESO' ? 'en_gestion' : 'asignado',
      titulo: hallazgo.estado === 'EN PROCESO' ? 'En ejecución' : `Asignado a ${hallazgo.responsable}`,
      detalle: hallazgo.estado === 'EN PROCESO'
        ? `${hallazgo.responsable} lo está ejecutando.${plazo}`
        : `Quedó a cargo de ${hallazgo.responsable}.${plazo}`,
    }
  }

  return {
    ...base,
    paso: 'recibido',
    titulo: 'Recibido y registrado',
    detalle: `Quedó registrado como mejora ${hallazgo.numero}. Falta asignar quién lo ejecuta.`,
  }
}

/** El estado que debe tener el reporte, según cómo va su hallazgo. */
export function estadoReporteDesdeHallazgo(estadoHallazgo: string | null, tieneResponsable: boolean): string {
  // Si está en la matriz, ya nadie le está pidiendo datos al trabajador.
  if (estadoHallazgo === 'CERRADA') return 'cerrado'
  if (estadoHallazgo === 'EN PROCESO' || tieneResponsable) return 'en_gestion'
  return 'en_revision'
}
