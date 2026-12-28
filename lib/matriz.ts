/**
 * La Matriz de Mejoras dentro de la plataforma.
 *
 * Mismos campos que el Excel AVC-MT08, en el mismo orden y con los mismos
 * nombres: así lo que se sube desde el PDF cae donde debe, y lo que se baja a
 * Excel se pega en el archivo sin acomodar nada.
 *
 * Las fotos no se guardan —pesan y ya están en el Excel—; queda el campo para
 * escribir dónde está la evidencia.
 *
 * Y lo que el Excel calcula con fórmulas se calcula aquí también, no se
 * almacena: un dato calculado que además se guarda termina discrepando de su
 * propia fórmula.
 */

export interface Registro {
  id?: string
  /** Las otras áreas que participan. El responsable de siempre es el principal. */
  responsables_compartidos?: string[] | null
  numero: string
  mes: string | null
  fecha: string | null
  zona: string | null
  tarea: string | null
  descripcion: string | null
  origen: string | null
  tipo_accion: string | null
  propuesta: string | null
  foto_antes: string | null
  prioridad: string | null
  fecha_solicitud: string | null
  responsable: string | null
  fecha_ejecucion: string | null
  foto_despues: string | null
  evidencia_cierre: string | null
  estado: string | null
  observaciones: string | null
  resultado_verificacion: string | null
  accion_eficaz: string | null
  fecha_compromiso: string | null
  nota_interna?: string | null
  /** Frase corta o palabras clave para reconocer el hallazgo. Solo de la plataforma. */
  etiqueta?: string | null
  movido_at?: string | null
  editado_en_plataforma?: string[]
  origen_dato?: string
  asunto?: { id: string; codigo: string | null; titulo: string } | null
}

/** Las columnas, como se llaman en el Excel y en qué grupo van. */
export const COLUMNAS: { campo: keyof Registro; titulo: string; grupo: string; tipo?: 'fecha' | 'texto' | 'largo' | 'lista' | 'compartidos' }[] = [
  { campo: 'numero',       titulo: 'N° REGISTRO',                  grupo: 'Proceso de ingreso' },
  { campo: 'mes',          titulo: 'MES',                          grupo: 'Proceso de ingreso' },
  { campo: 'fecha',        titulo: 'FECHA (DÍA, MES, AÑO)',        grupo: 'Proceso de ingreso', tipo: 'fecha' },
  { campo: 'zona',         titulo: 'ZONA O LUGAR DE HALLAZGO',     grupo: 'Proceso de ingreso' },
  { campo: 'tarea',        titulo: 'TAREA / LABOR',                grupo: 'Proceso de ingreso' },
  { campo: 'descripcion',  titulo: 'DESCRIPCIÓN DE LA CONDICIÓN',  grupo: 'Proceso de ingreso', tipo: 'largo' },
  { campo: 'origen',       titulo: 'ORIGEN O FUENTE DEL HALLAZGO', grupo: 'Proceso de ingreso', tipo: 'lista' },
  { campo: 'tipo_accion',  titulo: 'TIPO DE ACCIÓN',               grupo: 'Proceso de ingreso', tipo: 'lista' },
  { campo: 'propuesta',    titulo: 'PROPUESTA DE MEJORA',          grupo: 'Proceso de ingreso', tipo: 'largo' },
  { campo: 'foto_antes',   titulo: 'FOTOGRAFÍA DEL ANTES',         grupo: 'Proceso de ingreso' },
  { campo: 'prioridad',    titulo: 'PRIORIDAD DE INTERVENCIÓN',    grupo: 'Proceso de ingreso', tipo: 'lista' },
  { campo: 'fecha_solicitud', titulo: 'FECHA DE SOLICITUD U ORDEN DE TRABAJO', grupo: 'Proceso de ingreso', tipo: 'fecha' },

  { campo: 'responsable',     titulo: 'RESPONSABLE DE EJECUCIÓN',  grupo: 'Seguimiento y cierre', tipo: 'lista' },
  { campo: 'responsables_compartidos', titulo: 'RESPONSABLES COMPARTIDOS', grupo: 'Seguimiento y cierre', tipo: 'compartidos' },
  { campo: 'fecha_compromiso', titulo: 'FECHA COMPROMISO',         grupo: 'Seguimiento y cierre', tipo: 'fecha' },
  { campo: 'fecha_ejecucion', titulo: 'FECHA DE EJECUCIÓN',        grupo: 'Seguimiento y cierre', tipo: 'fecha' },
  { campo: 'foto_despues',    titulo: 'FOTOGRAFÍA DEL DESPUÉS',    grupo: 'Seguimiento y cierre' },
  { campo: 'evidencia_cierre', titulo: 'EVIDENCIA DE CIERRE',      grupo: 'Seguimiento y cierre', tipo: 'largo' },
  { campo: 'estado',          titulo: 'ESTADO',                    grupo: 'Seguimiento y cierre', tipo: 'lista' },
  { campo: 'observaciones',   titulo: 'OBSERVACIONES',             grupo: 'Seguimiento y cierre', tipo: 'largo' },

  { campo: 'resultado_verificacion', titulo: 'RESULTADO DE LA VERIFICACIÓN', grupo: 'Verificación', tipo: 'largo' },
  { campo: 'accion_eficaz',          titulo: 'ACCIÓN EFICAZ',                grupo: 'Verificación', tipo: 'lista' },
]

