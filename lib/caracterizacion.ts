/**
 * La caracterización sociodemográfica: cada pregunta de la ficha, tabulada y
 * con su análisis para SST.
 *
 * Aquí se decide qué se cuenta, cómo se cuenta y qué se dice de cada cifra.
 * El PDF solo lo dibuja. Así la pantalla y el documento no pueden decir cosas
 * distintas sobre la misma población.
 *
 * Dos reglas de privacidad:
 *  - Los datos de contacto, de emergencia y de familia no se tabulan. Son de
 *    uso individual y no aportan a la caracterización.
 *  - Los detalles médicos escritos a mano (qué cirugía, qué medicamento) no se
 *    listan: se cuenta cuántas personas los diligenciaron. Con una sola persona
 *    en un renglón, el informe la estaría señalando.
 */

import type { WP } from '@/lib/profile-analytics'
import { FICHA } from '@/lib/ficha-campos'
import { imc as indiceMasa } from '@/lib/antropometria'

export type Tipo = 'si_no' | 'opcion' | 'multi' | 'numero' | 'texto'

interface Config {
  campo: string
  tipo: Tipo
  /** Etiqueta propia, si la de la ficha no sirve como título del análisis. */
  titulo?: string
  /** Para sí/no: qué respuesta es la de riesgo, y desde qué porcentaje se alerta. */
  riesgo?: 'si' | 'no'
  umbral?: number
  /** Qué decir cuando se cruza el umbral. */
  alerta?: string
  /** Para opción o múltiple: textos que, si aparecen en las respuestas, disparan la alerta. */
  disparan?: string[]
  /** Para números: qué valores cuentan como de riesgo. */
  dispara?: (v: number) => boolean
  /** Rangos para agrupar los números. */
  rangos?: { etiqueta: string; desde: number; hasta: number }[]
  /** Si el texto libre se lista o solo se cuenta. */
  listar?: boolean
  /** Dato que se calcula en vez de venir de la ficha. */
  calculo?: 'edad' | 'antiguedad' | 'imc' | 'estrato'
  /** Nota fija que acompaña el análisis. */
  nota?: string
}

interface Seccion { titulo: string; intro?: string; campos: Config[] }

const RANGO_EDAD = [
  { etiqueta: '18 a 25 años', desde: 18, hasta: 25 },
  { etiqueta: '26 a 35 años', desde: 26, hasta: 35 },
  { etiqueta: '36 a 45 años', desde: 36, hasta: 45 },
  { etiqueta: '46 a 55 años', desde: 46, hasta: 55 },
  { etiqueta: '56 años o más', desde: 56, hasta: 200 },
]

