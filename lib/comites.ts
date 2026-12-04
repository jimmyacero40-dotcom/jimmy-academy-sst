/**
 * Los comités de la empresa, y lo que la ley espera de cada uno.
 *
 * Son cuatro y el formato AVC-FR46 los nombra: vigía o COPASST, comité de
 * convivencia laboral, brigadas de emergencia y comité vial. Comparten el
 * mismo formato de acta, así que comparten módulo; lo que cambia es cada
 * cuánto deben reunirse y si lo que tratan es reservado.
 */

export type TipoComite = 'copasst' | 'convivencia' | 'brigadas' | 'vial'

export const TIPOS_COMITE: Record<TipoComite, {
  label: string
  corto: string
  color: string
  /** Cada cuántos días debe sesionar. */
  periodicidad: number
  /** Si lo que trata es confidencial por ley. */
  reservado: boolean
  sustento: string
}> = {
  copasst: {
    label: 'COPASST', corto: 'COPASST', color: '#2563EB',
    periodicidad: 30, reservado: false,
    sustento: 'Se reúne una vez al mes (Resolución 2013 de 1986).',
  },
  convivencia: {
    label: 'Comité de Convivencia Laboral', corto: 'Convivencia', color: '#8B5CF6',
    periodicidad: 30, reservado: true,
    sustento: 'Se reúne una vez al mes. Sus actas son confidenciales '
      + '(Resolución 3461 de 2025): trata casos con nombres de personas.',
  },
  brigadas: {
    label: 'Brigadas de Emergencia', corto: 'Brigadas', color: '#DC2626',
    periodicidad: 60, reservado: false,
    sustento: 'Se reúne para preparar y evaluar la respuesta ante emergencias.',
  },
  vial: {
    label: 'Comité de Seguridad Vial', corto: 'Vial', color: '#F59E0B',
    periodicidad: 90, reservado: false,
    sustento: 'Se reúne trimestralmente (Resolución 1565 de 2014).',
  },
}

/** El papel que ocupa dentro del comité. */
export const ROLES_COMITE = [
  'PRESIDENTE',
  'SECRETARIO',
  'REPRESENTANTE DEL EMPLEADOR',
  'REPRESENTANTE DE LOS TRABAJADORES',
  'BRIGADISTA',
  'INTEGRANTE',
]

/**
 * Principal o suplente, que es cosa aparte del papel.
 *
 * Alguien puede ser representante de los trabajadores y ser suplente: el papel
 * dice qué representa, la condición dice si va a sesionar. A las reuniones van
 * los principales, y por eso el quórum se cuenta sobre ellos.
 */
export const CONDICIONES_COMITE = [
  { id: 'principal', label: 'Principal' },
  { id: 'suplente',  label: 'Suplente' },
]

export interface Integrante {
  user_id: string
  nombre: string
  cedula: string | null
  cargo: string | null
  rol_comite: string | null
  condicion_comite: 'principal' | 'suplente' | null
}

export interface Comite {
  id: string
  tipo: TipoComite
  nombre: string
  group_id: string | null
  cuenta_id: string | null
  grupo_nombre: string | null
  vigencia_inicio: string | null
  vigencia_fin: string | null
  documento_codigo: string | null
  documento_fecha: string | null
  periodicidad_dias: number
  reservado: boolean
  activo: boolean
  integrantes: Integrante[]
  /** Cuándo fue la última reunión y cuándo tocaría la siguiente. */
  ultima_reunion: string | null
  proxima_reunion: string | null
  dias_sin_reunirse: number | null
}

const hoy = () => new Date().toISOString().slice(0, 10)

/**
 * La vigencia dura dos años.
 *
 * Tanto el COPASST como el comité de convivencia se conforman por dos años. Se
 * calcula del inicio para no escribirlo, pero queda editable: un comité se
 * puede reconformar antes si alguien se retira.
 */
