/**
 * Catálogo de permisos: qué puede hacer cada cuenta, módulo por módulo.
 *
 * Cada módulo tiene sus acciones (ver, crear, editar, eliminar, y las que son
 * propias de él, como «emitir certificados»). El servidor verifica el permiso en
 * cada ruta de la API; la pantalla de Configuración muestra este mismo catálogo,
 * así que lo que se marca es lo que de verdad se puede hacer.
 *
 * Los identificadores son `modulo.accion`. Los que ya existían conservan su
 * nombre, para que las cuentas guardadas sigan funcionando.
 */

export interface Permiso { id: string; label: string; descripcion: string }
export interface GrupoPermisos { grupo: string; permisos: Permiso[] }

/** Acciones CRUD que casi todo módulo tiene. */
const ver = (modulo: string, descripcion: string): Permiso =>
  ({ id: `${modulo}.ver`, label: 'Ver', descripcion })
const crear = (modulo: string, descripcion: string): Permiso =>
  ({ id: `${modulo}.crear`, label: 'Crear', descripcion })
const editar = (modulo: string, descripcion: string): Permiso =>
  ({ id: `${modulo}.editar`, label: 'Editar', descripcion })
const eliminar = (modulo: string, descripcion: string): Permiso =>
  ({ id: `${modulo}.eliminar`, label: 'Eliminar', descripcion })