/** Lo que se escoge de una lista, para que no haya quince formas de lo mismo. */
export const OPCIONES: Record<string, string[]> = {
  // «NO VIABLE» es un cierre con su propio significado: se estudió y no se
  // puede hacer. Sin ese estado, esos hallazgos quedaban como ABIERTA para
  // siempre y ensuciaban el conteo de lo que de verdad está pendiente.
  estado: ['ABIERTA', 'EN PROCESO', 'NO VIABLE', 'CERRADA'],
  prioridad: ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA'],
  tipo_accion: ['CORRECTIVA', 'PREVENTIVA', 'MEJORA', 'INTERVENCIÓN', 'ORDEN DE TRABAJO'],
  accion_eficaz: ['SI', 'NO', 'EN VERIFICACIÓN'],
  /*
   * De dónde salió el hallazgo.
   *
   * «INVESTIGACIONES DE EVENTOS NO DESEADOS» reemplaza a la investigación de
   * accidente y a la de AT/IT: era la misma fuente partida en dos, y el
   * nombre de ahora cubre también lo que no terminó en lesión.
   *
   * Las actividades de cada comité van separadas porque es lo que permite que
   * el comité vea en la matriz lo suyo y escriba sus avances.
   */
  origen: [
    'ACTIVIDADES DEL COPASST', 'ACTIVIDADES DE SST', 'INSPECCIÓN A CONTRATISTAS',
    'ACTIVIDADES DE LA BRIGADA DE EMERGENCIAS', 'ACTIVIDADES DEL COMITÉ DE CONVIVENCIA',
    'ACTIVIDADES DEL COMITÉ VIAL',
    'INSPECCIONES DE SEGURIDAD', 'MATRIZ DE PELIGROS', 'REVISIÓN DOCUMENTAL',
    'DIAGNÓSTICO DEL SG-SST', 'OBSERVACIÓN DEL SISTEMA', 'GESTIÓN DEL SG-SST',
    'INVESTIGACIONES DE EVENTOS NO DESEADOS', 'ANÁLISIS DE VULNERABILIDAD',
    'REPORTE DE CONDICIÓN INSEGURA', 'REPORTE DE ACTO INSEGURO',
    'REHÚSO DE ACTIVIDAD', 'AUDITORÍA INTERNA', 'AUDITORÍA EXTERNA',
    'SIMULACRO', 'OTRO',
  ],
  responsable: [
    'SST', 'MANTENIMIENTO', 'GERENCIA', 'ALMACÉN', 'TALENTO HUMANO',
    'CONTRATISTA', 'SUPERVISOR', 'JEFE DE ÁREA MIPE', 'JEFE DE ÁREA MIRFE',
  ],
}