/** El orden del informe. Lo que no esté aquí no se tabula, a propósito. */
export const SECCIONES: Seccion[] = [
  {
    titulo: 'Perfil personal',
    campos: [
      { campo: 'sexo', tipo: 'opcion' },
      { campo: 'edad', tipo: 'numero', calculo: 'edad', titulo: 'Edad (calculada de la fecha de nacimiento)', rangos: RANGO_EDAD },
      { campo: 'estado_civil', tipo: 'opcion' },
      { campo: 'grupo_sanguineo', tipo: 'opcion', nota: 'Conviene tenerlo a mano para la brigada y la atención de urgencias.' },
      { campo: 'nacionalidad', tipo: 'opcion' },
      { campo: 'poblacion_vulnerable', tipo: 'opcion', titulo: '¿Pertenece a algún grupo étnico o población vulnerable?' },
      { campo: 'tiene_discapacidad', tipo: 'si_no', titulo: '¿Tiene alguna condición de discapacidad reconocida?',
        nota: 'Si la hay, revisar que el puesto y las rutas de evacuación le sean accesibles.' },
      { campo: 'discapacidad_detalle', tipo: 'texto', listar: false },
      { campo: 'doc_type', tipo: 'opcion', titulo: 'Tipo de documento' },
    ],
  },
  {
    titulo: 'Lugar de nacimiento y de residencia',
    campos: [
      { campo: 'depto_residencia', tipo: 'opcion', titulo: 'Departamento de residencia' },
      { campo: 'ciudad_residencia', tipo: 'opcion', titulo: 'Ciudad de residencia actual' },
      { campo: 'depto_nacimiento', tipo: 'opcion', titulo: 'Departamento de nacimiento' },
      { campo: 'ciudad_nacimiento', tipo: 'opcion', titulo: 'Ciudad de nacimiento' },
    ],
  },
  {
    titulo: 'Vivienda y hogar',
    campos: [
      { campo: 'tipo_vivienda', tipo: 'opcion', titulo: 'Tipo de vivienda' },
      { campo: 'tenencia_vivienda', tipo: 'opcion', titulo: 'La vivienda es…' },
      { campo: 'estrato', tipo: 'opcion', calculo: 'estrato', titulo: 'Estrato socioeconómico',
        disparan: ['ESTRATO 1', 'ESTRATO 2'], umbral: 50,
        alerta: 'La mitad o más vive en estratos bajos: conviene revisar si el auxilio de transporte y alimentación les llega y si pueden pagar un desplazamiento extra para capacitaciones.' },
      { campo: 'servicios_publicos', tipo: 'multi', titulo: 'Servicios públicos disponibles en su vivienda' },
      { campo: 'acceso_internet', tipo: 'si_no', titulo: '¿Tiene internet en casa?', riesgo: 'no', umbral: 30,
        alerta: 'Una parte importante no tiene internet en casa: las capacitaciones virtuales no les llegan. Conviene darlas presenciales o en el lugar de trabajo.' },
      { campo: 'con_quien_vive', tipo: 'opcion', titulo: '¿Con quién vive?' },
      { campo: 'num_personas_hogar', tipo: 'numero', titulo: 'Personas en el hogar', rangos: [
        { etiqueta: '1 persona', desde: 1, hasta: 1 }, { etiqueta: '2 personas', desde: 2, hasta: 2 },
        { etiqueta: '3 personas', desde: 3, hasta: 3 }, { etiqueta: '4 personas', desde: 4, hasta: 4 },
        { etiqueta: '5 o más', desde: 5, hasta: 99 }] },
      { campo: 'num_hijos', tipo: 'numero', titulo: 'Número de hijos', rangos: [
        { etiqueta: 'Ninguno', desde: 0, hasta: 0 }, { etiqueta: '1 hijo', desde: 1, hasta: 1 },
        { etiqueta: '2 hijos', desde: 2, hasta: 2 }, { etiqueta: '3 o más', desde: 3, hasta: 99 }] },
      { campo: 'dependientes_economicos', tipo: 'numero', titulo: 'Personas que dependen económicamente de usted', rangos: [
        { etiqueta: 'Ninguna', desde: 0, hasta: 0 }, { etiqueta: '1 persona', desde: 1, hasta: 1 },
        { etiqueta: '2 personas', desde: 2, hasta: 2 }, { etiqueta: '3 o más', desde: 3, hasta: 99 }] },
      { campo: 'cabeza_hogar', tipo: 'si_no', titulo: '¿Es cabeza de hogar?' },
    ],
  },
  {
    titulo: 'Educación',
    intro: 'Los estudios se escriben a mano. Los que dicen «no», «ninguna» o «no aplica» se cuentan como sin estudios de ese tipo.',
    campos: [
      { campo: 'nivel_educativo', tipo: 'opcion', titulo: 'Nivel educativo más alto alcanzado',
        disparan: ['PRIMARIA', 'NINGUNO', 'SIN ESTUDIOS'], umbral: 30,
        alerta: 'Una parte grande tiene primaria o menos: los procedimientos escritos no les bastan. Conviene explicarlos de palabra y con pictogramas o demostraciones.' },
      { campo: 'actualmente_estudia', tipo: 'si_no', titulo: '¿Actualmente está estudiando?' },
      { campo: 'profesion', tipo: 'texto', titulo: 'Profesión o título obtenido' },
      { campo: 'estudios_tecnicos', tipo: 'texto', titulo: 'Estudios técnicos' },
      { campo: 'estudios_tecnologicos', tipo: 'texto', titulo: 'Estudios tecnológicos' },
      { campo: 'estudios_universitarios', tipo: 'texto', titulo: 'Carrera universitaria' },
      { campo: 'especializacion', tipo: 'texto', titulo: 'Especialización o posgrado' },
      { campo: 'otros_estudios', tipo: 'texto', titulo: 'Otros estudios' },
      { campo: 'cursos_certificados', tipo: 'texto', titulo: 'Cursos y certificados relevantes' },
    ],
  },
  {
    titulo: 'Información laboral',
    campos: [
      { campo: 'area_confirmada', tipo: 'opcion', titulo: 'Área o departamento' },
      { campo: 'cargo_confirmado', tipo: 'opcion', titulo: 'Cargo actual' },
      { campo: 'centro_trabajo', tipo: 'opcion', titulo: 'Sede o centro de trabajo' },
      { campo: 'antiguedad', tipo: 'numero', calculo: 'antiguedad', titulo: 'Antigüedad en la empresa (años)', rangos: [
        { etiqueta: 'Menos de 1 año', desde: 0, hasta: 0 }, { etiqueta: '1 a 2 años', desde: 1, hasta: 2 },
        { etiqueta: '3 a 5 años', desde: 3, hasta: 5 }, { etiqueta: '6 a 10 años', desde: 6, hasta: 10 },
        { etiqueta: 'Más de 10 años', desde: 11, hasta: 200 }] },
      { campo: 'tipo_contrato', tipo: 'opcion', titulo: 'Tipo de contrato',
        disparan: ['OBRA', 'PRESTACION', 'FIJO'], umbral: 40,
        alerta: 'Hay mucha contratación temporal o por obra: es probable la rotación. Cada ingreso nuevo necesita inducción en seguridad antes de tocar un equipo.' },
      { campo: 'eps', tipo: 'opcion', titulo: 'EPS (salud)' },
      { campo: 'arl', tipo: 'opcion', titulo: 'ARL (riesgos laborales)', nota: 'Todos los trabajadores de una misma empresa deberían estar afiliados a la misma ARL. Si aparecen varias, hay que verificar cuál es la real.' },
      { campo: 'fondo_pension', tipo: 'opcion', titulo: 'Fondo de pensiones' },
      { campo: 'caja_compensacion', tipo: 'opcion', titulo: 'Caja de compensación' },
    ],
  },
  {
    titulo: 'Tallas, medidas y dotación',
    intro: 'Las tallas dicen qué comprar. El IMC se calcula con la estatura y el peso.',
    campos: [
      { campo: 'estatura_cm', tipo: 'numero', titulo: 'Estatura (cm)', rangos: [
        { etiqueta: 'Menos de 150 cm', desde: 0, hasta: 149.9 }, { etiqueta: '150 a 159 cm', desde: 150, hasta: 159.9 },
        { etiqueta: '160 a 169 cm', desde: 160, hasta: 169.9 }, { etiqueta: '170 a 179 cm', desde: 170, hasta: 179.9 },
        { etiqueta: '180 cm o más', desde: 180, hasta: 999 }] },
      { campo: 'peso_kg', tipo: 'numero', titulo: 'Peso (kg)', rangos: [
        { etiqueta: 'Menos de 55 kg', desde: 0, hasta: 54.9 }, { etiqueta: '55 a 64 kg', desde: 55, hasta: 64.9 },
        { etiqueta: '65 a 74 kg', desde: 65, hasta: 74.9 }, { etiqueta: '75 a 84 kg', desde: 75, hasta: 84.9 },
        { etiqueta: '85 kg o más', desde: 85, hasta: 999 }] },
      { campo: 'imc', tipo: 'numero', calculo: 'imc', titulo: 'Índice de masa corporal (IMC)', rangos: [
        { etiqueta: 'Bajo peso (menos de 18,5)', desde: 0, hasta: 18.49 },
        { etiqueta: 'Normal (18,5 a 24,9)', desde: 18.5, hasta: 24.99 },
        { etiqueta: 'Sobrepeso (25 a 29,9)', desde: 25, hasta: 29.99 },
        { etiqueta: 'Obesidad (30 o más)', desde: 30, hasta: 999 }],
        dispara: v => v >= 25, umbral: 40,
        alerta: 'Una parte grande tiene sobrepeso u obesidad: conviene un programa de hábitos y pausas activas, y seguimiento de presión y glucosa.' },
      { campo: 'talla_camisa', tipo: 'opcion', titulo: 'Talla de camisa o camiseta' },
      { campo: 'talla_pantalon', tipo: 'opcion', titulo: 'Talla de pantalón' },
      { campo: 'talla_zapato', tipo: 'opcion', titulo: 'Talla de zapato de seguridad' },
      { campo: 'talla_botas', tipo: 'opcion', titulo: 'Talla de botas' },
      { campo: 'talla_guantes', tipo: 'opcion', titulo: 'Talla de guantes' },
      { campo: 'talla_overol', tipo: 'opcion', titulo: 'Talla de overol o mono' },
      { campo: 'talla_chaqueta', tipo: 'opcion', titulo: 'Talla de chaqueta o chaleco' },
      { campo: 'talla_impermeable', tipo: 'opcion', titulo: 'Talla de impermeable' },
      { campo: 'obs_tallas', tipo: 'texto', titulo: 'Observaciones sobre tallas' },
    ],
  },
  {
    titulo: 'Desplazamiento al trabajo',
    campos: [
      { campo: 'municipio_vivienda', tipo: 'opcion', titulo: 'Municipio donde vive' },
      { campo: 'medio_transporte', tipo: 'opcion', titulo: 'Medio de transporte principal',
        disparan: ['MOTO'], umbral: 25,
        alerta: 'Un cuarto o más llega en moto: es el grupo con más riesgo de accidente de tránsito. Revisar casco, chaqueta, licencia vigente y una capacitación en conducción segura.' },
      { campo: 'tiempo_desplazamiento', tipo: 'opcion', titulo: 'Tiempo promedio de desplazamiento',
        disparan: ['1 A 2 HORAS', 'MAS DE 2 HORAS', 'MÁS DE 2'], umbral: 30,
        alerta: 'Un tercio o más se demora más de una hora en llegar: llegan cansados a la jornada. Conviene revisar el horario de entrada y las pausas de la mañana.' },
      { campo: 'conduce_vehiculo', tipo: 'si_no', titulo: '¿Conduce un vehículo propio para ir al trabajo?' },
      { campo: 'tipo_vehiculo', tipo: 'opcion', titulo: 'Tipo de vehículo' },
      { campo: 'distancia_aprox', tipo: 'texto', titulo: 'Distancia aproximada al trabajo' },
    ],
  },
  {
    titulo: 'Hábitos y estilo de vida',
    campos: [
      { campo: 'horas_sueno', tipo: 'numero', titulo: 'Horas de sueño normales', rangos: [
        { etiqueta: 'Menos de 6 horas', desde: 0, hasta: 5.99 }, { etiqueta: '6 horas', desde: 6, hasta: 6.99 },
        { etiqueta: '7 horas', desde: 7, hasta: 7.99 }, { etiqueta: '8 horas', desde: 8, hasta: 8.99 },
        { etiqueta: '9 horas o más', desde: 9, hasta: 99 }],
        dispara: v => v < 6, umbral: 20,
        alerta: 'Uno de cada cinco duerme menos de seis horas. El cansancio es un factor de accidente: revisar turnos y cargas.' },
      { campo: 'descanso_adecuado', tipo: 'si_no', titulo: '¿Se siente descansado al despertar?', riesgo: 'no', umbral: 30,
        alerta: 'Más de un tercio no se siente descansado al despertar: el cansancio acumulado es un riesgo de accidente que conviene atender.' },
      { campo: 'desayuna_diariamente', tipo: 'si_no', titulo: '¿Desayuna todos los días?', riesgo: 'no', umbral: 30 },
      { campo: 'comidas_al_dia', tipo: 'numero', titulo: 'Comidas al día', rangos: [
        { etiqueta: '1 comida', desde: 0, hasta: 1 }, { etiqueta: '2 comidas', desde: 2, hasta: 2 },
        { etiqueta: '3 comidas', desde: 3, hasta: 3 }, { etiqueta: '4 o más', desde: 4, hasta: 99 }] },
      { campo: 'consume_frutas', tipo: 'si_no', titulo: '¿Consume frutas a diario?', riesgo: 'no', umbral: 50 },
      { campo: 'consume_verduras', tipo: 'si_no', titulo: '¿Consume verduras a diario?', riesgo: 'no', umbral: 50 },
      { campo: 'realiza_actividad_fisica', tipo: 'si_no', titulo: '¿Hace actividad física o ejercicio regularmente?', riesgo: 'no', umbral: 50,
        alerta: 'La mitad o más no hace actividad física: conviene promover pausas activas y ejercicio en grupo dentro de la empresa.' },
      { campo: 'dias_actividad_fisica', tipo: 'numero', titulo: 'Días a la semana que hace actividad física', rangos: [
        { etiqueta: '1 día', desde: 1, hasta: 1 }, { etiqueta: '2 días', desde: 2, hasta: 2 },
        { etiqueta: '3 días', desde: 3, hasta: 3 }, { etiqueta: '4 a 7 días', desde: 4, hasta: 7 }] },
      { campo: 'tipo_actividad_fisica', tipo: 'texto', titulo: 'Actividad física que practica' },
      { campo: 'consumo_alcohol', tipo: 'opcion', titulo: 'Consumo de bebidas alcohólicas',
        disparan: ['SEMANAL', 'DIARIO', 'MENSUAL'], umbral: 20,
        alerta: 'Un consumo de alcohol semanal o diario en una parte del personal es un riesgo en el trabajo: conviene hablarlo con ellos y ofrecer apoyo.' },
      { campo: 'consume_energizantes', tipo: 'si_no', titulo: '¿Consume bebidas energizantes regularmente?', riesgo: 'si', umbral: 30 },
      { campo: 'consume_psicoactivos', tipo: 'si_no', titulo: '¿Consume sustancias psicoactivas?', riesgo: 'si', umbral: 5,
        alerta: 'Hay personal que declara consumo de sustancias psicoactivas. Es un tema de confidencialidad: remitir a apoyo profesional y no exponer a nadie.' },
      { campo: 'fuma', tipo: 'si_no', titulo: '¿Fuma cigarrillos?', riesgo: 'si', umbral: 15,
        alerta: 'Una parte del personal fuma: conviene un programa de cesación y definir zonas libres de humo.' },
      { campo: 'cigarrillos_dia', tipo: 'numero', titulo: 'Cigarrillos al día', rangos: [
        { etiqueta: '1 a 5', desde: 1, hasta: 5 }, { etiqueta: '6 a 10', desde: 6, hasta: 10 },
        { etiqueta: '11 a 20', desde: 11, hasta: 20 }, { etiqueta: 'Más de 20', desde: 21, hasta: 999 }] },
    ],
  },
  {
    titulo: 'Antecedentes médicos',
    intro: 'Los detalles escritos a mano no se listan por nombre: se cuenta cuántas personas los diligenciaron.',
    campos: [
      { campo: 'enfermedades_diagnosticadas', tipo: 'multi', titulo: 'Enfermedades diagnosticadas' },
      { campo: 'hospitalizado', tipo: 'si_no', titulo: '¿Ha sido hospitalizado alguna vez?', riesgo: 'si', umbral: 20 },
      { campo: 'cirugias', tipo: 'si_no', titulo: '¿Ha tenido cirugías?' },
      { campo: 'cirugias_detalle', tipo: 'texto', titulo: 'Detalle de las cirugías', listar: false },
      { campo: 'alergias', tipo: 'si_no', titulo: '¿Tiene alergias conocidas?', riesgo: 'si', umbral: 20,
        alerta: 'Una parte tiene alergias conocidas: el botiquín debe llevar lo que indique el médico y la brigada debe saber quiénes son.' },
      { campo: 'alergias_detalle', tipo: 'texto', titulo: 'Detalle de las alergias', listar: false },
      { campo: 'medicamentos_permanentes', tipo: 'si_no', titulo: '¿Toma medicamentos de forma permanente?' },
      { campo: 'medicamentos_detalle', tipo: 'texto', titulo: 'Detalle de los medicamentos', listar: false },
      { campo: 'limitacion_fisica', tipo: 'si_no', titulo: '¿Tiene alguna limitación física o sensorial?', riesgo: 'si', umbral: 10,
        alerta: 'Hay personas con limitación física o sensorial: revisar que cada puesto sea compatible con lo que pueden hacer.' },
      { campo: 'limitacion_detalle', tipo: 'texto', titulo: 'Descripción de la limitación', listar: false },
      { campo: 'antecedentes_familiares', tipo: 'multi', titulo: 'Antecedentes familiares' },
    ],
  },
  {
    titulo: 'Picaduras de abejas y avispas',
    intro: 'Es un riesgo propio de la operación en campo: por eso se pregunta por separado.',
    campos: [
      { campo: 'picadura_abeja', tipo: 'opcion', titulo: '¿Alguna vez ha recibido una picadura de abeja o avispa?',
        disparan: ['SI'], umbral: 1,
        alerta: 'Hay personas que han sido picadas. Cada una debe tener el protocolo de su caso y la brigada debe conocerlas.' },
      { campo: 'sintomas_picadura', tipo: 'multi', titulo: 'Síntomas después de una picadura' },
      { campo: 'alergia_picadura_dx', tipo: 'opcion', titulo: '¿Le han diagnosticado alergia a estas picaduras?',
        disparan: ['SI'], umbral: 1,
        alerta: 'Hay personas con alergia diagnosticada a picaduras. Es una urgencia vital: deben tener plan de emergencia individual y adrenalina si el médico la indicó.' },
      { campo: 'urgencia_picadura', tipo: 'opcion', titulo: '¿Ha requerido atención médica de urgencia por una picadura?',
        disparan: ['SI'], umbral: 1,
        alerta: 'Alguien ha requerido atención de urgencia por una picadura: revisar su caso y el plan de respuesta en campo.' },
      { campo: 'recomendacion_picadura', tipo: 'opcion', titulo: '¿Tiene recomendación médica o precauciones especiales?',
        disparan: ['SI'], umbral: 1 },
      { campo: 'recomendacion_picadura_detalle', tipo: 'texto', titulo: 'Detalle de la recomendación', listar: false },
    ],
  },
  {
    titulo: 'Salud ocupacional',
    campos: [
      { campo: 'accidentes_trabajo', tipo: 'si_no', titulo: '¿Ha sufrido accidentes de trabajo anteriormente?', riesgo: 'si', umbral: 10,
        alerta: 'Hay personas con accidentes de trabajo previos: revisar que cada caso esté investigado y que la causa esté en la matriz de mejoras.' },
      { campo: 'enfermedades_laborales', tipo: 'si_no', titulo: '¿Ha tenido enfermedades laborales reconocidas?', riesgo: 'si', umbral: 5,
        alerta: 'Hay enfermedades laborales reconocidas: el puesto que la causó debe estar en el programa de vigilancia epidemiológica.' },
      { campo: 'restricciones_medicas', tipo: 'si_no', titulo: '¿Tiene restricciones médicas para ciertas actividades laborales?', riesgo: 'si', umbral: 10,
        alerta: 'Hay personas con restricciones médicas: deben estar registradas y respetarse en la asignación de tareas.' },
      { campo: 'restricciones_detalle', tipo: 'texto', listar: false },
      { campo: 'usa_gafas', tipo: 'si_no', titulo: '¿Usa gafas formuladas?' },
      { campo: 'usa_audifonos', tipo: 'si_no', titulo: '¿Usa audífonos?' },
    ],
  },
  {
    titulo: 'Riesgo psicosocial',
    campos: [
      { campo: 'trabajo_genera_estres', tipo: 'si_no', titulo: '¿Su trabajo le genera estrés frecuentemente?', riesgo: 'si', umbral: 30,
        alerta: 'Un tercio o más dice que el trabajo le genera estrés: revisar cargas, tiempos de entrega y el trato con jefes y compañeros.' },
      { campo: 'apoyo_familiar', tipo: 'si_no', titulo: '¿Cuenta con apoyo emocional de su familia?', riesgo: 'no', umbral: 20 },
      { campo: 'otro_empleo', tipo: 'si_no', titulo: '¿Tiene otro empleo además de este?', riesgo: 'si', umbral: 20,
        alerta: 'Una parte tiene otro empleo: si se suman jornadas, el cansancio aumenta y con él el riesgo.' },
      { campo: 'es_cuidador', tipo: 'si_no', titulo: '¿Es cuidador de un familiar enfermo o con discapacidad?', riesgo: 'si', umbral: 20,
        alerta: 'Una parte cuida a un familiar: conviene flexibilidad horaria para citas y emergencias.' },
      { campo: 'dificultades_economicas', tipo: 'si_no', titulo: '¿Tiene dificultades económicas importantes?', riesgo: 'si', umbral: 30,
        alerta: 'Un tercio o más tiene dificultades económicas importantes: se asocian con estrés, cansancio y decisiones de riesgo. Revisar auxilios y apoyos.' },
      { campo: 'equilibrio_trabajo_vida', tipo: 'si_no', titulo: '¿Siente que tiene buen equilibrio entre trabajo y vida personal?', riesgo: 'no', umbral: 30 },
    ],
  },
  {
    titulo: 'Competencias y certificaciones',
    campos: [
      { campo: 'certificaciones', tipo: 'multi', titulo: 'Certificaciones vigentes' },
      { campo: 'licencia_conduccion', tipo: 'si_no', titulo: '¿Tiene licencia de conducción vigente?' },
      { campo: 'categoria_licencia', tipo: 'opcion', titulo: 'Categoría de la licencia' },
      { campo: 'otras_certificaciones', tipo: 'texto', titulo: 'Otras certificaciones' },
    ],
  },
]

