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