/**
 * Un hallazgo que ya no está pendiente.
 *
 * «CERRADA» es que se hizo; «NO VIABLE» es que se estudió y no se puede
 * hacer. Son cierres distintos pero los dos dejan de ser trabajo pendiente:
 * si «NO VIABLE» contara como abierto, seguiría apareciendo en los vencidos y
 * en lo que gerencia tiene por decidir, que es justo de lo que se quería sacar.
 */
/**
 * Lo que va en la casilla de responsable, en el Excel y donde se necesite:
 * la principal y las compartidas, cada una con su etiqueta.
 */
export function textoResponsables(principal: string | null | undefined, compartidas: string[] | null | undefined): string {
  const otros = (compartidas ?? []).filter(Boolean)
  const lineas: string[] = []
  if (principal) lineas.push(`Responsabilidad principal: ${principal}`)
  if (otros.length) lineas.push(`Responsabilidades compartidas: ${otros.join(', ')}`)
  return lineas.join('\n')
}

export const estaCerrado = (estado: string | null | undefined) =>
  estado === 'CERRADA' || estado === 'NO VIABLE'

export const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']

export function hoyCol(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

const aDia = (f: string) => Math.floor(Date.parse(f + 'T12:00:00Z') / 86400000)

/** Cuántos días lleva abierta; si cerró, cuántos tardó. */
export function diasAbierta(r: Registro): number | null {
  if (!r.fecha) return null
  const hasta = estaCerrado(r.estado) && r.fecha_ejecucion ? r.fecha_ejecucion : hoyCol()
  return Math.max(0, aDia(hasta) - aDia(r.fecha))
}

/** Días de atraso contra la fecha comprometida. */
export function diasAtraso(r: Registro): number {
  if (!r.fecha_compromiso || estaCerrado(r.estado)) return 0
  return Math.max(0, aDia(hoyCol()) - aDia(r.fecha_compromiso))
}

/** Si cerró tarde, cuántos días se pasó. */
export function diasDeMas(r: Registro): number {
  if (!estaCerrado(r.estado) || !r.fecha_compromiso || !r.fecha_ejecucion) return 0
  return Math.max(0, aDia(r.fecha_ejecucion) - aDia(r.fecha_compromiso))
}

export const TRAMOS = ['0-7 días', '8-15 días', '16-30 días', '31-60 días', 'Más de 60 días']

export function antiguedad(r: Registro): string | null {
  const d = diasAbierta(r)
  if (d === null) return null
  if (d <= 7) return TRAMOS[0]
  if (d <= 15) return TRAMOS[1]
  if (d <= 30) return TRAMOS[2]
  if (d <= 60) return TRAMOS[3]
  return TRAMOS[4]
}

/**
 * La alerta gerencial, calculada igual que en el Excel pero sin olvidos.
 *
 * «Sin plazo» es una alerta y no un vacío: un hallazgo abierto sin fecha
 * comprometida no puede estar atrasado nunca, y así se vuelve invisible.
 */
export function alertaDe(r: Registro): { clave: string; label: string; color: string } | null {
  if (estaCerrado(r.estado)) {
    const tarde = diasDeMas(r)
    return tarde > 0
      ? { clave: 'cerrada_tarde', label: `Cerrada ${tarde} d tarde`, color: '#F59E0B' }
      : { clave: 'cerrada', label: 'Cerrada', color: '#10B981' }
  }
  const atraso = diasAtraso(r)
  if (atraso > 0) return { clave: 'vencida', label: `Vencida ${atraso} d`, color: '#DC2626' }
  if (!r.fecha_compromiso) return { clave: 'sin_plazo', label: 'Sin fecha compromiso', color: '#F59E0B' }
  if (!r.responsable) return { clave: 'sin_responsable', label: 'Sin responsable', color: '#F59E0B' }
  return { clave: 'al_dia', label: 'Al día', color: '#3B82F6' }
}

/** El mes en letras, para la columna MES del Excel. */
export function mesDe(fecha: string | null): string | null {
  if (!fecha) return null
  const m = Number(fecha.slice(5, 7))
  return MESES[m - 1] ?? null
}

/* ── Agrupar lo que se parece ───────────────────────────────────────── */

const VACIAS = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'y', 'o', 'en', 'un', 'una', 'para',
  'con', 'sin', 'por', 'se', 'que', 'al', 'su', 'sus', 'no', 'es', 'son',
  'the', 'a', 'e', 'segun', 'sobre', 'como', 'hay', 'esta', 'este', 'esto',
])

