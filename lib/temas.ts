/**
 * Los temas de la biblioteca.
 *
 * El tema agrupa el curso por asunto. `obligatorio` es una casilla aparte que
 * el plan anual lee para avisar lo que falta programar.
 *
 * Los cursos guardados con un tema de la lista anterior no se reescriben: al
 * leerlos, `temaVigente` traduce su id al nuevo. Un tema que no tenga
 * equivalente (el antiguo «riesgos específicos») se trata como sin tema, y la
 * sugerencia por palabras clave lo propone de nuevo.
 */

export interface Tema {
  id: string
  nombre: string
  /** Para la portada de la fila y el punto del filtro. */
  color: string
  /** Qué va aquí, en una línea, para quien esté clasificando. */
  pista: string
}

export const TEMAS: Tema[] = [
  { id: 'seguridad-industrial', nombre: 'Seguridad industrial', color: '#F59E0B',
    pista: 'Máquinas, herramientas, EPP, orden y aseo, señalización, derrames' },
  { id: 'higiene-industrial', nombre: 'Higiene industrial', color: '#84CC16',
    pista: 'Medición y control de agentes del ambiente de trabajo' },
  { id: 'salud-trabajo', nombre: 'Salud en el trabajo', color: '#EF4444',
    pista: 'Riesgo cardiovascular, salud visual, auditiva, exámenes médicos' },
  { id: 'biomecanico-ergonomia', nombre: 'Riesgo biomecánico y ergonomía', color: '#FB7185',
    pista: 'Posturas, movimientos repetitivos, manipulación manual de cargas, pausas activas' },
  { id: 'psicosocial', nombre: 'Riesgo psicosocial', color: '#A855F7',
    pista: 'Estrés, carga mental, jornada, organización del trabajo, relaciones en el grupo' },
  { id: 'riesgo-quimico', nombre: 'Riesgo químico', color: '#8B5CF6',
    pista: 'Agroquímicos, plaguicidas, sustancias, gases, polvos, hojas de seguridad' },
  { id: 'riesgo-biologico', nombre: 'Riesgo biológico', color: '#14B8A6',
    pista: 'Virus, bacterias, hongos, parásitos, picaduras, mordeduras, fluidos' },
  { id: 'riesgo-fisico', nombre: 'Riesgo físico', color: '#6366F1',
    pista: 'Ruido, vibración, iluminación, temperaturas extremas, radiaciones' },
  { id: 'tareas-alto-riesgo', nombre: 'Seguridad en tareas de alto riesgo', color: '#DC2626',
    pista: 'Alturas, espacios confinados, electricidad, izaje, bloqueo y etiquetado, soldadura' },
  { id: 'seguridad-vial', nombre: 'Seguridad vial y movilidad', color: '#38BDF8',
    pista: 'Conducción, vehículos, accidentes de tránsito, movilidad interna' },
  { id: 'emergencias', nombre: 'Emergencias', color: '#F97316',
    pista: 'Primeros auxilios, incendios, evacuación, simulacros, brigadas' },
  { id: 'prevencion-accidentes', nombre: 'Prevención de accidentes e incidentes', color: '#FACC15',
    pista: 'Matriz de peligros, inspecciones, reporte de actos y condiciones inseguras' },
  { id: 'estilos-vida', nombre: 'Estilos de vida saludables', color: '#10B981',
    pista: 'Alimentación, actividad física, tabaco, alcohol, descanso' },
  { id: 'bienestar-salud-mental', nombre: 'Bienestar y salud mental', color: '#2DD4BF',
    pista: 'Salud mental, bienestar, manejo del estrés fuera del trabajo' },
  { id: 'induccion-reinduccion', nombre: 'Inducción y reinducción', color: '#06B6D4',
    pista: 'Lo que recibe quien entra, y el repaso anual' },
  { id: 'legal-normativo', nombre: 'Legal y normativo', color: '#3B82F6',
    pista: 'Copasst, comité de convivencia, reglamento, normas, responsabilidades' },
  { id: 'gestion-contratistas', nombre: 'Gestión de contratistas', color: '#78716C',
    pista: 'Requisitos SST para contratistas, afiliaciones, seguimiento a sus trabajadores' },
  { id: 'gestion-ambiental', nombre: 'Gestión ambiental', color: '#22C55E',
    pista: 'Residuos, agua, energía, impactos ambientales, política ambiental' },
  { id: 'autocuidado', nombre: 'Autocuidado y cultura preventiva', color: '#EC4899',
    pista: 'Hábitos propios para prevenir, reporte, corresponsabilidad' },
  { id: 'seguridad-agropecuaria', nombre: 'Seguridad agropecuaria', color: '#65A30D',
    pista: 'Cosecha, labores de campo, manejo de animales y herramientas agrícolas' },
  { id: 'talento-humano', nombre: 'Talento humano', color: '#E879F9',
    pista: 'Selección y contratación de personal, desempeño, desarrollo de competencias, gestión humana' },
  { id: 'complementario', nombre: 'Complementario', color: '#64748B',
    pista: 'Todo lo demás: lo que no encaja en los anteriores' },
]

