// ─── Análisis de la identificación de peligros ────────────────────────
// Lo que el PDF y la pantalla dicen sobre las respuestas. Todo sale de reglas
// y de un diccionario de temas por clase de peligro (GTC 45): no se manda
// ningún texto a un servicio externo, porque son respuestas de personas.
//
// Dos cosas que el análisis no hace: no diagnostica a nadie y no reemplaza
// la matriz. Dice qué se repite, dónde se concentra y qué conviene revisar.
// ──────────────────────────────────────────────────────────────────────

import { PREGUNTAS, GRUPO_DE_PELIGRO, CAMPO_MEJORAS } from './peligros'
import type { Fila, RespuestasDePregunta } from './peligros-tabulacion'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Raíces que delatan cada clase de peligro en lo que escribe la gente. */
const RAICES: Record<string, string[]> = {
  'Condiciones de seguridad': ['resbal', 'caida', 'caer', 'altura', 'escalera', 'electr', 'maquina', 'herramient', 'cortad', 'corte', 'filo', 'machete', 'guadana', 'piso', 'mojad', 'vehicul', 'moto', 'tractor', 'motosierra', 'incendi', 'fuego', 'accident', 'golpe', 'atrapa', 'llanta', 'volqueta', 'montacarga'],
  'Biomecánico': ['cargar', 'bulto', 'levant', 'postur', 'agach', 'espald', 'repetit', 'empuj', 'rodill', 'encorv', 'brazo', 'muneca'],
  'Físico': ['ruido', 'calor', 'temperatur', 'frio', 'vibra', 'ilumina', 'deslumbr', 'insolac', 'radiaci'],
  'Químico': ['fumig', 'quimic', 'agroquim', 'veneno', 'polvo', 'gas', 'vapor', 'humo', 'pesticid', 'fertiliz', 'plaguic', 'herbicid', 'fungicid', 'solvent', 'toxic', 'salpic', 'aspers'],
  'Biológico': ['picad', 'abej', 'avisp', 'mordi', 'serpient', 'animal', 'garrap', 'hongo', 'bacteri', 'virus', 'insect', 'zancud', 'mosquit', 'roedor', 'moho', 'parasit', 'zoono'],
  'Psicosocial': ['estres', 'presion', 'turno', 'fatig', 'cansanc', 'sueno', 'jornada', 'horari', 'acos', 'ansied', 'miedo', 'ritmo', 'conflict', 'angust', 'tristez'],
  'Fenómenos naturales': ['rayo', 'tormenta', 'granizo', 'inundac', 'sismo', 'temblor', 'viento', 'lluvi', 'aguacero', 'terremot', 'derrumb', 'creciente'],
}

/** Qué hacer, por grupo, cuando el grupo aparece con fuerza. Recomendaciones generales, no sustituyen la matriz. */
export const RECOMENDACION: Record<string, string> = {
  'Condiciones de seguridad': 'Revisar orden y aseo, señalización y el estado de herramientas y máquinas; en altura y con equipos, verificar el procedimiento y el permiso de trabajo.',
  'Biomecánico': 'Revisar cargas y posturas: ayudas mecánicas para levantar, rotación de tareas repetitivas y pausas activas.',
  'Físico': 'Medir la exposición (ruido, calor, iluminación) y dotar de protección auditiva, hidratación y descansos en sombra o ventilados.',
  'Químico': 'Revisar las fichas de seguridad de los productos, la dosificación, el almacenamiento y el uso de EPP (guantes, careta, respirador).',
  'Biológico': 'Protocolo para picaduras y mordeduras: botiquín con lo indicado, identificar a quienes tienen alergia y tener plan de respuesta en campo.',
  'Psicosocial': 'Revisar cargas de trabajo, turnos y horarios; canal de apoyo confidencial y seguimiento a quienes reportan estrés o cansancio.',
  'Fenómenos naturales': 'Plan de contingencia para tormentas, granizo o crecientes: suspender tareas en altura o a la intemperie y tener refugio señalizado.',
}

/** La recomendación de un grupo. El nombre del catálogo lleva aclaraciones entre paréntesis: se busca por la clase. */
export function recomendacionDe(grupo: string): string {
  const clave = Object.keys(RECOMENDACION).find(k => grupo.startsWith(k))
  return clave ? RECOMENDACION[clave] : 'Revisar con el responsable de SST qué medidas aplican a este peligro.'
}