/**
 * Una palabra, llevada a una forma en la que dos maneras de escribirla caen en
 * la misma.
 *
 * El trabajador escribe en el celular, de afán y como suena: «sanja» por
 * «zanja», «lecionarse» por «lesionarse», «puentes» donde la matriz dice
 * «puente». Si se comparan letra por letra, dos reportes del mismo hueco no
 * se parecen en nada. Se igualan las confusiones de siempre del español
 * hablado —s/z/c, b/v, y/ll, la hache que no suena— y se recorta el plural.
 */
function raiz(p: string): string {
  let r = p
    .replace(/h/g, '')
    .replace(/[zc]/g, 's')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/qu/g, 'k')
  // El plural y los sufijos que no cambian de qué se habla.
  r = r.replace(/(es|s)$/, '')
  return r
}

function palabras(t: string | null): Set<string> {
  if (!t) return new Set()
  return new Set(
    t.toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9ñ ]/g, ' ')
      .split(/\s+/)
      .filter(p => p.length > 3 && !VACIAS.has(p))
      .map(raiz)
      .filter(p => p.length > 2)
  )
}

/**
 * Cuánto vale cada palabra, según lo rara que sea en la matriz.
 *
 * Que dos hallazgos digan «trabajo», «área» o «personal» no dice nada: lo dice
 * media matriz. Que los dos digan «zanja» o «gasolina» sí. Sin esto, un
 * reporte corto de tres palabras saca el mismo puntaje contra cualquiera y el
 * aviso de parecidos se vuelve ruido que nadie mira.
 */
export function pesosDe(registros: Registro[]): Map<string, number> {
  const enCuantos = new Map<string, number>()
  for (const r of registros) {
    palabras(`${r.descripcion ?? ''} ${r.propuesta ?? ''} ${r.tarea ?? ''}`)
      .forEach(p => enCuantos.set(p, (enCuantos.get(p) ?? 0) + 1))
  }
  const total = Math.max(1, registros.length)
  const pesos = new Map<string, number>()
  enCuantos.forEach((n, p) => pesos.set(p, Math.log(total / n) / Math.log(total)))
  return pesos
}

/** Qué tan parecidos son dos registros, de 0 a 1. */
export function parecido(a: Registro, b: Registro, pesos?: Map<string, number>): number {
  const pa = palabras(`${a.descripcion ?? ''} ${a.propuesta ?? ''} ${a.tarea ?? ''}`)
  const pb = palabras(`${b.descripcion ?? ''} ${b.propuesta ?? ''} ${b.tarea ?? ''}`)
  if (!pa.size || !pb.size) return 0

  // Con pesos, una palabra rara compartida vale más que cinco comunes.
  const valor = (p: string) => pesos ? (pesos.get(p) ?? 1) : 1
  let comunes = 0, pesoA = 0, pesoB = 0
  pa.forEach(p => { pesoA += valor(p); if (pb.has(p)) comunes += valor(p) })
  pb.forEach(p => { pesoB += valor(p) })
  // Se divide por el más corto de los dos.
  //
  // Si se dividiera siempre por el reporte, escribir más lo haría parecerse
  // menos: el trabajador que además propone una solución salía castigado por
  // dar más contexto, justo al revés de lo que uno quiere.
  const menor = Math.min(pesoA, pesoB)
  const texto = menor ? comunes / menor : 0

  /*
   * El sitio pesa, y no solo cuando está escrito igual.
   *
   * La matriz dice «BLOQUES 1 AL 7» y el trabajador escribe «frente a los
   * bloques»: es el mismo sitio y antes no se parecía en nada porque se
   * comparaba la cadena completa. Se comparan las palabras del lugar, y
   * escribirlo idéntico sigue valiendo más.
   */
  const za = palabras(a.zona), zb = palabras(b.zona)
  let zonaComun = 0, zonaMenor = 0
  if (za.size && zb.size) {
    let pza = 0, pzb = 0
    za.forEach(p => { pza += valor(p); if (zb.has(p)) zonaComun += valor(p) })
    zb.forEach(p => { pzb += valor(p) })
    zonaMenor = Math.min(pza, pzb)
  }
  const zonaTexto = zonaMenor ? (zonaComun / zonaMenor) * 0.15 : 0

  const mismaZona = a.zona && b.zona && a.zona === b.zona ? 0.2 : 0
  const mismoOrigen = a.origen && b.origen && a.origen === b.origen ? 0.1 : 0
  const mismoResp = a.responsable && b.responsable && a.responsable === b.responsable ? 0.05 : 0

  return Math.min(1, texto * 0.75 + zonaTexto + mismaZona + mismoOrigen + mismoResp)
}