export function finDeVigencia(inicio: string | null | undefined): string | null {
  if (!inicio) return null
  const d = new Date(String(inicio).slice(0, 10) + 'T12:00:00')
  if (isNaN(d.getTime())) return null
  d.setFullYear(d.getFullYear() + 2)
  d.setDate(d.getDate() - 1)        // el día anterior a cumplir los dos años
  return d.toISOString().slice(0, 10)
}

/** Cuántos días faltan para que venza la vigencia. Negativo si ya venció. */
export function diasParaVencer(c: Pick<Comite, 'vigencia_fin'>): number | null {
  if (!c.vigencia_fin) return null
  const f = new Date(String(c.vigencia_fin).slice(0, 10) + 'T12:00:00').getTime()
  return Math.floor((f - new Date(hoy() + 'T12:00:00').getTime()) / 86400000)
}

export interface AlertaComite { clave: string; label: string; color: string }

/**
 * Lo que hay que mirar de un comité, en orden de gravedad.
 *
 * Son las tres cosas que pregunta una auditoría: si está vigente, si se está
 * reuniendo como debe y si tiene el documento que lo respalda.
 */
export function alertasDeComite(c: Comite): AlertaComite[] {
  const salida: AlertaComite[] = []
  if (!c.activo) return salida

  const vence = diasParaVencer(c)
  if (vence !== null && vence < 0) {
    salida.push({ clave: 'vencido', label: `Vigencia vencida hace ${-vence} días`, color: '#DC2626' })
  } else if (vence !== null && vence <= 60) {
    salida.push({ clave: 'por_vencer', label: `Vence en ${vence} días`, color: '#F59E0B' })
  }

  const sin = c.dias_sin_reunirse
  if (sin !== null && sin > c.periodicidad_dias) {
    salida.push({
      clave: 'sin_reunirse',
      label: c.ultima_reunion
        ? `${sin} días sin reunirse`
        : 'Sin reuniones registradas',
      color: sin > c.periodicidad_dias * 2 ? '#DC2626' : '#F59E0B',
    })
  }

  if (!c.documento_codigo) {
    salida.push({ clave: 'sin_documento', label: 'Sin documento de conformación', color: '#F59E0B' })
  }
  if (!c.integrantes.length) {
    salida.push({ clave: 'sin_integrantes', label: 'Sin integrantes', color: '#DC2626' })
  }

  return salida
}

/**
 * El quórum, calculado y no escrito.
 *
 * Se cuenta sobre los principales, no sobre todos los integrantes. El comité
 * de convivencia tiene cuatro —dos principales y dos suplentes— y a las
 * reuniones van los dos principales: contando los cuatro, el mínimo daría
 * tres y el comité nunca tendría quórum aunque fuera completo.
 *
 * Si nadie marcó la condición, se cuentan todos: es lo que había antes y es
 * mejor que no dar ningún número.
 */
export function quorum(integrantes: Integrante[], asistentes = 0) {
  const marcados = integrantes.filter(i => i.condicion_comite)
  const base = marcados.length
    ? integrantes.filter(i => i.condicion_comite === 'principal')
    : integrantes
  const minimo = base.length > 0 ? Math.floor(base.length / 2) + 1 : 0
  return {
    minimo,
    principales: base.length,
    sobrePrincipales: marcados.length > 0,
    hay: base.length > 0 && asistentes >= minimo,
  }
}

/* ────────────────────────────────────────────────────────────────────────── */

/**
 * El compromiso de un acta, visto en el punto 4 de las siguientes.
 *
 * Es el mismo registro arrastrado, no una copia: así el número de la matriz,
 * el responsable y el acta de origen siguen siendo los mismos que se
 * aprobaron, y cerrar una vez lo cierra en todas.
 */
export interface CompromisoArrastrado {
  id: string
  reunion_id: string
  accion: string
  responsable: string | null
  fecha_compromiso: string | null
  evidencia: string | null
  estado_solicitud: string | null
  matriz_numero: string | null
  motivo_rechazo: string | null
  cerrado_en_reunion_id: string | null
  cerrado_nota: string | null
  /** Del acta de origen. */
  acta?: string | null
  fecha_acta?: string | null
  /** Del hallazgo en la matriz, cuando tiene número. */
  estado_hallazgo?: string | null
  responsable_hallazgo?: string | null
}