export const TEMA_POR_DEFECTO = 'complementario'

/** Ids de la lista anterior, con su equivalente hoy. `null`: sin equivalente. */
const TEMAS_ANTERIORES: Record<string, string | null> = {
  seguridad: 'seguridad-industrial',
  salud: 'salud-trabajo',
  estilos: 'estilos-vida',
  emergencias: 'emergencias',
  induccion: 'induccion-reinduccion',
  riesgos: null,
  legal: 'legal-normativo',
  ambiental: 'gestion-ambiental',
  complementario: 'complementario',
}

/** El id vigente de un tema guardado, o null si no tiene uno. No escribe nada. */
export function temaVigente(id: string | null | undefined): string | null {
  if (!id) return null
  if (TEMAS.some(t => t.id === id)) return id
  return TEMAS_ANTERIORES[id] ?? null
}

export function buscarTema(id: string | null | undefined): Tema {
  const vigente = temaVigente(id)
  return TEMAS.find(t => t.id === vigente) ?? TEMAS[TEMAS.length - 1]
}

export const nombreTema = (id: string | null | undefined) => buscarTema(id).nombre
export const colorTema = (id: string | null | undefined) => buscarTema(id).color

/**
 * Propone un tema leyendo el título y la descripción.
 *
 * Es una propuesta, no una decisión: sirve para no clasificar sesenta cursos
 * a mano desde cero, pero quien manda es la persona que lo revisa.
 *
 * Se mira primero el título y solo después la descripción. El título dice de
 * qué trata el curso; la descripción nombra de paso medio mundo —"Trabajo en
 * alturas" menciona la resolución que lo regula, y eso lo mandaba a Legal.
 *
 * Dentro de cada pasada el orden va de lo más específico a lo más general.
 */