export interface GrupoSugerido {
  titulo: string
  zona: string | null
  origen: string | null
  responsable: string | null
  numeros: string[]
  prioridad: string | null
  fuerza: number
}

/**
 * Propone grupos de hallazgos que se parecen.
 *
 * No decide nada: sugiere. Es el trabajo tedioso —leer ciento y pico de
 * hallazgos y ver cuáles son el mismo tema— hecho de antemano, para que la
 * persona confirme o corrija en vez de empezar de cero.
 */
export function sugerirGrupos(registros: Registro[], umbral = 0.38): GrupoSugerido[] {
  const pesos = pesosDe(registros)
  const abiertos = registros.filter(r => !estaCerrado(r.estado) && !r.asunto)
  const sinUsar = new Set(abiertos.map(r => r.numero))
  const grupos: GrupoSugerido[] = []

  const porNumero = new Map(abiertos.map(r => [r.numero, r]))

  for (const semilla of abiertos) {
    if (!sinUsar.has(semilla.numero)) continue
    sinUsar.delete(semilla.numero)

    const juntos = [semilla]
    for (const otro of abiertos) {
      if (!sinUsar.has(otro.numero)) continue
      if (parecido(semilla, otro, pesos) >= umbral) {
        juntos.push(otro)
        sinUsar.delete(otro.numero)
      }
    }
    if (juntos.length < 2) continue

    // El título sale de la zona y de las palabras que más se repiten: es un
    // punto de partida para que la persona lo escriba bien.
    const cuenta = new Map<string, number>()
    for (const r of juntos) {
      palabras(`${r.descripcion ?? ''} ${r.propuesta ?? ''}`).forEach(p =>
        cuenta.set(p, (cuenta.get(p) ?? 0) + 1))
    }
    const clave = [...cuenta.entries()]
      .filter(([, n]) => n >= Math.ceil(juntos.length / 2))
      .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => p)

    const prioridades = juntos.map(r => r.prioridad).filter(Boolean) as string[]
    const orden = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA']
    const mayor = orden.find(p => prioridades.includes(p)) ?? null

    grupos.push({
      titulo: [juntos[0].zona, clave.join(' ')].filter(Boolean).join(' · ') || 'Hallazgos relacionados',
      zona: juntos[0].zona,
      origen: juntos[0].origen,
      responsable: juntos[0].responsable,
      numeros: juntos.map(r => r.numero),
      prioridad: mayor,
      fuerza: Math.round(
        (juntos.slice(1).reduce((s, r) => s + parecido(juntos[0], r, pesos), 0) / (juntos.length - 1)) * 100),
    })
  }

  // Primero los grupos grandes y más parecidos: son los que más trabajo ahorran.
  return grupos.sort((a, b) => b.numeros.length - a.numeros.length || b.fuerza - a.fuerza)
}