/** Un hallazgo cerrado en la matriz ya no se arrastra. */
export const CERRADO_EN_MATRIZ = ['CERRADA', 'NO VIABLE']

/**
 * El estado del compromiso, como se lee en la columna ESTADO del punto 4.
 *
 * Cuando tiene número de la matriz, el estado es el del hallazgo: si SST lo
 * cerró allá, aquí sale cerrado sin que el comité toque nada. Si no llegó a la
 * matriz, el estado es el de su trámite.
 */
export function estadoDeCompromiso(c: CompromisoArrastrado): string {
  if (c.cerrado_en_reunion_id) return 'CERRADO'
  if (c.matriz_numero) return c.estado_hallazgo ?? 'EN LA MATRIZ'
  if (c.estado_solicitud === 'rechazado') return 'NO APROBADO'
  if (c.estado_solicitud === 'sin_tramite') return 'ACUERDO INTERNO'
  return 'EN REVISIÓN'
}

/**
 * Lo que va en la columna OBSERVACIONES del punto 4.
 *
 * El formato espera ahí el identificador de la Matriz de Mejoras, escrito
 * completo para que no se confunda con el número del acta: COPASST-2026-001 es
 * el acta, R-116 es el registro.
 */
export function observacionDeCompromiso(c: CompromisoArrastrado): string {
  if (c.matriz_numero) return `REGISTRO N.º ${c.matriz_numero} – MATRIZ DE MEJORAS`
  if (c.estado_solicitud === 'rechazado') {
    return `No aprobado por SST${c.motivo_rechazo ? `: ${c.motivo_rechazo}` : ''}`
  }
  if (c.estado_solicitud === 'sin_tramite') return 'Acuerdo interno del comité, sin registro en la matriz'
  return 'Pendiente de revisión por SST'
}

/**
 * ¿Este compromiso se arrastra al punto 4 del acta que se está haciendo?
 *
 * Se arrastra mientras siga abierto. El que se cerró se queda en el acta donde
 * se informó el cierre —ahí está la constancia— y no vuelve a aparecer en las
 * siguientes. Lo no aprobado por SST tampoco se arrastra: ya tuvo su decisión.
 */
export function seArrastra(c: CompromisoArrastrado, reunionActual: string): boolean {
  if (c.reunion_id === reunionActual) return false       // los de hoy van en el punto 7
  if (c.estado_solicitud === 'rechazado') return false
  if (c.cerrado_en_reunion_id) return c.cerrado_en_reunion_id === reunionActual
  return true
}

/**
 * ¿Ya está cerrado el asunto de fondo, aunque nadie lo haya informado todavía?
 *
 * Sirve para dos cosas: mostrarlo como CERRADO en el acta que lo informa, y
 * sellarlo al firmar esa acta para que no siga arrastrándose.
 */
export function cierreSinInformar(c: CompromisoArrastrado): boolean {
  if (c.cerrado_en_reunion_id) return false
  return !!c.matriz_numero && CERRADO_EN_MATRIZ.includes(String(c.estado_hallazgo ?? ''))
}

/**
 * El origen con el que entra a la Matriz de Mejoras lo que decide un comité.
 *
 * Es lo que después le permite al comité ver lo suyo en la matriz: busca por
 * este origen. Por eso no todos entran como «COMITÉ», que no distinguía cuál.
 */
export function origenDeComite(tipo: string | null | undefined): string {
  switch (tipo) {
    case 'convivencia': return 'ACTIVIDADES DEL COMITÉ DE CONVIVENCIA'
    case 'brigadas':    return 'ACTIVIDADES DE LA BRIGADA DE EMERGENCIAS'
    case 'vial':        return 'ACTIVIDADES DEL COMITÉ VIAL'
    default:            return 'ACTIVIDADES DEL COPASST'
  }
}