export const CATALOGO_PERMISOS: GrupoPermisos[] = [
  {
    grupo: 'Contratistas',
    permisos: [
      { id: 'contratistas.ver', label: 'Ver', descripcion: 'Ver la bandeja de hallazgos que llegan desde Gestión de Contratistas' },
      { id: 'contratistas.gestionar', label: 'Aceptar o rechazar', descripcion: 'Aceptar un hallazgo (crea el registro en la Matriz) o rechazarlo con motivo' },
      { id: 'contratistas.eliminar', label: 'Eliminar', descripcion: 'Borrar hallazgos de la bandeja. No tiene vuelta atrás' },
    ],
  },
  {
    grupo: 'Tablero',
    permisos: [
      { id: 'tablero.ver', label: 'Ver', descripcion: 'Ver la pantalla de inicio (tablero) en el menú' },
      { id: 'tablero.editar', label: 'Editar', descripcion: 'Cambiar las tarjetas y las imágenes de la cartelera que ven los trabajadores' },
    ],
  },
  {
    grupo: 'Personas',
    permisos: [
      ver('personal', 'Ver el listado, las hojas de vida y la información sociodemográfica'),
      crear('personal', 'Registrar personas nuevas e importarlas desde Excel'),
      editar('personal', 'Modificar datos, cargo, sede y grupos'),
      { id: 'personal.retirar', label: 'Retirar y reactivar', descripcion: 'Dar de baja trabajadores y reincorporarlos' },
      { id: 'personal.eliminar', label: 'Eliminar definitivamente', descripcion: 'Borrar a la persona y su historial. No tiene vuelta atrás' },
    ],
  },
  {
    grupo: 'Organización',
    permisos: [
      { id: 'organizacion.ver', label: 'Ver', descripcion: 'Ver áreas y grupos de trabajo' },
      { id: 'organizacion.crear', label: 'Crear', descripcion: 'Crear áreas y grupos' },
      { id: 'organizacion.editar', label: 'Editar', descripcion: 'Renombrar áreas y grupos, y asignar personas a ellos' },
      { id: 'organizacion.eliminar', label: 'Eliminar', descripcion: 'Borrar áreas y grupos' },
    ],
  },
  {
    grupo: 'Formación',
    permisos: [
      ver('formacion', 'Ver de toda la empresa: capacitaciones, perfiles, trazabilidad, asistencia, inscripciones y certificados'),
      { id: 'formacion.ver.propio', label: 'Ver lo propio', descripcion: 'Ver solo sus propias capacitaciones, inscripciones y certificados. No ve los de los demás' },
      crear('formacion', 'Crear capacitaciones, subir material y diapositivas'),
      editar('formacion', 'Editar capacitaciones, bloques, perfiles y la trazabilidad de cada persona'),
      eliminar('formacion', 'Eliminar capacitaciones y su material'),
      { id: 'formacion.asignar', label: 'Asignar', descripcion: 'Asignar capacitaciones a personas, a perfiles y al plan, y cambiar las fechas' },
      { id: 'formacion.asistencia', label: 'Tomar asistencia', descripcion: 'Registrar la lista de asistencia de una capacitación' },
      { id: 'formacion.certificar', label: 'Emitir certificados', descripcion: 'Emitir certificados' },
    ],
  },
  {
    grupo: 'Plan anual',
    permisos: [
      ver('plan', 'Ver el plan anual de trabajo y su cobertura'),
      editar('plan', 'Crear y editar planes, actividades y fechas'),
      { id: 'plan.activar', label: 'Activar', descripcion: 'Poner en marcha un plan anual' },
      eliminar('plan', 'Eliminar actividades del plan'),
    ],
  },
  {
    grupo: 'Evaluaciones',
    permisos: [
      ver('evaluaciones', 'Ver las evaluaciones y sus preguntas'),
      crear('evaluaciones', 'Crear evaluaciones e importar preguntas'),
      editar('evaluaciones', 'Editar evaluaciones y sus preguntas'),
      eliminar('evaluaciones', 'Eliminar evaluaciones'),
    ],
  },
  {
    grupo: 'Autoevaluación SG-SST',
    permisos: [
      ver('autoevaluacion', 'Ver las autoevaluaciones de Estándares Mínimos, sus resultados y el historial'),
      crear('autoevaluacion', 'Iniciar una autoevaluación anual o un seguimiento'),
      editar('autoevaluacion', 'Calificar cada criterio, escribir observaciones, planes de acción y subir evidencias'),
      { id: 'autoevaluacion.cerrar', label: 'Cerrar', descripcion: 'Cerrar la evaluación para que su resultado quede guardado. Después no se modifica' },
      eliminar('autoevaluacion', 'Eliminar autoevaluaciones que todavía están en borrador'),
    ],
  },
  {
    grupo: 'Inteligencia artificial',
    permisos: [
      { id: 'ia.usar', label: 'Usar la IA SST', descripcion: 'Generar capacitaciones y material con IA' },
    ],
  },
  {
    grupo: 'Documentos SST',
    permisos: [
      ver('documentos', 'Ver los documentos del SG-SST'),
      crear('documentos', 'Subir documentos nuevos'),
      editar('documentos', 'Editar documentos y publicarlos'),
      eliminar('documentos', 'Eliminar documentos'),
    ],
  },
  {
    grupo: 'Firmas',
    permisos: [
      { id: 'firmas.ver', label: 'Ver', descripcion: 'Ver las firmas registradas de las personas' },
      { id: 'firmas.editar', label: 'Editar', descripcion: 'Registrar y cambiar firmas de capacitador' },
      { id: 'firma.propia', label: 'Registrar su propia firma', descripcion: 'Registrar la firma de su cuenta (Mi Firma). Es la que sale en las órdenes y documentos que firma' },
    ],
  },
  {
    grupo: 'Reportes HSE (RePortal)',
    permisos: [
      { id: 'sst.reportes.ver', label: 'Ver', descripcion: 'Ver las tarjetas de reporte que envían los trabajadores' },
      { id: 'sst.reportes.gestionar', label: 'Gestionar', descripcion: 'Registrar el seguimiento y relacionarlos con la matriz de mejoras' },
      { id: 'sst.reportes.responder', label: 'Responder acciones asignadas', descripcion: 'Ver solo los reportes que se le asignaron y dejar constancia de lo que se hizo. No cierra el reporte' },
      { id: 'sst.reportes.corregir', label: 'Corregir', descripcion: 'Enmendar lo que escribió el trabajador cuando quedó mal diligenciado' },
      { id: 'sst.reportes.eliminar', label: 'Eliminar', descripcion: 'Borrar reportes. No tiene vuelta atrás' },
    ],
  },
  {
    grupo: 'Radar',
    permisos: [
      ver('radar', 'Ver el radar de riesgos y sus asuntos'),
      crear('radar', 'Registrar asuntos y observaciones'),
      editar('radar', 'Editar la matriz del radar y los asuntos'),
      eliminar('radar', 'Eliminar registros del radar'),
    ],
  },
  {
    grupo: 'Fincas',
    permisos: [
      ver('fincas', 'Ver las fincas'),
      crear('fincas', 'Crear fincas'),
      editar('fincas', 'Editar fincas'),
      eliminar('fincas', 'Eliminar fincas'),
    ],
  },
  {
    grupo: 'Participación',
    permisos: [
      { id: 'sst.participacion.ver', label: 'Ver', descripcion: 'Ver quién participó en la identificación de peligros y sus respuestas' },
      { id: 'sst.participacion.exportar', label: 'Exportar', descripcion: 'Descargar formularios en PDF y los resultados en Excel' },
      { id: 'sst.participacion.administrar', label: 'Abrir y cerrar', descripcion: 'Cerrar el periodo para que nadie más responda, y volverlo a abrir' },
      { id: 'sst.participacion.eliminar', label: 'Eliminar respuestas', descripcion: 'Borrar respuestas ya registradas. No tiene vuelta atrás' },
      { id: 'sst.modulos.ver', label: 'Ver módulos', descripcion: 'Ver los módulos de participación y lo que respondieron' },
      { id: 'sst.modulos.gestionar', label: 'Gestionar módulos', descripcion: 'Crear módulos, escribir sus preguntas y abrirlos o cerrarlos' },
    ],
  },
  {
    grupo: 'Inspecciones',
    permisos: [
      ver('inspecciones', 'Ver las inspecciones y sus formatos'),
      crear('inspecciones', 'Registrar inspecciones'),
      editar('inspecciones', 'Editar inspecciones y los formatos'),
      eliminar('inspecciones', 'Eliminar inspecciones'),
    ],
  },
  {
    grupo: 'Emergencias',
    permisos: [
      ver('emergencias', 'Ver recursos y sitios de emergencia'),
      crear('emergencias', 'Registrar recursos y sitios'),
      editar('emergencias', 'Editar recursos, sitios y sus fotos'),
      eliminar('emergencias', 'Eliminar recursos y sitios'),
    ],
  },
  {
    grupo: 'Salud ocupacional',
    permisos: [
      { id: 'sst.salud.ver', label: 'Ver', descripcion: 'Ver la matriz de exámenes, las recomendaciones, las citas, las órdenes y el formato FR45' },
      { id: 'sst.salud.matriz.importar', label: 'Subir la matriz (Excel)', descripcion: 'Cargar la matriz de exámenes desde un Excel' },
      { id: 'sst.salud.examen.crear', label: 'Registrar exámenes', descripcion: 'Anotar un examen realizado a una persona' },
      { id: 'sst.salud.examen.editar', label: 'Editar exámenes', descripcion: 'Corregir fecha, concepto o datos de un examen' },
      { id: 'sst.salud.examen.eliminar', label: 'Eliminar exámenes', descripcion: 'Borrar un examen registrado' },
      { id: 'sst.salud.recomendacion.crear', label: 'Crear recomendaciones', descripcion: 'Escribir una recomendación en borrador' },
      { id: 'sst.salud.recomendacion.editar', label: 'Editar el texto', descripcion: 'Cambiar el texto de una recomendación que aún no está firmada' },
      { id: 'sst.salud.recomendacion.publicar', label: 'Publicar para firma', descripcion: 'Enviar la recomendación al trabajador para que la firme' },
      { id: 'sst.salud.recomendacion.seguimiento', label: 'Registrar seguimiento', descripcion: 'Anotar el seguimiento y marcar si se cumplió o no aplica' },
      { id: 'sst.salud.recomendacion.eliminar', label: 'Eliminar recomendaciones', descripcion: 'Borrar una recomendación que no se ha firmado' },
      { id: 'sst.salud.cita.editar', label: 'Gestionar citas', descripcion: 'Cambiar el estado de las citas médicas' },
      { id: 'sst.salud.cargos.editar', label: 'Profesiograma', descripcion: 'Crear, renombrar y eliminar cargos, asignar exámenes y el cargo de cada persona' },
      { id: 'sst.salud.ips.editar', label: 'IPS', descripcion: 'Registrar, renombrar y activar o desactivar las IPS' },
      { id: 'sst.salud.ordenes.crear', label: 'Crear órdenes a IPS', descripcion: 'Generar una orden de examen para una IPS' },
      { id: 'sst.salud.ordenes.eliminar', label: 'Eliminar órdenes', descripcion: 'Borrar una orden de IPS' },
    ],
  },
  {
    grupo: 'Entregas',
    permisos: [
      { id: 'sst.entregas.ver', label: 'Ver', descripcion: 'Ver qué se le ha entregado a cada trabajador y descargar el soporte' },
      { id: 'sst.entregas.registrar', label: 'Registrar', descripcion: 'Anotar entregas de EPP, dotación y bebida hidratante, y definir qué se entrega' },
    ],
  },
  {
    grupo: 'Comités',
    permisos: [
      { id: 'comites.ver', label: 'Ver', descripcion: 'Ver los comités, sus integrantes y sus actas' },
      { id: 'comites.actas', label: 'Diligenciar actas', descripcion: 'Programar reuniones y levantar el acta de su propio comité' },
      { id: 'comites.administrar', label: 'Administrar', descripcion: 'Registrar comités, su vigencia, su conformación y el papel de cada integrante' },
    ],
  },
  {
    grupo: 'Control operativo',
    permisos: [
      { id: 'accesos.ver', label: 'Ver movimientos', descripcion: 'Ver el registro de ingresos y salidas de sus porterías' },
      { id: 'accesos.ver.todas', label: 'Ver todas las porterías', descripcion: 'Ver el movimiento de toda la empresa sin tener porterías asignadas' },
      { id: 'accesos.ingreso', label: 'Registrar ingresos', descripcion: 'Marcar entradas en portería' },
      { id: 'accesos.salida', label: 'Registrar salidas', descripcion: 'Marcar salidas en portería' },
      { id: 'accesos.manual', label: 'Registrar a mano', descripcion: 'Dejar un movimiento escribiendo la hora de entrada y de salida. Queda señalado como manual, con el motivo' },
      { id: 'accesos.exportar', label: 'Exportar', descripcion: 'Descargar los movimientos en PDF y Excel' },
      { id: 'accesos.sedes', label: 'Administrar sedes', descripcion: 'Crear y editar porterías y sus operadores' },
    ],
  },
  {
    grupo: 'Reportes y auditoría',
    permisos: [
      ver('reportes', 'Ver los reportes generales de la empresa'),
      { id: 'reportes.exportar', label: 'Exportar', descripcion: 'Descargar los reportes en PDF y Excel' },
      { id: 'auditoria.ver', label: 'Ver auditoría', descripcion: 'Ver el registro de quién hizo qué en la plataforma' },
    ],
  },
  {
    grupo: 'Notificaciones',
    permisos: [
      ver('notificaciones', 'Ver los recordatorios enviados'),
      crear('notificaciones', 'Enviar recordatorios'),
      editar('notificaciones', 'Editar recordatorios'),
      eliminar('notificaciones', 'Eliminar recordatorios'),
    ],
  },
  {
    grupo: 'Configuración',
    permisos: [
      { id: 'config.usuarios', label: 'Administrar cuentas', descripcion: 'Crear cuentas de acceso, cambiar su rol y asignarles permisos. Solo el superadministrador' },
      { id: 'config.empresa', label: 'Ajustes de empresa', descripcion: 'Datos de la empresa y tema visual' },
    ],
  },
  {
    grupo: 'Sistema',
    permisos: [
      { id: 'sistema.mantenimiento', label: 'Mantenimiento', descripcion: 'Herramientas de la base de datos, empresas y almacenamiento. Solo el superadministrador' },
    ],
  },
]