/** Lo que no se tabula, dicho en el informe para que no parezca olvido. */
export const NO_TABULADO = [
  'Teléfonos, correos, dirección y barrio: son datos de contacto de cada persona.',
  'Contactos de emergencia y su parentesco: se usan en una emergencia, no para caracterizar.',
  'Nombres, apellidos, fotografía y firma.',
  'Nombre del jefe inmediato: se registra, pero no aporta a la caracterización.',
]

// ── Normalización ─────────────────────────────────────────────────────

/** Sin tildes, en mayúsculas y con los espacios justos: así «Sí», «SI» y «sí» son lo mismo. */
export function clave(v: unknown): string {
  return String(v ?? '').trim().toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
}

/** Respuestas que dicen «no hay nada»: no son una categoría, son ausencia. */
const NEGATIVAS = new Set(['NO', 'NINGUNA', 'NINGUNO', 'NINGUN', 'N/A', 'NA', 'NO APLICA', 'NO TIENE', '-', '0', 'SIN', 'NINGUNA.'])
export const esNegativa = (v: unknown) => NEGATIVAS.has(clave(v))

/** Lo que se muestra: la forma más usada de la respuesta, tal como la escribieron. */
function formaMasUsada(formas: Record<string, number>): string {
  return Object.entries(formas).sort((a, b) => b[1] - a[1])[0][0]
}

