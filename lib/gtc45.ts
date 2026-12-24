/**
 * Clasificación de peligros de la GTC 45 (Anexo A, «Tabla de peligros»),
 * tal como aparece en el documento. Se guarda en el curso como texto del tipo
 * «Físico › Ruido (de impacto, intermitente, continuo)».
 */

export interface SubdivisionGTC {
  /** null cuando el grupo no tiene subdivisiones en la tabla. */
  nombre: string | null
  peligros: string[]
}

export interface GrupoGTC {
  grupo: string
  subdivisiones: SubdivisionGTC[]
}

const sin = (peligros: string[]): SubdivisionGTC[] => [{ nombre: null, peligros }]

export const GTC45: GrupoGTC[] = [
  { grupo: 'Biológico', subdivisiones: sin([
    'Virus', 'Bacterias', 'Hongos', 'Ricketsias', 'Parásitos', 'Picaduras', 'Mordeduras',
    'Fluidos o excrementos']) },
  { grupo: 'Físico', subdivisiones: sin([
    'Ruido (de impacto, intermitente, continuo)',
    'Iluminación (luz visible por exceso o deficiencia)',
    'Vibración (cuerpo entero, segmentaria)',
    'Temperaturas extremas (calor y frío)',
    'Presión atmosférica (normal y ajustada)',
    'Radiaciones ionizantes (rayos X, gama, beta y alfa)',
    'Radiaciones no ionizantes (láser, ultravioleta, infrarroja, radiofrecuencia, microondas)']) },
  { grupo: 'Químico', subdivisiones: sin([
    'Polvos orgánicos e inorgánicos', 'Fibras', 'Líquidos (nieblas y rocíos)', 'Gases y vapores',
    'Humos metálicos, no metálicos', 'Material particulado']) },
  { grupo: 'Psicosocial', subdivisiones: sin([
    'Gestión organizacional (estilo de mando, pago, contratación, participación, inducción y capacitación, bienestar social, evaluación del desempeño, manejo de cambios)',
    'Características de la organización del trabajo (comunicación, tecnología, organización del trabajo, demandas cualitativas y cuantitativas de la labor)',
    'Características del grupo social de trabajo (relaciones, cohesión, calidad de interacciones, trabajo en equipo)',
    'Condiciones de la tarea (carga mental, contenido de la tarea, demandas emocionales, sistemas de control, definición de roles, monotonía, etc.)',
    'Interfase persona - tarea (conocimientos, habilidades en relación con la demanda de la tarea, iniciativa, autonomía y reconocimiento, identificación de la persona con la tarea y la organización)',
    'Jornada de trabajo (pausas, trabajo nocturno, rotación, horas extras, descansos)']) },
  { grupo: 'Biomecánico', subdivisiones: sin([
    'Postura (prolongada mantenida, forzada, antigravitacional)',
    'Esfuerzo',
    'Movimiento repetitivo',
    'Manipulación manual de cargas']) },
  { grupo: 'Condiciones de seguridad', subdivisiones: [
    { nombre: 'Mecánico', peligros: [
      'Elementos o partes de máquinas', 'Herramientas', 'Equipos', 'Piezas a trabajar',
      'Materiales proyectados sólidos o fluidos'] },
    { nombre: 'Eléctrico', peligros: ['Alta y baja tensión', 'Estática'] },
    { nombre: 'Locativo', peligros: [
      'Sistemas y medios de almacenamiento', 'Superficies de trabajo (irregulares, deslizantes, con diferencia del nivel)',
      'Condiciones de orden y aseo', 'Caídas de objeto'] },
    { nombre: 'Tecnológico', peligros: ['Explosión', 'Fuga', 'Derrame', 'Incendio'] },
    { nombre: 'Accidentes de tránsito', peligros: [] },
    { nombre: 'Públicos', peligros: ['Robos, atracos, asaltos, atentados, de orden público, etc.'] },
    { nombre: 'Trabajo en alturas', peligros: [] },
    { nombre: 'Espacios confinados', peligros: [] },
  ] },
  { grupo: 'Fenómenos naturales', subdivisiones: sin([
    'Sismo', 'Terremoto', 'Vendaval', 'Inundación', 'Derrumbe', 'Precipitaciones (lluvias, granizadas, heladas)']) },
]

/** Lo que se guarda para un peligro: «Grupo › subdivisión › peligro». */
export function etiquetaPeligro(grupo: string, nombre: string | null, peligro: string | null): string {
  return [grupo, nombre, peligro].filter(Boolean).join(' › ')
}

/** Todas las etiquetas posibles, en el orden de la tabla. */
export function todosLosPeligros(): string[] {
  const salida: string[] = []
  for (const g of GTC45) {
    for (const s of g.subdivisiones) {
      if (s.peligros.length === 0) salida.push(etiquetaPeligro(g.grupo, s.nombre, null))
      for (const p of s.peligros) salida.push(etiquetaPeligro(g.grupo, s.nombre, p))
    }
  }
  return salida
}
