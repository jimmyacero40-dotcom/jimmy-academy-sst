// ─── Análisis de un módulo de evaluación ──────────────────────────────
// Lo que el informe PDF dice de un módulo. Todo sale de reglas y de un
// diccionario de temas; no se envía ningún texto a un servicio externo.
//
// Los temas de emergencia solo se aplican a módulos de simulacro, evacuación
// o emergencia (por el nombre). En cualquier otro módulo el análisis se queda
// con lo que dicen las preguntas cerradas.
// ──────────────────────────────────────────────────────────────────────

import type { ResumenModulo, ResumenPregunta, Conteo } from './modulos-tabulacion'

export const esModuloDeEmergencia = (nombre: string) => /simulacro|evacua|emergencia/i.test(nombre)

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** «No», «ninguna», «todo ok»… no son un tema: son ausencia de observación. */
export function sinObservacion(texto: string): boolean {
  const n = norm(texto).replace(/[.!¡?¿,;:]/g, '').replace(/\s+/g, ' ').trim()
  return !n || /^(no|ninguna|ninguno|na|n a|no aplica|nada|ok|todo ok|no tengo|por ahora no|no he fa|ni|no hay|no se|todo bien|muy bien|na)$/.test(n)
}

export interface TemaEmergencia { tema: string; raices: string[]; recomendacion: string }

/** Cada tema es un grupo de palabras raíz. Se busca dentro del texto, sin tildes. */
export const TEMAS_EMERGENCIA: TemaEmergencia[] = [
  { tema: 'Alarma o señal sonora', raices: ['alarma', 'sirena', 'pito', 'timbre', 'megafon', 'sonido', 'escuch'],
    recomendacion: 'Probar la alarma en cada bloque y sector de la finca, y comprobar que se oiga desde los puntos más alejados. Considerar sirena o megáfonos complementados con radio.' },
  { tema: 'Punto de encuentro lejano o único', raices: ['punto de encuentro', 'punto de reunion', 'otro punto', 'puntos de encuentro', 'zona de evacuacion', 'lejos', 'retirad', 'alejad'],
    recomendacion: 'Definir uno o más puntos de encuentro equidistantes, cerca de bloques e invernaderos, y señalizarlos.' },
  { tema: 'Brigadistas: cantidad e identificación', raices: ['brigadist', 'brigada', 'chaleco'],
    recomendacion: 'Aumentar el número de brigadistas por sector, identificarlos con chaleco y mantener su capacitación al día.' },
  { tema: 'Comunicación entre brigadistas y personal', raices: ['radio', 'comunicac', 'comunicar', 'telefono'],
    recomendacion: 'Dotar a los brigadistas de radios y definir un protocolo corto de comunicación durante la emergencia.' },
  { tema: 'Riesgos en la ruta de evacuación', raices: ['ruta', 'camino', 'obstaculo', 'resbal', 'agua', 'poste', 'cable', 'torre', 'tension', 'caer', 'caida', 'estructura'],
    recomendacion: 'Inspeccionar las rutas antes del simulacro: despejar obstáculos, corregir encharcamientos y retirar riesgos como postes, cables o estructuras deterioradas.' },
  { tema: 'Señalización', raices: ['senaliz'],
    recomendacion: 'Señalizar rutas, puntos de encuentro y caminos peatonales, con señales visibles desde cualquier sector.' },
  { tema: 'Capacitación y simulacros', raices: ['capacit', 'simulacro', 'charla', 'entrenamiento', 'practica', 'concientiz'],
    recomendacion: 'Repetir simulacros con más frecuencia y dar charlas cortas que afiancen el procedimiento.' },
  { tema: 'Calma y orden durante la evacuación', raices: ['calma', 'orden', 'concentr', 'cabeza fria', 'correr', 'nervios'],
    recomendacion: 'Reforzar en las capacitaciones el manejo de la calma y el orden durante la evacuación.' },
  { tema: 'Recursos de primeros auxilios', raices: ['ambulancia', 'primeros auxilios', 'botiquin', 'extintor', 'recurso'],
    recomendacion: 'Revisar los recursos de primeros auxilios y la coordinación con servicios de ambulancia.' },
]

export interface TemaDetectado { tema: string; n: number; pct: number; recomendacion: string }