/** Cuántos trabajadores mencionan cada grupo en un conjunto de textos. */
export function temasEn(textos: string[]): { grupo: string; n: number; pct: number }[] {
  const validos = textos.map(t => norm(t.trim())).filter(Boolean)
  const total = validos.length
  const cuenta = new Map<string, number>()
  for (const t of validos) {
    for (const [grupo, raices] of Object.entries(RAICES)) {
      if (raices.some(r => t.includes(r))) cuenta.set(grupo, (cuenta.get(grupo) ?? 0) + 1)
    }
  }
  return [...cuenta.entries()]
    .map(([grupo, n]) => ({ grupo, n, pct: total ? Math.round((n / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.n - a.n)
}

const pctDe = (n: number, base: number) => (base ? Math.round((n / base) * 1000) / 10 : 0)

/** Lo que dice cada pregunta, en frases. Se usa en el PDF y en la pantalla. */
export function analizarRespuesta(r: RespuestasDePregunta, participantes: number, porGrupo: { etiqueta: string; n: number }[] = []): string[] {
  const out: string[] = []
  const p = r.pregunta
  if (!participantes) return ['Todavía no hay participaciones para analizar.']

  if (p.tipo === 'peligros') {
    const top = r.conteos.filter(c => c.n > 0).slice(0, 3)
    if (!top.length) return ['Nadie marcó peligros.']
    out.push(`Los peligros más señalados son ${top.map(c => `«${c.etiqueta}» (${c.pct}%)`).join(', ')}.`)
    // Por clase se cuenta a cada trabajador una vez (no una vez por peligro de la clase).
    const gTop = [...porGrupo].filter(g => g.n > 0).sort((a, b) => b.n - a.n)[0]
    if (gTop) out.push(`Por clase de peligro, la que más se repite es «${gTop.etiqueta}» (${pctDe(gTop.n, participantes)}% de los participantes).`)
    const dominante = r.conteos.find(c => c.pct >= 50)
    if (dominante) out.push(`«${dominante.etiqueta}» lo marca la mitad o más del personal: es un peligro común de la operación y necesita control prioritario.`)
    if (r.textos.length) out.push(`${r.textos.length} ${r.textos.length === 1 ? 'persona escribió' : 'personas escribieron'} un peligro que no está en la lista. Revisar el anexo para decidir si se agrega a la matriz.`)
    return out
  }

  if (p.tipo === 'opcion') {
    const conRespuesta = r.conteos.reduce((a, c) => a + c.n, 0)
    const top = [...r.conteos].sort((a, b) => b.n - a.n)[0]
    if (!conRespuesta) return ['Nadie respondió esta pregunta.']
    out.push(`La respuesta más frecuente es «${top.etiqueta}» (${top.pct}% de los participantes).`)
    if (p.campo === 'controles_suficientes') {
      const malo = r.conteos.filter(c => /^no son|solo en parte/i.test(c.etiqueta)).reduce((a, c) => a + c.n, 0)
      const pct = pctDe(malo, participantes)
      out.push(pct >= 30
        ? `${pct}% considera que las medidas no alcanzan o solo alcanzan en parte: ahí está la oportunidad de mejora más clara.`
        : `${pct}% considera que las medidas no alcanzan o solo lo hacen en parte.`)
    }
    if (p.campo === 'frecuencia') {
      const diario = r.conteos.filter(c => /todos los dias|varias veces/i.test(c.etiqueta)).reduce((a, c) => a + c.n, 0)
      const pct = pctDe(diario, participantes)
      if (pct >= 50) out.push(`${pct}% está expuesto a diario o varias veces por semana: el riesgo es permanente, no ocasional.`)
    }
    if (p.campo === 'cambios_ultimo_ano') {
      const hubo = r.conteos.filter(c => !/^no hubo/i.test(c.etiqueta)).reduce((a, c) => a + c.n, 0)
      const pct = pctDe(hubo, participantes)
      if (pct > 0) out.push(`${pct}% vio cambios en el último año. Un cambio de tarea, equipo o personal sin revisar la matriz es una causa frecuente de peligros nuevos.`)
    }
    return out
  }

  if (p.tipo === 'confirmacion') {
    const si = r.conteos.find(c => c.etiqueta === 'Confirmó')?.n ?? 0
    out.push(`${pctDe(si, participantes)}% confirmó que la información es suya y verdadera.`)
    if (si < participantes) out.push(`${participantes - si} ${participantes - si === 1 ? 'participación no está confirmada' : 'participaciones no están confirmadas'}: conviene pedir que las confirmen antes de cerrar el periodo.`)
    return out
  }

  // Texto libre: se lee qué temas de riesgo aparecen.
  const temas = temasEn(r.textos.map(t => t.texto))
  out.push(`${r.respondieron} de ${participantes} la respondieron.`)
  if (temas.length) {
    out.push(`Los temas que más aparecen: ${temas.slice(0, 3).map(t => `${t.grupo.toLowerCase()} (${t.pct}% de quienes respondieron)`).join(', ')}.`)
    out.push(`Recomendación: ${recomendacionDe(temas[0].grupo)}`)
  } else if (r.respondieron) {
    out.push('Ningún tema se repite con los criterios del análisis: leer las respuestas una a una en el anexo.')
  }
  return out
}

/** Para cada área, cuántos participaron y cuál peligro es el más señalado allí. */
export function cruceAreaPeligro(filas: Fila[]): { area: string; participantes: number; masSenalado: string; pct: number; grupo: string }[] {
  const porArea = new Map<string, Fila[]>()
  for (const f of filas) {
    if (f.estado !== 'Participó' || !f.participacion) continue
    const a = f.area?.trim() || 'Sin área'
    porArea.set(a, [...(porArea.get(a) ?? []), f])
  }
  return [...porArea.entries()].map(([area, lista]) => {
    const cuenta = new Map<string, number>()
    for (const f of lista) for (const x of new Set(f.participacion!.peligros ?? [])) cuenta.set(x, (cuenta.get(x) ?? 0) + 1)
    const [top] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])
    return {
      area,
      participantes: lista.length,
      masSenalado: top?.[0] ?? '—',
      pct: top ? pctDe(top[1], lista.length) : 0,
      grupo: top ? GRUPO_DE_PELIGRO[top[0]] ?? 'Otros' : '—',
    }
  }).sort((a, b) => b.participantes - a.participantes || a.area.localeCompare(b.area))
}

/** Peligros que se marcan donde las medidas no alcanzan: el punto a corregir. */
export function peligrosConControlInsuficiente(filas: Fila[]): { peligro: string; n: number; pct: number }[] {
  const sin = filas.filter(f => f.estado === 'Participó' && f.participacion &&
    f.participacion.controles_suficientes && !/^si/i.test(f.participacion.controles_suficientes))
  const cuenta = new Map<string, number>()
  for (const f of sin) for (const x of new Set(f.participacion!.peligros ?? [])) cuenta.set(x, (cuenta.get(x) ?? 0) + 1)
  return [...cuenta.entries()]
    .map(([peligro, n]) => ({ peligro, n, pct: pctDe(n, sin.length) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6)
}

/** La participación de un trabajador, pregunta por pregunta, en el orden del formulario. */
export function respuestasDe(f: Fila): { n: number; pregunta: string; respuesta: string }[] {
  const p = f.participacion
  if (!p) return []
  return PREGUNTAS.map(q => {
    let r = ''
    if (q.tipo === 'peligros') {
      const lista = [...new Set(p.peligros ?? [])]
      r = [lista.join('; '), p.peligros_otro?.trim() ? `Otro: ${p.peligros_otro.trim()}` : ''].filter(Boolean).join(' · ')
    } else if (q.tipo === 'confirmacion') {
      r = p.confirma_participacion ? 'Confirmó' : 'Sin confirmar'
    } else {
      r = String(p[q.campo as keyof typeof p] ?? '').trim()
    }
    if (q.n === 8 && p[CAMPO_MEJORAS.campo]) r += `  ·  Qué se podría mejorar: ${String(p[CAMPO_MEJORAS.campo]).trim()}`
    return { n: q.n, pregunta: q.titulo, respuesta: r || '—' }
  })
}