export const TODOS_LOS_PERMISOS = CATALOGO_PERMISOS.flatMap(g => g.permisos.map(p => p.id))

/**
 * Capacidades que el administrador no hereda: el superadministrador las concede
 * a mano, a quien corresponda.
 */
export const SOLO_SUPERADMIN = [
  // Crear cuentas, asignar roles y habilitar permisos: lo hace solo el superadministrador.
  'config.usuarios',
  'config.empresa',
  // Escribir una hora de entrada o de salida a mano reescribe la evidencia de
  // quién estuvo en la finca, así que no lo puede hacer quien opera la portería.
  'accesos.manual',
  'personal.eliminar',
  'sst.participacion.eliminar',
  'sst.reportes.corregir',
  'sst.reportes.eliminar',
  // Datos de salud del trabajador: el superadministrador los concede a mano.
  'sst.salud.ver',
  'sst.salud.matriz.importar',
  'sst.salud.examen.crear', 'sst.salud.examen.editar', 'sst.salud.examen.eliminar',
  'sst.salud.recomendacion.crear', 'sst.salud.recomendacion.editar', 'sst.salud.recomendacion.publicar',
  'sst.salud.recomendacion.seguimiento', 'sst.salud.recomendacion.eliminar',
  'sst.salud.cita.editar', 'sst.salud.cargos.editar', 'sst.salud.ips.editar',
  'sst.salud.ordenes.crear', 'sst.salud.ordenes.eliminar',
  // Radar, emergencias e inspecciones: el menú los reservaba al superadministrador.
  'inspecciones.ver', 'inspecciones.crear', 'inspecciones.editar', 'inspecciones.eliminar',
  'emergencias.ver', 'emergencias.crear', 'emergencias.editar', 'emergencias.eliminar',
  'fincas.ver', 'fincas.crear', 'fincas.editar', 'fincas.eliminar',
  'contratistas.ver', 'contratistas.gestionar', 'contratistas.eliminar',
  'sistema.mantenimiento',
]