/** Cuántos trabajadores mencionan cada tema, contando cada persona una sola vez. */
export function detectarTemas(textos: string[], base: number): TemaDetectado[] {
  const cuenta = new Map<string, number>()
  for (const t of textos) {
    if (sinObservacion(t)) continue
    const n = norm(t)
    for (const tema of TEMAS_EMERGENCIA) {
      if (tema.raices.some(r => n.includes(r))) cuenta.set(tema.tema, (cuenta.get(tema.tema) ?? 0) + 1)
    }
  }
  return TEMAS_EMERGENCIA
    .filter(t => cuenta.has(t.tema))
    .map(t => ({ tema: t.tema, n: cuenta.get(t.tema)!, pct: base ? Math.round((cuenta.get(t.tema)! / base) * 1000) / 10 : 0, recomendacion: t.recomendacion }))
    .sort((a, b) => b.n - a.n)
}

// Etiquetas exactas (sin tildes, en minúscula). Una lista exacta evita que «en desacuerdo» cuente como de acuerdo.
const POSITIVAS = ['totalmente de acuerdo', 'de acuerdo', 'muy util', 'util', 'si']
const NEGATIVAS = ['en desacuerdo', 'totalmente en desacuerdo', 'poco util', 'nada util', 'no']
const esPositiva = (etiqueta: string) => POSITIVAS.includes(norm(etiqueta).trim())
const esNegativa = (etiqueta: string) => NEGATIVAS.includes(norm(etiqueta).trim())

export interface Hallazgo { pregunta: string; texto: string; tipo: 'funciona' | 'atencion' }

/** Lo que dicen las preguntas cerradas: lo que funciona y lo que pide atención. */
export function hallazgosCerrados(resumen: ResumenModulo): Hallazgo[] {
  const out: Hallazgo[] = []
  for (const r of resumen.preguntas) {
    const p = r.pregunta
    // Las de varias respuestas (p. ej. «¿cuál fue tu participación?») no se califican: no son buenas ni malas.
    if (!['si_no', 'opcion', 'escala'].includes(p.tipo) || r.respondieron === 0) continue
    const base = r.respondieron
    const conDato = r.conteos.filter(c => c.n > 0)
    if (!conDato.length) continue

    if (p.tipo === 'si_no') {
      const no = r.conteos.find(c => c.etiqueta === 'No')?.n ?? 0
      const pctNo = Math.round((no / base) * 1000) / 10
      if (pctNo >= 20) out.push({ pregunta: p.titulo, tipo: 'atencion', texto: `${pctNo}% respondió «No» (${no} de ${base}).` })
      else out.push({ pregunta: p.titulo, tipo: 'funciona', texto: `${100 - pctNo}% respondió «Sí» (${base - no} de ${base}).` })
      continue
    }
    const top = [...conDato].sort((a, b) => b.n - a.n)[0] as Conteo
    if (p.tipo === 'escala' && r.promedio !== null) {
      out.push({ pregunta: p.titulo, tipo: r.promedio >= 4 ? 'funciona' : 'atencion', texto: `Promedio ${r.promedio} de 5.` })
      continue
    }
    if (esNegativa(top.etiqueta) && top.pct >= 20) out.push({ pregunta: p.titulo, tipo: 'atencion', texto: `La respuesta más frecuente es «${top.etiqueta}» (${top.pct}%).` })
    else if (esPositiva(top.etiqueta)) {
      const pos = conDato.filter(c => esPositiva(c.etiqueta)).reduce((a, c) => a + c.n, 0)
      const pctPos = Math.round((pos / base) * 1000) / 10
      out.push({ pregunta: p.titulo, tipo: 'funciona', texto: `${pctPos}% lo califica de forma positiva (la más frecuente es «${top.etiqueta}», con ${top.pct}%).` })
    } else out.push({ pregunta: p.titulo, tipo: 'funciona', texto: `Lo más frecuente es «${top.etiqueta}» (${top.pct}%).` })
  }
  return out
}

/** Las preguntas abiertas de un módulo: las que se leen con los temas. */
export function abiertas(resumen: ResumenModulo): ResumenPregunta[] {
  return resumen.preguntas.filter(r => r.pregunta.tipo === 'parrafo' || r.pregunta.tipo === 'texto')
}

/** Lo que más se repite en todas las preguntas abiertas juntas (cada persona cuenta una vez por tema). */
export function temasDelModulo(resumen: ResumenModulo): TemaDetectado[] {
  const base = resumen.respondieron
  const porPersona = new Map<string, string[]>()
  for (const r of abiertas(resumen)) {
    for (const x of r.textos) {
      porPersona.set(x.nombre, [...(porPersona.get(x.nombre) ?? []), x.texto])
    }
  }
  return detectarTemas([...porPersona.values()].map(v => v.join(' . ')), base)
}