/** Cuenta cada respuesta una vez, agrupando las que son lo mismo sin tildes. */
function contar(valores: unknown[]): { etiqueta: string; n: number }[] {
  const m: Record<string, { n: number; formas: Record<string, number> }> = {}
  for (const v of valores) {
    const t = String(v ?? '').trim()
    if (!t) continue
    const k = clave(t)
    const f = m[k] ?? (m[k] = { n: 0, formas: {} })
    f.n++
    f.formas[t] = (f.formas[t] ?? 0) + 1
  }
  return Object.values(m)
    .map(f => ({ etiqueta: formaMasUsada(f.formas), n: f.n }))
    .sort((a, b) => b.n - a.n || a.etiqueta.localeCompare(b.etiqueta))
}

/** Lo que hay en el campo de cada persona, según el tipo de pregunta. */
function valorDe(w: WP, c: Config): unknown {
  switch (c.calculo) {
    case 'edad': return edad(w.fecha_nacimiento)
    case 'antiguedad': return antiguedad(w.fecha_ingreso)
    case 'imc': return indiceMasa(w.estatura_cm, w.peso_kg) ?? undefined
    case 'estrato': return w.estrato ? `ESTRATO ${w.estrato}` : undefined
  }
  return (w as any)[c.campo]
}

function edad(fecha?: string | null): number | undefined {
  if (!fecha) return undefined
  const e = Math.floor((Date.now() - new Date(fecha).getTime()) / (365.25 * 24 * 3600 * 1000))
  return e >= 14 && e <= 110 ? e : undefined
}