const PISTAS: Array<{ tema: string; palabras: string[] }> = [
  { tema: 'induccion-reinduccion', palabras: [
    'induccion', 'inducción', 'reinduccion', 'reinducción', 'bienvenida', 'ingreso de personal'] },
  { tema: 'emergencias', palabras: [
    'emergencia', 'primeros auxilios', 'incendio', 'extintor', 'evacuacion', 'evacuación',
    'simulacro', 'brigada', 'rescate', 'rcp', 'desastre'] },
  { tema: 'gestion-contratistas', palabras: ['contratista'] },
  { tema: 'talento-humano', palabras: [
    'talento humano', 'gestion humana', 'gestión humana', 'seleccion de personal', 'selección de personal',
    'reclutamiento', 'evaluacion de desempeño', 'evaluación de desempeño'] },
  { tema: 'legal-normativo', palabras: [
    'copasst', 'convivencia', 'reglamento', 'normativ', 'legislacion', 'legislación', 'decreto',
    'resolucion', 'resolución', 'ley ', 'derechos y deberes', 'responsabilidad', 'sg-sst',
    'sistema de gestion', 'sistema de gestión', 'politica', 'política', 'auditoria', 'auditoría'] },
  { tema: 'biomecanico-ergonomia', palabras: [
    'postura', 'ergonom', 'higiene postural', 'pausas activas', 'manipulacion manual de cargas',
    'manipulación manual de cargas', 'levantamiento de cargas', 'biomecanic', 'biomecánic',
    'osteomuscular', 'musculoesquelet', 'musculoesquelét'] },
  { tema: 'bienestar-salud-mental', palabras: ['salud mental', 'bienestar'] },
  { tema: 'psicosocial', palabras: ['psicosocial', 'estres', 'estrés'] },
  { tema: 'salud-trabajo', palabras: [
    'cardiovascular', 'salud visual', 'auditiv', 'salud oral', 'examenes medicos', 'exámenes médicos',
    'morbilidad'] },
  { tema: 'estilos-vida', palabras: [
    'alimentacion', 'alimentación', 'nutricion', 'nutrición', 'habitos saludables',
    'hábitos saludables', 'actividad fisica', 'actividad física', 'tabaquismo', 'tabaco',
    'alcohol', 'sustancias psicoactivas', 'sueño', 'descanso', 'estilos de vida', 'vida saludable'] },
  { tema: 'gestion-ambiental', palabras: [
    'ambiental', 'medio ambiente', 'recurso hidrico', 'recurso hídrico', 'uso eficiente',
    'del agua', 'la energia', 'la energía', 'impactos ambientales', 'codigo de colores',
    'código de colores', 'reciclaje', 'residuos'] },
  { tema: 'riesgo-quimico', palabras: [
    'quimico', 'químico', 'agroquimic', 'agroquímic', 'plaguicida', 'fitosanitario',
    'sustancias quimicas', 'sustancias químicas', 'hoja de seguridad', 'material particulado'] },
  { tema: 'riesgo-biologico', palabras: ['biologico', 'biológico'] },
  { tema: 'riesgo-fisico', palabras: ['ruido', 'vibracion', 'vibración', 'radiacion', 'radiación', 'temperatura'] },
  { tema: 'higiene-industrial', palabras: ['higiene industrial'] },
  { tema: 'prevencion-accidentes', palabras: [
    'matriz de riesgo', 'identificacion de peligros', 'identificación de peligros', 'peligros',
    'inspecciones de seguridad', 'actos y condiciones'] },
  { tema: 'seguridad-vial', palabras: ['vehicul', 'vehícul', 'vial', 'conduccion', 'conducción'] },
  { tema: 'tareas-alto-riesgo', palabras: [
    'altura', 'electric', 'eléctric', 'espacios confinados', 'izaje', 'montacarga', 'bloqueo',
    'soldadura', 'caida', 'caída'] },
  { tema: 'seguridad-industrial', palabras: [
    'maquinaria', 'maquina', 'máquina', 'herramienta', 'epp', 'elementos de proteccion',
    'elementos de protección', 'derrame', 'estanteria', 'estantería', 'locativo', 'orden y aseo',
    '5 eses', 'señalizacion', 'señalización', 'trabajo seguro', 'operacion segura',
    'operación segura', 'bombas, mangueras', 'atrapamiento'] },
  { tema: 'seguridad-agropecuaria', palabras: ['agropecuari', 'cosecha', 'labores de campo'] },
  { tema: 'autocuidado', palabras: ['autocuidado', 'cultura preventiva'] },
]

function sinTildes(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function sugerirTema(titulo: string, descripcion?: string | null): string {
  for (const texto of [sinTildes(titulo ?? ''), sinTildes(descripcion ?? '')]) {
    if (!texto.trim()) continue
    for (const { tema, palabras } of PISTAS) {
      if (palabras.some(p => texto.includes(sinTildes(p)))) return tema
    }
  }
  return TEMA_POR_DEFECTO
}