/** Plantilla inicial que se propone al elegir un rol. Es editable. */
export const PERMISOS_POR_ROL: Record<string, string[]> = {
  superadmin: TODOS_LOS_PERMISOS,
  portero: ['accesos.ver', 'accesos.ingreso', 'accesos.salida'],
  // Cuenta de solo lectura: consulta el movimiento de todas las porterías sin
  // tener ninguna asignada y sin poder registrar ingresos ni salidas.
  consulta: [
    'accesos.ver', 'accesos.ver.todas', 'accesos.exportar',
    'personal.ver', 'formacion.ver', 'reportes.ver',
    'sst.participacion.ver', 'sst.modulos.ver', 'sst.reportes.ver',
    'sst.entregas.ver',
  ],
  worker: [],
  // Dos cuentas de oficio, no de persona: el almacén y el analista de SST.
  almacen: [
    'personal.ver',
    'sst.entregas.ver', 'sst.entregas.registrar', 'firma.propia',
  ],
  // Quien ejecuta lo que sale de un reporte. Solo ve lo que se le asignó.
  responsable: ['sst.reportes.responder', 'firma.propia'],
  // Cuenta de oficio del comité: levanta sus actas, pero no entra a la matriz ni al Radar.
  comite: ['comites.ver', 'comites.actas', 'organizacion.ver'],
  // Talento humano: personal y exámenes médicos, sin cambiar cuentas ni permisos.
  talento_humano: [
    'personal.ver', 'personal.editar',
    'sst.salud.ver', 'sst.salud.examen.crear', 'sst.salud.examen.editar',
    'sst.salud.recomendacion.crear', 'sst.salud.recomendacion.editar',
    'sst.salud.recomendacion.publicar', 'sst.salud.recomendacion.seguimiento',
    'sst.salud.cita.editar', 'sst.salud.ordenes.crear', 'firma.propia',
  ],
  analista_sst: [
    'personal.ver', 'formacion.ver',
    'contratistas.ver', 'contratistas.gestionar',
    'sst.entregas.ver', 'sst.entregas.registrar',
    'sst.participacion.ver', 'sst.modulos.ver', 'sst.reportes.ver',
  ],
}