function antiguedad(fecha?: string | null): number | undefined {
  if (!fecha) return undefined
  const a = Math.floor((Date.now() - new Date(fecha).getTime()) / (365.25 * 24 * 3600 * 1000))
  return a >= 0 ? a : undefined
}

// ── Resultado de cada pregunta ────────────────────────────────────────

export interface Barra { etiqueta: string; n: number; pct: number }

export interface Alerta { nivel: 1 | 2 | 3; campo: string; texto: string }

export interface Pregunta {
  seccion: string
  campo: string
  titulo: string
  tipo: Tipo
  /** Personas que respondieron esta pregunta. */
  base: number
  /** Personas en el informe. */
  total: number
  barras: Barra[]
  /** Para números: el resumen de la cifra. */
  cifras?: { promedio: number; mediana: number; minimo: number; maximo: number }
  /** Para texto que no se lista: solo cuántas personas lo escribieron. */
  soloCuenta?: boolean
  analisis: string[]
  alertas: Alerta[]
}

const pct = (n: number, base: number) => (base ? Math.round((n / base) * 1000) / 10 : 0)

function mediana(vs: number[]): number {
  const s = [...vs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 10) / 10
}

function resolver(c: Config, seccion: string, perfiles: WP[], total: number): Pregunta {
  const titulo = c.titulo ?? (FICHA.flatMap(s => s.campos).find(f => f.campo === c.campo)?.etiqueta ?? c.campo)
  const valores = perfiles.map(w => valorDe(w, c))
  const alertas: Alerta[] = []
  const analisis: string[] = []
  const base0 = (lista: unknown[]) => lista.filter(v => v !== undefined && v !== null && String(v).trim() !== '' && !(Array.isArray(v) && !v.length))

  // ── Sí / no ─────────────────────────────────────────────────────────
  if (c.tipo === 'si_no') {
    const si = valores.filter(v => clave(v) === 'SI' || v === true).length
    const no = valores.filter(v => clave(v) === 'NO' || v === false).length
    const otra = valores.filter(v => v !== undefined && v !== null && String(v).trim() !== '' && !['SI', 'NO'].includes(clave(v)) && v !== true && v !== false).length
    const base = si + no + otra
    const pSi = pct(si, base), pNo = pct(no, base)
    const barras: Barra[] = [
      { etiqueta: 'Sí', n: si, pct: pSi },
      { etiqueta: 'No', n: no, pct: pNo },
    ]
    if (otra) barras.push({ etiqueta: 'Otra respuesta', n: otra, pct: pct(otra, base) })
    if (!base) analisis.push('Nadie respondió esta pregunta.')
    else {
      analisis.push(`Respondieron ${base} de ${total}. ${pSi}% dijo que sí (${si} personas) y ${pNo}% que no (${no}).`)
      if (c.riesgo) {
        const enRiesgo = c.riesgo === 'si' ? pSi : pNo
        const lado = c.riesgo === 'si' ? 'sí' : 'no'
        if (enRiesgo >= (c.umbral ?? 101)) {
          const nivel: 1 | 2 | 3 = enRiesgo >= 2 * (c.umbral ?? 101) ? 3 : 2
          if (c.alerta) alertas.push({ nivel, campo: c.campo, texto: c.alerta })
          analisis.push(`Es un dato de atención: ${enRiesgo}% respondió «${lado}», por encima del ${c.umbral}% que pide revisar.`)
        } else {
          analisis.push(`Está por debajo del ${c.umbral}% que pide atención.`)
        }
      }
    }
    if (c.nota) analisis.push(c.nota)
    return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras, analisis, alertas }
  }

  // ── Opción única ────────────────────────────────────────────────────
  if (c.tipo === 'opcion') {
    const reales = base0(valores).filter(v => !esNegativa(v))
    const ninguna = base0(valores).length - reales.length
    let cuenta = contar(reales)
    // Lo que apareció una sola vez se agrupa cuando hay muchas categorías:
    // con una persona en un renglón el informe la estaría señalando.
    if (cuenta.length > 8) {
      const pocas = cuenta.filter(x => x.n < 2)
      const resto = cuenta.filter(x => x.n >= 2)
      cuenta = pocas.length ? [...resto, { etiqueta: `Otras (una persona cada una, ${pocas.length} respuestas)`, n: pocas.reduce((a, b) => a + b.n, 0) }] : resto
    }
    const base = reales.length + ninguna
    const barras: Barra[] = cuenta.map(x => ({ etiqueta: x.etiqueta, n: x.n, pct: pct(x.n, base) }))
    if (ninguna) barras.push({ etiqueta: 'Ninguna / no aplica', n: ninguna, pct: pct(ninguna, base) })
    if (!base) analisis.push('Nadie respondió esta pregunta.')
    else {
      // Si la mayoría respondió «ninguna», eso es lo que se dice; una categoría de una persona no es la respuesta típica.
      const top = cuenta[0]
      const mayoriaNinguna = ninguna > (top?.n ?? 0)
      const lider = mayoriaNinguna ? 'Ninguna / no aplica' : top ? top.etiqueta : 'ninguna'
      const nLider = mayoriaNinguna ? ninguna : top ? top.n : 0
      analisis.push(`Respondieron ${base} de ${total}. La respuesta más frecuente es «${lider}» (${pct(nLider, base)}%).`)
      if (cuenta.length > 1) analisis.push(`Hay ${cuenta.length} respuestas distintas.`)
      if (c.disparan && c.umbral !== undefined) {
        const sumaDisparan = cuenta.filter(x => c.disparan!.some(d => clave(x.etiqueta).includes(d))).reduce((a, b) => a + b.n, 0)
        const pDisp = pct(sumaDisparan, base)
        if (sumaDisparan && pDisp >= c.umbral) {
          const nivel: 1 | 2 | 3 = pDisp >= 2 * c.umbral ? 3 : 2
          if (c.alerta) alertas.push({ nivel, campo: c.campo, texto: c.alerta })
          analisis.push(`Es un dato de atención: ${pDisp}% cae en esa respuesta, por encima del ${c.umbral}% que pide revisar.`)
        }
      }
    }
    // Las fichas que todavía no tienen la respuesta no son «ninguna»: se dice cuántas faltan.
    if (base && base < total) analisis.push(`${total - base} ${total - base === 1 ? 'persona no respondió' : 'personas no respondieron'}.`)
    if (c.nota) analisis.push(c.nota)
    if (c.campo === 'arl') {
      const variantes = variantesProbables(cuenta)
      if (variantes.length) analisis.push(`Hay nombres muy parecidos que probablemente son el mismo, escritos distinto: ${variantes.join('; ')}. Conviene unificarlos.`)
    }
    return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras, analisis, alertas }
  }

  // ── Múltiple (lista) ────────────────────────────────────────────────
  if (c.tipo === 'multi') {
    const listas = valores.map(v => (Array.isArray(v) ? v : [])).map(l => l.map(x => String(x ?? '').trim()).filter(Boolean))
    const conRespuesta = listas.filter(l => l.length).length
    const aplanado = listas.flat().filter(x => !esNegativa(x))
    const cuenta = contar(aplanado)
    const base = conRespuesta
    const barras: Barra[] = cuenta.slice(0, 16).map(x => ({ etiqueta: x.etiqueta, n: x.n, pct: pct(x.n, base) }))
    if (!base) analisis.push('Nadie respondió esta pregunta.')
    else {
      analisis.push(`Respondieron ${base} de ${total}. Cada persona puede marcar varias respuestas, así que los porcentajes no suman 100.`)
      if (cuenta.length) analisis.push(`Lo que más se repite es «${cuenta[0].etiqueta}» (${pct(cuenta[0].n, base)}% de quienes respondieron).`)
      if (c.disparan && c.umbral !== undefined) {
        const quienes = listas.filter(l => l.some(x => c.disparan!.some(d => clave(x).includes(d)))).length
        const pDisp = pct(quienes, base)
        if (quienes && pDisp >= c.umbral) {
          const nivel: 1 | 2 | 3 = pDisp >= 2 * c.umbral ? 3 : 2
          if (c.alerta) alertas.push({ nivel, campo: c.campo, texto: c.alerta })
          analisis.push(`Es un dato de atención: ${pDisp}% lo marcó.`)
        }
      }
    }
    if (c.nota) analisis.push(c.nota)
    return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras, analisis, alertas }
  }

  // ── Número ──────────────────────────────────────────────────────────
  if (c.tipo === 'numero') {
    const nums = valores
      .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
      .map(v => (typeof v === 'number' ? v : Number(String(v).replace(',', '.'))))
      .filter(v => Number.isFinite(v))
    const base = nums.length
    const rangos = c.rangos ?? []
    const barras: Barra[] = rangos.map(r => {
      const n = nums.filter(v => v >= r.desde && v <= r.hasta).length
      return { etiqueta: r.etiqueta, n, pct: pct(n, base) }
    })
    const cifras = base ? {
      promedio: Math.round((nums.reduce((a, b) => a + b, 0) / base) * 10) / 10,
      mediana: mediana(nums),
      minimo: Math.min(...nums),
      maximo: Math.max(...nums),
    } : undefined
    if (!base) analisis.push('Nadie respondió esta pregunta.')
    else {
      analisis.push(`Respondieron ${base} de ${total}. El promedio es ${cifras!.promedio} y la mediana ${cifras!.mediana}; van desde ${cifras!.minimo} hasta ${cifras!.maximo}.`)
      if (c.dispara) {
        const quienes = nums.filter(c.dispara).length
        const pDisp = pct(quienes, base)
        if (quienes && pDisp >= (c.umbral ?? 101)) {
          const nivel: 1 | 2 | 3 = pDisp >= 2 * (c.umbral ?? 101) ? 3 : 2
          if (c.alerta) alertas.push({ nivel, campo: c.campo, texto: c.alerta })
          analisis.push(`Es un dato de atención: ${pDisp}% está en ese rango, por encima del ${c.umbral}% que pide revisar.`)
        }
      }
      if (c.calculo === 'imc') {
        const altos = nums.filter(v => v >= 25).length
        analisis.push(`Sobrepeso u obesidad: ${pct(altos, base)}% (${altos} personas). Es un indicador para hábitos y vigilancia, no un diagnóstico individual.`)
      }
    }
    if (base && base < total) analisis.push(`${total - base} ${total - base === 1 ? 'persona no respondió' : 'personas no respondieron'}.`)
    if (c.nota) analisis.push(c.nota)
    return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras, cifras, analisis, alertas }
  }

  // ── Texto libre ─────────────────────────────────────────────────────
  const escritas = valores.map(v => String(v ?? '').trim()).filter(t => t && !esNegativa(t))
  const base = escritas.length
  if (c.listar === false) {
    if (!base) analisis.push('Nadie lo diligenció.')
    else analisis.push(`${base} de ${total} lo diligenciaron. Por ser información personal y de salud, no se listan por nombre.`)
    return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras: [], soloCuenta: true, analisis, alertas }
  }
  const cuenta = contar(escritas).filter(x => x.n >= 2)
  const barras: Barra[] = cuenta.slice(0, 10).map(x => ({ etiqueta: x.etiqueta, n: x.n, pct: pct(x.n, base) }))
  if (!base) analisis.push('Nadie lo diligenció.')
  else {
    analisis.push(`${base} de ${total} lo diligenciaron.`)
    if (cuenta.length) analisis.push(`Las respuestas que más se repiten son «${cuenta.slice(0, 3).map(x => x.etiqueta).join('», «')}». Las demás aparecen una sola vez.`)
    else analisis.push('Las respuestas son todas distintas: no hay un patrón que resumir.')
  }
  if (c.nota) analisis.push(c.nota)
  return { seccion, campo: c.campo, titulo, tipo: c.tipo, base, total, barras, analisis, alertas }
}