/**
 * Los roles de plataforma, para no repetir nombres y colores en cada pantalla.
 *
 * OJO: la tabla `users` tiene una restricción con esta misma lista. Agregar un
 * rol aquí y no allá hace que crear el usuario falle con un error de la base.
 * Se cambian los dos, en la misma entrega.
 */
export const ROLES: { id: string; label: string; descripcion: string; color: string }[] = [
  { id: 'consulta',   label: 'Consulta',           color: '#8B5CF6', descripcion: 'solo lectura, sin registrar nada' },
  { id: 'portero',    label: 'Portero',            color: '#06B6D4', descripcion: 'acceso solo a portería/ingreso/salida' },
  { id: 'almacen',    label: 'Almacén',            color: '#0EA5E9', descripcion: 'entrega de EPP y elementos, nada más' },
  { id: 'analista_sst', label: 'Analista SST',     color: '#14B8A6', descripcion: 'entregas y consulta de lo del SG-SST' },
  { id: 'responsable', label: 'Responsable de acción', color: '#6366F1', descripcion: 'ejecuta las acciones de los reportes que se le asignan' },
  { id: 'comite',     label: 'Comités',            color: '#A855F7', descripcion: 'levanta las actas de su comité y propone acciones a la matriz' },
  { id: 'talento_humano', label: 'Talento humano', color: '#EC4899', descripcion: 'consulta y edita personal y exámenes médicos, sin cambiar cuentas ni permisos' },
  { id: 'superadmin', label: 'Superadministrador', color: '#EF4444', descripcion: 'control total de la plataforma' },
]

export const ROL = (id: string) =>
  ROLES.find(r => r.id === id) ?? { id, label: 'Trabajador', color: '#10B981', descripcion: '' }

/** Ningún rol de consulta debe poder escribir, por mucho que se marque la casilla. */
export const SOLO_LECTURA = new Set(['consulta'])

/**
 * Lo que una cuenta de consulta puede tener. Se filtra aquí y no solo en la
 * pantalla: si alguien marca por error "Registrar ingresos" en una cuenta de
 * consulta, o lo manda directo al API, no debe surtir efecto.
 */
const PERMISOS_DE_LECTURA = new Set(
  TODOS_LOS_PERMISOS.filter(p => p.endsWith('.ver') || p.endsWith('.ver.todas') || p.endsWith('.exportar'))
)

/**
 * Ids que ya no existen, con lo que los reemplaza. Las cuentas guardadas antes de
 * dividir los permisos siguen funcionando: al leerlas, cada id viejo se cambia por
 * sus equivalentes nuevos. No se reescribe la base.
 */
export const SALUD_ESCRIBIR = [
  'sst.salud.matriz.importar', 'sst.salud.examen.crear', 'sst.salud.examen.editar', 'sst.salud.examen.eliminar',
  'sst.salud.recomendacion.crear', 'sst.salud.recomendacion.editar', 'sst.salud.recomendacion.publicar',
  'sst.salud.recomendacion.seguimiento', 'sst.salud.recomendacion.eliminar',
  'sst.salud.cita.editar', 'sst.salud.cargos.editar', 'sst.salud.ips.editar',
  'sst.salud.ordenes.crear', 'sst.salud.ordenes.eliminar',
]
const ALIAS_LEGADOS: Record<string, string[]> = {
  'sst.salud.gestionar': SALUD_ESCRIBIR,
  'organizacion.editar': ['organizacion.crear', 'organizacion.editar', 'organizacion.eliminar'],
  'formacion.gestionar': ['formacion.editar', 'formacion.asignar', 'formacion.asistencia'],
  'firmas.editar': ['firmas.editar', 'firma.propia'],
}

/** Cambia los ids viejos por los nuevos y quita duplicados. */
export function normalizarPermisos(lista: string[] | null | undefined): string[] {
  if (!lista || !lista.length) return []
  const salida = new Set<string>()
  for (const p of lista) {
    if (ALIAS_LEGADOS[p]) ALIAS_LEGADOS[p].forEach(n => salida.add(n))
    else salida.add(p)
  }
  return [...salida]
}

/**
 * El superadmin siempre puede todo, según regla del negocio. Para los demás, si
 * no se ha guardado una lista propia se usa la plantilla de su rol.
 */