/** Nombres que se parecen tanto que casi seguro son el mismo escrito distinto. */
function variantesProbables(cuenta: { etiqueta: string; n: number }[]): string[] {
  const out: string[] = []
  for (let i = 0; i < cuenta.length; i++) {
    for (let j = i + 1; j < cuenta.length; j++) {
      const a = clave(cuenta[i].etiqueta), b = clave(cuenta[j].etiqueta)
      if (Math.min(a.length, b.length) < 4) continue
      if (levenshtein(a, b) <= 2) out.push(`«${cuenta[i].etiqueta}» (${cuenta[i].n}) y «${cuenta[j].etiqueta}» (${cuenta[j].n})`)
    }
  }
  return out
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return d[m][n]
}

// ── El informe completo ───────────────────────────────────────────────

export interface Informe {
  total: number
  secciones: { titulo: string; intro?: string; preguntas: Pregunta[] }[]
  /** Lectura general, en dos o tres frases. */
  lectura: string[]
  /** Las alertas de todo el informe, de mayor a menor nivel. */
  alertas: Alerta[]
}

export function caracterizar(perfiles: WP[]): Informe {
  const total = perfiles.length
  const secciones = SECCIONES.map(s => ({
    titulo: s.titulo,
    intro: s.intro,
    preguntas: s.campos.map(c => resolver(c, s.titulo, perfiles, total)),
  }))

  const todas = secciones.flatMap(s => s.preguntas)
  const alertas = todas.flatMap(p => p.alertas)
    .sort((a, b) => b.nivel - a.nivel)

  const masComun = (campo: string) => todas.find(p => p.campo === campo)?.barras[0]

  const lectura: string[] = []
  if (total) {
    const sexo = masComun('sexo'), edadP = todas.find(p => p.titulo.startsWith('Edad'))
    const contrato = masComun('tipo_contrato'), estudios = masComun('nivel_educativo')
    const partes = [`Se analizaron ${total} fichas de trabajadores.`]
    if (edadP?.cifras) partes.push(`La edad promedio es ${edadP.cifras.promedio} años.`)
    if (sexo) partes.push(`La mayoría es ${sexo.etiqueta.toLowerCase()} (${sexo.pct}%).`)
    if (estudios) partes.push(`El nivel educativo más frecuente es «${estudios.etiqueta}» (${estudios.pct}%).`)
    if (contrato) partes.push(`El tipo de contrato más frecuente es «${contrato.etiqueta}» (${contrato.pct}%).`)
    lectura.push(partes.join(' '))
    lectura.push(alertas.length
      ? `Hay ${alertas.length} ${alertas.length === 1 ? 'dato' : 'datos'} que piden atención, los de nivel 3 primero.`
      : 'No se encontraron datos que pidan atención por encima de los umbrales definidos.')
  }

  return { total, secciones, lectura, alertas }
}