export function permisosEfectivos(role: string, permissions?: string[] | null): string[] {
  if (role === 'superadmin') return TODOS_LOS_PERMISOS
  // La lista guardada es la única fuente. La plantilla de rol solo sirve para
  // llenar el formulario al crear o cambiar una cuenta; no se hereda. Así
  // cambiar una plantilla no le cambia los permisos a nadie.
  const propios = normalizarPermisos(permissions)
  if (SOLO_LECTURA.has(role)) return propios.filter(p => PERMISOS_DE_LECTURA.has(p))
  return propios
}

export function tienePermiso(role: string, permissions: string[] | null | undefined, permiso: string): boolean {
  return permisosEfectivos(role, permissions).includes(permiso)
}

/** ¿Puede esta cuenta hacer esto? Recibe el usuario tal como lo devuelve la sesión o la base. */
export function puedeUsuario(
  u: { role?: string | null; permissions?: string[] | null } | null | undefined,
  permiso: string,
): boolean {
  return !!u?.role && tienePermiso(u.role, u.permissions, permiso)
}

/*
* Qué permiso abre cada pantalla del menú. Lo que no aparece aquí no pide
* permiso (la firma propia, la cartelera), o lo decide superadminOnly.
*/
export const PERMISO_DE_RUTA: Record<string, string> = {
  '/dashboard/users': 'personal.ver',
  '/dashboard/inicio': 'tablero.ver',
  '/dashboard/my-signature': 'firma.propia',
  '/dashboard/gestion-sst/tu-cuentas': 'sst.participacion.ver',
  '/dashboard/users/retirados': 'personal.ver',
  '/dashboard/worker-profiles': 'personal.ver',
  '/dashboard/areas': 'organizacion.ver',
  '/dashboard/groups': 'organizacion.ver',
  '/dashboard/trainings': 'formacion.ver',
  '/dashboard/profiles': 'formacion.ver',
  '/dashboard/enrollments': 'formacion.ver',
  '/dashboard/attendance-lists': 'formacion.ver',
  '/dashboard/certificates': 'formacion.ver',
  '/dashboard/plan': 'plan.ver',
  '/dashboard/control-operativo': 'accesos.ver',
  '/dashboard/control-operativo/porteria': 'accesos.ingreso',
  '/dashboard/control-operativo/salida': 'accesos.salida',
  '/dashboard/reports': 'reportes.ver',
  '/dashboard/notifications': 'notificaciones.ver',
  '/dashboard/settings': 'config.usuarios',
  '/dashboard/comites': 'comites.ver',
  '/dashboard/gestion-sst/participacion': 'sst.participacion.ver',
  '/dashboard/gestion-sst/reportal': 'sst.reportes.ver',
  '/dashboard/gestion-sst/documentos': 'documentos.ver',
  '/dashboard/gestion-sst/radar': 'radar.ver',
  '/dashboard/gestion-sst/contratistas': 'contratistas.ver',
  '/dashboard/gestion-sst/matriz': 'radar.ver',
  '/dashboard/gestion-sst/autoevaluacion': 'autoevaluacion.ver',
  '/dashboard/gestion-sst/matriz/fincas': 'fincas.ver',
  '/dashboard': 'reportes.ver',
  '/dashboard/gestion-sst/salud': 'sst.salud.ver',
  '/dashboard/gestion-sst/entregas': 'sst.entregas.ver',
  '/dashboard/inspecciones': 'inspecciones.ver',
  '/dashboard/observacion-comportamiento': 'inspecciones.ver',
  '/dashboard/emergencias/recursos': 'emergencias.ver',
  '/dashboard/emergencias/sitios': 'emergencias.ver',
}

/**
 * El permiso que exige una ruta: la de la entrada más específica que la contiene.
 * "/dashboard" solo cuenta si es la ruta exacta; si no, dejaría pasar todo el sitio.
 * Devuelve null si la ruta no está en el mapa.
 */
export function permisoDeRuta(path: string): string | null {
  let mejor: string | null = null
  let largo = -1
  for (const ruta of Object.keys(PERMISO_DE_RUTA)) {
    const coincide = path === ruta || (ruta !== '/dashboard' && path.startsWith(ruta + '/'))
    if (coincide && ruta.length > largo) { mejor = PERMISO_DE_RUTA[ruta]; largo = ruta.length }
  }
  return mejor
}
