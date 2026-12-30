'use client'

import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useSession, signOut } from 'next-auth/react'
import Link from 'next/link'
import {
  LayoutDashboard, Users, BookOpen, PenTool, Award,
  BarChart2, Settings, LogOut, KeyRound,
  ChevronLeft, ChevronRight, ChevronDown, Search, Menu, X,
  Layers, Briefcase,
  CalendarDays, GraduationCap, TrendingUp,
  Home, Activity, FileCheck2,
  HardHat, FileText, ArrowLeftRight, AlertTriangle, MessageSquare, Package,
  Bell, Shield, Leaf, LogIn, DoorOpen, UserX, MapPin, Wrench, Radar as RadarIcon, Table2,
  ClipboardCheck, HeartPulse, Eye
} from 'lucide-react'
import { CommandPalette } from '@/components/CommandPalette'
import { BarraInferior, type EnlaceTrabajador } from '@/components/nav/BarraInferior'
import { useTheme, THEMES, type ThemeId } from '@/components/ThemeProvider'
import { useRol } from '@/lib/usar-rol'
import { tienePermiso as tienePermisoDeRol, PERMISO_DE_RUTA, permisoDeRuta } from '@/lib/permisos'
import AvisoFirmaPendiente from '@/components/AvisoFirmaPendiente'

// All navigable hrefs — order matters: MORE SPECIFIC paths must come first so
// the most-specific match wins when finding the active nav item.
const ALL_NAV_HREFS = [
  '/dashboard/mis-acciones',
  '/dashboard/users/retirados',
  '/dashboard/users',
  '/dashboard/areas',
  '/dashboard/groups',
  '/dashboard/worker-profiles',
  '/dashboard/my-signature',
  '/dashboard/trainings',
  '/dashboard/plan',
  '/dashboard/profiles',
  '/dashboard/enrollments',
  '/dashboard/attendance-lists',
  '/dashboard/certificates',
  '/dashboard/control-operativo/porteria',
  '/dashboard/control-operativo/salida',
  '/dashboard/control-operativo',
  '/dashboard/reports',
  '/dashboard/notifications',
  '/dashboard/settings',
  '/dashboard/my-plan',
  '/dashboard/my-profile',
  '/dashboard/gestion-sst/participacion',
  // Más específica que la matriz: va primero para que gane al marcar el activo.
  '/dashboard/gestion-sst/matriz/fincas',
  '/dashboard/gestion-sst/matriz',
  '/dashboard/inspecciones',
  '/dashboard/emergencias/recursos',
  '/dashboard/emergencias/sitios',
  '/dashboard/gestion-sst/autoevaluacion',
  '/dashboard/gestion-sst/radar',
  '/dashboard/gestion-sst/reportal',
  '/dashboard/gestion-sst/documentos',
  '/dashboard/gestion-sst/contratistas',
  '/dashboard/tu-cuentas/peligros',
  '/dashboard/reportal/nuevo',
  '/dashboard/tu-cuentas',
  '/dashboard/reportal',
  '/dashboard/gestion-sst/salud',
  '/dashboard/mi-salud',
  '/dashboard/enfoque-seguro',
  '/dashboard/documentos-sst',
  '/dashboard/inicio',
  '/dashboard',
]


function findActiveHref(pathname: string): string | null {
  for (const href of ALL_NAV_HREFS) {
    if (href === '/dashboard') {
      if (pathname === href) return href
    } else if (pathname === href || pathname.startsWith(href + '/')) {
      return href
    }
  }
  return null
}

// ── Nav type definitions ──────────────────────────────────────────
type NavLeaf = {
  href: string
  icon: React.ElementType
  label: string
  disabled?: false
  superadminOnly?: boolean
  adminOnly?: boolean
} | {
  href: null
  icon: React.ElementType
  label: string
  disabled: true
}

type NavEntry =
  | { kind: 'link';    href: string; icon: React.ElementType; label: string }
  | { kind: 'section'; label: string; items: NavLeaf[] }
  | { kind: 'module';  id: string; icon: React.ElementType; label: string; items: NavLeaf[] }

// ── Admin navigation ──────────────────────────────────────────────
const ADMIN_NAV: NavEntry[] = [
  {
    kind: 'link',
    href: '/dashboard',
    icon: LayoutDashboard,
    label: 'Dashboard',
  },
  // La cartelera que ve el trabajador. El administrador entra a la misma
  // pantalla y la edita ahí mismo, así que no hay una ruta aparte en el menú.
  {
    kind: 'link',
    href: '/dashboard/inicio',
    icon: Home,
    label: 'Inicio',
  },
  {
    kind: 'module',
    id: 'personal',
    icon: Users,
    label: 'Personal',
    items: [
      { href: '/dashboard/users',           icon: Users,     label: 'Personas' },
      { href: '/dashboard/users/retirados', icon: UserX,     label: 'Retirados' },
      { href: '/dashboard/areas',           icon: Layers,    label: 'Áreas' },
      { href: '/dashboard/worker-profiles', icon: Activity,  label: 'Inf. Sociodemográfica' },
      { href: '/dashboard/my-signature',    icon: PenTool,   label: 'Mi Firma' },
    ],
  },
  {
    kind: 'module',
    id: 'sstudio',
    icon: Leaf,
    label: 'SSTudio',
    items: [
      { href: '/dashboard/trainings',        icon: BookOpen,      label: 'Biblioteca' },
      { href: '/dashboard/plan',             icon: CalendarDays,  label: 'Plan Anual' },
      { href: '/dashboard/profiles',         icon: GraduationCap, label: 'Perfiles de Formación' },
      { href: '/dashboard/enrollments',      icon: TrendingUp,    label: 'Trazabilidad' },
      { href: '/dashboard/attendance-lists', icon: FileCheck2,    label: 'Listas de Asistencia' },
      { href: '/dashboard/certificates',     icon: Award,         label: 'Certificados' },
    ],
  },
  {
    kind: 'module',
    id: 'gestion-sst',
    icon: Shield,
    label: 'Gestión SST',
    items: [
      { href: '/dashboard/gestion-sst/reportal',       icon: FileText,      label: 'RePortal' },
      // El seguimiento de lo que sale de los reportes y de la matriz de
      // mejoras. Es la pantalla donde se ve quién no ha hecho lo suyo, así
      // que la maneja el superadministrador antes de enseñarla.
      { href: '/dashboard/gestion-sst/documentos',    icon: BookOpen,      label: 'Documentos SST' },
      // Calificación de los 60 criterios de la Resolución 0312, con su plan de acción
      // y su historial. Sale para quien tenga el permiso de autoevaluación.
      { href: '/dashboard/gestion-sst/autoevaluacion', icon: ClipboardCheck, label: 'Autoevaluación SG-SST' },
      { href: '/dashboard/gestion-sst/radar',         icon: RadarIcon,     label: 'Radar', superadminOnly: true },
      // La matriz de mejoras, con los mismos campos del Excel: es de donde se
      // alimenta el Radar.
      { href: '/dashboard/gestion-sst/matriz',        icon: Table2,        label: 'Matriz de Mejoras', superadminOnly: true },
      // Las fincas entre las que se escoge la zona de cada registro.
      { href: '/dashboard/gestion-sst/matriz/fincas', icon: MapPin,        label: 'Fincas', superadminOnly: true },
      // Una sola entrada: dentro vive la identificación de peligros y los
      // módulos que arme la empresa, igual que los ve el trabajador.
      { href: '/dashboard/gestion-sst/tu-cuentas',    icon: MessageSquare, label: 'Tú Cuentas' },
      // Entregas cubre lo que iba a ser «EPP»: la bebida hidratante, el
      // respirador, la dotación. Es la misma forma, y quien entrega define
      // qué entrega.
      { href: '/dashboard/gestion-sst/entregas',      icon: HardHat,       label: 'Entregas' },
      // Exámenes médicos y recomendaciones de salud ocupacional. Son datos de salud:
      // el superadministrador los concede a mano y no vienen con el rol de administrador.
      { href: '/dashboard/gestion-sst/salud', icon: HeartPulse, label: 'Exámenes médicos', superadminOnly: true },
      // Los cuatro comités en un solo módulo: comparten el formato de acta
      // AVC-FR46, así que no tiene sentido una pantalla para cada uno.
      { href: '/dashboard/comites',                   icon: Users,         label: 'Comités' },
      { href: null, icon: Layers,        label: 'Documentos',     disabled: true },
      { href: null, icon: MessageSquare, label: 'Comunicaciones', disabled: true },
    ],
  },
  {
    // Emergencias es el dueño del inventario de recursos: el extintor, la
    // camilla y el botiquín se registran aquí una sola vez y las
    // inspecciones los consumen. Registrarlos en los dos módulos es
    // garantizar que un día el inventario diga 40 y las inspecciones 39.
    kind: 'module',
    id: 'emergencias',
    icon: AlertTriangle,
    label: 'Emergencias',
    items: [
      { href: '/dashboard/emergencias/recursos', icon: Package, label: 'Recursos', superadminOnly: true },
      // El nivel intermedio: la finca dice en qué predio, el sitio dice en
      // qué lugar del predio. Un extintor no vive «en la finca».
      { href: '/dashboard/emergencias/sitios',   icon: MapPin,  label: 'Sitios',   superadminOnly: true },
    ],
  },
  {
    // Inspecciones es su propio módulo, no una parte de Emergencias. Se
    // apoya en el inventario de allá —el extintor es a la vez recurso de
    // emergencia y elemento inspeccionado—, pero inspecciona de todo:
    // locativas, herramienta, vehículos, orden y aseo. Colgarlo de
    // Emergencias lo dejaba pareciendo un apéndice de los extintores.
    kind: 'module',
    id: 'inspecciones',
    icon: ClipboardCheck,
    label: 'Inspecciones',
    items: [
      { href: '/dashboard/inspecciones', icon: ClipboardCheck, label: 'Inspecciones', superadminOnly: true },
      // El requisito 4.2.2 de los estándares: la observación del trabajador en campo.
      { href: '/dashboard/observacion-comportamiento', icon: Eye, label: 'Observación de comportamiento', superadminOnly: true },
    ],
  },
  {
    kind: 'module',
    id: 'control-operativo',
    icon: ArrowLeftRight,
    label: 'Control Operativo',
    items: [
      { href: '/dashboard/control-operativo',           icon: ArrowLeftRight, label: 'Registro de Ingresos' },
      { href: '/dashboard/control-operativo/porteria', icon: LogIn,          label: 'Portería' },
      { href: '/dashboard/control-operativo/salida',   icon: DoorOpen,       label: 'Registro de Salida' },
    ],
  },
  {
    kind: 'section',
    label: 'REPORTES',
    items: [
      { href: '/dashboard/reports', icon: BarChart2, label: 'Reportes' },
    ],
  },
  {
    kind: 'section',
    label: 'SISTEMA',
    items: [
      { href: '/dashboard/settings', icon: Settings, label: 'Configuración' },
    ],
  },
]

// ── Portero navigation ────────────────────────────────────────────
const PORTERO_NAV = [
  { href: '/dashboard/control-operativo/porteria', icon: MapPin,   label: 'Portería' },
  { href: '/dashboard/control-operativo',          icon: LogIn,    label: 'Registro de Ingresos' },
  { href: '/dashboard/control-operativo/salida',   icon: DoorOpen, label: 'Registro de Salidas' },
]

// ── Consulta navigation ───────────────────────────────────────────
// Cuenta de solo lectura. Ve el movimiento de todas las porterías sin tener
// ninguna asignada, y no entra a las pantallas donde se registra o se configura.
// Talento humano: el personal y los exámenes médicos, que son lo que le toca.
const TALENTO_NAV = [
  { href: '/dashboard/users',             icon: Users,          label: 'Personal' },
  { href: '/dashboard/gestion-sst/salud', icon: HeartPulse,     label: 'Exámenes médicos' },
]

const CONSULTA_NAV = [
  { href: '/dashboard/control-operativo', icon: ArrowLeftRight, label: 'Movimientos' },
  { href: '/dashboard/users',             icon: Users,          label: 'Personas' },
  { href: '/dashboard/worker-profiles',   icon: Activity,       label: 'Inf. Sociodemográfica' },
  { href: '/dashboard/reports',           icon: BarChart2,      label: 'Reportes' },
]

// ── Worker navigation ─────────────────────────────────────────────
// Cuatro módulos y nada más. La firma vive dentro de Mi Perfil y los
// certificados dentro de SSTudio, así que ya no necesitan botón propio.
const WORKER_NAV = [
  { href: '/dashboard/inicio',     icon: Home,           label: 'Inicio' },
  { href: '/dashboard/my-profile', icon: Briefcase,      label: 'Mi Perfil' },
  { href: '/dashboard/my-plan',    icon: GraduationCap,  label: 'SSTudio' },
  { href: '/dashboard/tu-cuentas', icon: MessageSquare,  label: 'Tú Cuentas' },
  { href: '/dashboard/reportal',   icon: FileText,       label: 'RePortal' },
  { href: '/dashboard/documentos-sst', icon: BookOpen, label: 'Documentos SST' },
  // Lo que le entregaron. Sin esto la trazabilidad era a medias: quedaba
  // dicho que se entregó, pero no que él lo recibió.
  { href: '/dashboard/mis-entregas', icon: HardHat,      label: 'Mis Entregas' },
  // Lo que el médico le recomendó y sus citas. Lo firma aquí mismo.
  { href: '/dashboard/mi-salud', icon: HeartPulse, label: 'Mi Salud' },
  // Su observación de comportamiento: qué hizo bien y qué debe mejorar.
  { href: '/dashboard/enfoque-seguro', icon: Eye, label: 'Enfoque seguro' },
]

// Hrefs per module — used to auto-expand on load
const MODULE_HREFS: Record<string, string[]> = {
  'personal': [
    '/dashboard/users', '/dashboard/users/retirados', '/dashboard/areas', '/dashboard/groups', '/dashboard/worker-profiles', '/dashboard/my-signature',
  ],
  'sstudio': [
    '/dashboard/trainings', '/dashboard/plan', '/dashboard/profiles',
    '/dashboard/enrollments', '/dashboard/attendance-lists', '/dashboard/certificates',
  ],
  'gestion-sst': ['/dashboard/gestion-sst'],
  'control-operativo': [
    '/dashboard/control-operativo',
    '/dashboard/control-operativo/porteria',
    '/dashboard/control-operativo/salida',
  ],
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { data: session, status } = useSession()
  // Mientras no se sepa el rol no se pinta ningún menú. Antes se caía en
  // 'worker' por omisión y al administrador le desaparecían las opciones sin
  // haberse salido.
  const { rol: userRole, cargando: sessionLoading, esAdmin: isAdmin,
    esSuperAdmin: isSuperAdmin, esPortero: isPortero, esConsulta: isConsulta } = useRol()

  // El almacenista reparte EPP sin ser administrador de nada más: lo que le
  // abre la consola de entregas es el permiso, no el rol.
  const permisosDelUsuario = ((session?.user as any)?.permissions ?? []) as string[]
  const esCuentaDeOficio = userRole === 'almacen' || userRole === 'analista_sst'
  // Mantenimiento, el jefe de campo, gerencia: entran a ejecutar lo que se les
  // asignó de un reporte, y a nada más.
  const esResponsable = userRole === 'responsable'
  /*
   * La cuenta del comité es de oficio, como la del almacén: pertenece al
   * puesto, no a una persona. El trabajador que además es presidente del
   * COPASST tiene su propia cuenta para su perfil y sus capacitaciones; esta
   * sirve para levantar las actas y nada más.
   */
  const esComite = userRole === 'comite'
  const esTalento = userRole === 'talento_humano'
  const puedeRepartir = permisosDelUsuario.includes('sst.entregas.registrar')
    || permisosDelUsuario.includes('sst.entregas.ver')

  // Lo que se ve en el menú sale de los permisos de la cuenta, no del rol:
  // lo que el superadministrador marca es lo que aparece.
  const puede = (permiso: string) => isSuperAdmin || tienePermisoDeRol(userRole ?? '', permisosDelUsuario, permiso)
  const navVisible = (href: string, superadminOnly?: boolean) => {
    const permiso = PERMISO_DE_RUTA[href]
    // Una entrada sin permiso asignado no se le muestra a nadie que no sea el
    // superadministrador: antes aparecían "Tú Cuentas", "Documentos" y "Comunicaciones".
    if (permiso) return puede(permiso)
    return isSuperAdmin
  }
  const soloVisibles = <T extends { href: string }>(lista: T[]) => lista.filter(x => navVisible(x.href, false))
  // Los módulos de administración salen para el superadministrador y para las cuentas de
  // gestión, según lo que cada una tenga. Lo que no tenga, no aparece; los módulos vacíos tampoco.
  const menuPorPermisos = isSuperAdmin || ['portero', 'consulta', 'talento_humano', 'analista_sst'].includes(userRole ?? '')
  const conTablero = !isSuperAdmin && puede('tablero.ver')
  const esInicio = (e: NavEntry) => e.kind === 'link' && e.href === '/dashboard/inicio'
  const visiblesAdmin = ADMIN_NAV.filter(entry => entry.kind === 'link'
    ? navVisible(entry.href) && !(conTablero && entry.href === '/dashboard')
    : entry.items.some(item => navVisible((item as any).href ?? '', 'superadminOnly' in item && !!item.superadminOnly)))
  const navAdminVisible = conTablero
    ? [...visiblesAdmin.filter(esInicio), ...visiblesAdmin.filter(e => !esInicio(e))]
    : visiblesAdmin

  const [activeCompany, setActiveCompany] = useState<{ name: string; logo_url?: string } | null>(null)
  const [workerDisplayName, setWorkerDisplayName] = useState<string | null>(null)
  // Pre-registros esperando validación: se avisa en el menú para que no haya
  // que entrar a Personas a descubrirlos.
  const [pendientes, setPendientes] = useState(0)
  /*
   * ¿Esta persona integra algún comité?
   *
   * El botón no sale por rol sino por pertenencia: quien está en el grupo del
   * COPASST lo ve, sea operario o jefe de área. Y el número es lo que espera
   * su firma, para que no haya que entrar a descubrirlo.
   */
  const [miComite, setMiComite] = useState<{ hay: boolean; porFirmar: number }>({ hay: false, porFirmar: 0 })
  /*
   * Lo que le falta por hacer, para el número del menú.
   *
   * Se pide una sola vez y de corrido: son los tres módulos del trabajador y
   * pedirlos por separado sería tres llamadas en cada carga de pantalla.
   */
  const [pendientesMios, setPendientesMios] = useState(
    { sstudio: 0, tu_cuentas: 0, entregas: 0, salud: 0 })
  useEffect(() => {
    if (sessionLoading || menuPorPermisos || esComite || esCuentaDeOficio || isPortero || isConsulta) return
    fetch('/api/mis-pendientes')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) setPendientesMios({
        sstudio: d.sstudio ?? 0, tu_cuentas: d.tu_cuentas ?? 0, entregas: d.entregas ?? 0, salud: d.salud ?? 0,
      }) })
      .catch(() => {})
    // Se vuelve a contar al cambiar de pantalla: si acaba de confirmar una
    // entrega, el número tiene que bajar sin recargar la página.
  }, [pathname, sessionLoading, menuPorPermisos, esComite, esCuentaDeOficio, isPortero, isConsulta])
  useEffect(() => {
    if (sessionLoading || menuPorPermisos || esComite || esCuentaDeOficio || isPortero || isConsulta) return
    fetch('/api/mi-comite')
      .then(r => (r.ok ? r.json() : null))
      // También a quien solo fue invitado a una reunión: tiene que poder
      // entrar a confirmar su asistencia, aunque no integre el comité.
      .then(d => setMiComite({
        hay: !!(d?.comites ?? []).length || !!(d?.actas ?? []).length,
        porFirmar: (d?.porFirmar ?? []).length,
      }))
      .catch(() => {})
  }, [sessionLoading, menuPorPermisos, esComite, esCuentaDeOficio, isPortero, isConsulta])
  // El contador de registros pendientes lo ve quien puede ver personal.
  const puedePersonal = puede('personal.ver')
  useEffect(() => {
    if (!puedePersonal) return
    let vivo = true
    const contar = () => fetch('/api/users?pendientes=1')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (vivo && typeof d?.pendientes === 'number') setPendientes(d.pendientes) })
      .catch(() => {})
    contar()
    // Se refresca cada pocos minutos: un registro nuevo no tiene por qué
    // esperar a que el administrador recargue la página.
    const reloj = setInterval(contar, 3 * 60 * 1000)
    return () => { vivo = false; clearInterval(reloj) }
  }, [puedePersonal])

  // AgroVenture ya viene dentro del bloque de marca; otra empresa sí lleva el suyo.
  const otraEmpresa = !!activeCompany?.logo_url && !/agroventure/i.test(activeCompany.name)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const { theme, setTheme } = useTheme()

  // Which modules are expanded — auto-open whichever contains the current route
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    for (const [id, hrefs] of Object.entries(MODULE_HREFS)) {
      init[id] = hrefs.some(h => pathname.startsWith(h))
    }
    return init
  })

  const toggleModule = (id: string) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }))

  // Ctrl+K / Cmd+K
  //
  // Estando en la Biblioteca, el atajo lleva el cursor a la barra de esa
  // pantalla en vez de abrir la ventana: ahí lo que se quiere es filtrar las
  // tarjetas que ya se están viendo, no saltar a otro sitio. La pantalla
  // marca su barra con data-buscador-pagina.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        const dePagina = document.querySelector<HTMLInputElement>('[data-buscador-pagina]')
        if (dePagina) { dePagina.focus(); dePagina.select(); return }
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    const match = document.cookie.match(/x-active-company=([^;]+)/)
    if (!match) return
    fetch('/api/companies')
      .then(r => r.json())
      .then(data => {
        if (!Array.isArray(data)) return
        const active = data.find((c: any) => c.id === match[1])
        if (!active) return
        setActiveCompany({ name: active.name, logo_url: active.logo_url })
        const stored = localStorage.getItem('sst-theme')
        const validThemes: ThemeId[] = ['light', 'verde']
        if (active.color && validThemes.includes(active.color as ThemeId) && !stored) {
          setTheme(active.color as ThemeId, false)
        }
      })
  }, [])

  useEffect(() => {
    // El saludo usa el nombre de pila del trabajador. Las cuentas de oficio no
    // son personas: partirle el nombre a «COMITÉ PARITARIO DE SEGURIDAD Y
    // SALUD EN EL TRABAJO» daba «Bienvenido, DE SEGURIDAD Y SALUD EN EL
    // TRABAJO». Esas se saludan con su nombre completo.
    // Hasta no saber el rol no se pide nada: si no, el primer render dispara
    // la consulta y la cuenta de oficio termina saludada como persona.
    if (sessionLoading || menuPorPermisos || esComite || esCuentaDeOficio) return
    fetch('/api/profile')
      .then(r => r.ok ? r.json() : {})
      .then((d: any) => { const f = d?.nombres?.trim(); if (f) setWorkerDisplayName(f) })
      .catch(() => {})
  }, [sessionLoading, menuPorPermisos, esComite, esCuentaDeOficio])

  useEffect(() => { setMobileOpen(false) }, [pathname])

  // Auto-expand module when navigating into one of its routes
  useEffect(() => {
    for (const [id, hrefs] of Object.entries(MODULE_HREFS)) {
      if (hrefs.some(h => pathname.startsWith(h))) {
        setExpanded(prev => prev[id] ? prev : { ...prev, [id]: true })
      }
    }
  }, [pathname])

  const activeHref = findActiveHref(pathname)
  const isActive = (href: string) => activeHref === href
  const moduleHasActive = (id: string) => MODULE_HREFS[id]?.some(h => pathname === h || pathname.startsWith(h + '/')) ?? false

  const nombreMostrado = workerDisplayName ?? session?.user?.name ?? ''
  const userInitials = nombreMostrado.split(' ').map(w => w[0]).join('').slice(0, 2) || 'AS'
  const otherTheme = theme === 'light' ? 'verde' : 'light'
  const otherThemeMeta = THEMES.find(t => t.id === otherTheme)!

  /*
   * Lo que ve el trabajador, en orden, con su número de pendientes.
   *
   * Una sola lista para el menú lateral del computador y para la barra de
   * abajo del celular: si se agrega un módulo nuevo, aparece en los dos sin
   * tocar nada más, y no pueden decir cosas distintas.
   */
  const enlacesTrabajador: EnlaceTrabajador[] = [
    // Inicio va primero para quien tenga el tablero (todo trabajador lo tiene).
    ...(userRole === 'worker' || puede('tablero.ver') ? [{ href: '/dashboard/inicio', icon: Home, label: 'Inicio' }] : []),
    ...(esComite ? [{ href: '/dashboard/comites', icon: Users, label: 'Comités' }] : []),
    // Mis acciones aparece a quien tenga el permiso de responder acciones, sea cual sea su rol.
    ...(esResponsable || puede('sst.reportes.responder') ? [{ href: '/dashboard/mis-acciones', icon: Wrench, label: 'Mis acciones' }] : []),
    // El trabajador que además reparte —el almacenista— ve la consola de
    // entregas aunque su rol sea trabajador: lo que manda es el permiso.
    ...(puedeRepartir ? [{ href: '/dashboard/gestion-sst/entregas', icon: Package, label: 'Entregas' }] : []),
    // La firma de la cuenta: el almacén y el responsable la registran para usarla en lo que firman.
    ...(['almacen', 'responsable'].includes(userRole ?? '') && puede('firma.propia') ? [{ href: '/dashboard/my-signature', icon: PenTool, label: 'Mi Firma' }] : []),
    /* El almacén solo entrega: su cuenta es de un puesto y no de una persona,
       así que no tiene perfil que llenar ni capacitaciones que hacer. El
       analista de SST sí consulta algunas cosas más. */
    ...WORKER_NAV.filter(x => {
      if (x.href === '/dashboard/inicio') return false // ya va arriba, primero
      // El tablero depende del permiso tablero.ver en los roles de oficio. Antes
      // estos roles lo perdían por el rol, aunque la cuenta lo tuviera concedido.
      if (x.href === '/dashboard/inicio' && (userRole === 'almacen' || esResponsable || esComite)) return puede('tablero.ver')
      if (userRole === 'almacen' || esResponsable || esComite) return false
      if (userRole === 'analista_sst') {
        return x.href === '/dashboard/inicio' ? puede('tablero.ver') : ['/dashboard/my-profile', '/dashboard/my-plan'].includes(x.href)
      }
      return true
    }).map(x => ({
      ...x,
      /*
       * El número de lo que le falta.
       *
       * Solo se cuenta lo que puede atender hoy: una ronda cerrada o un
       * periodo de participación vencido no son pendientes suyos, y mandarlo
       * allá con un número encima es mandarlo a nada.
       */
      falta: x.href === '/dashboard/my-plan' ? pendientesMios.sstudio
        : x.href === '/dashboard/tu-cuentas' ? pendientesMios.tu_cuentas
          : x.href === '/dashboard/mis-entregas' ? pendientesMios.entregas
            : x.href === '/dashboard/mi-salud' ? pendientesMios.salud
            : 0,
    })),
    // Mi comité va al final, debajo de Mis Entregas.
    ...(miComite.hay
      ? [{ href: '/dashboard/mi-comite', icon: Users, label: 'Mi comité', falta: miComite.porFirmar }]
      : []),
  ]
  /*
   * Quién lleva barra de abajo, y con qué.
   *
   * El problema no es del trabajador: es de quien usa la plataforma en un
   * celular. El portero también trabaja de pie, con el teléfono en la mano y
   * la talanquera al lado, así que lleva la misma barra con sus tres
   * pantallas. Consulta igual.
   *
   * La administración se queda con su menú lateral: son muchos módulos
   * anidados, se maneja sentado y en pantalla grande, y meterlos en cinco
   * pestañas sería peor de lo que hay.
   */
  const enlacesDeLaBarra: EnlaceTrabajador[] =
    isPortero ? soloVisibles(PORTERO_NAV)
      : isConsulta ? soloVisibles(CONSULTA_NAV)
        : esTalento ? soloVisibles(TALENTO_NAV)
          : enlacesTrabajador
  const conBarraInferior = !sessionLoading && !isSuperAdmin && enlacesDeLaBarra.length > 0

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg)' }}
      data-barra-inferior={conBarraInferior ? 'si' : 'no'}>
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

      {mobileOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)} />
      )}

      {/* ── SIDEBAR ─────────────────────────────────────────────── */}
      <aside className={`
        sidebar-shell flex flex-col z-50 flex-shrink-0
        transition-all duration-300 ease-in-out
        fixed inset-y-0 left-0 lg:relative lg:translate-x-0
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        ${collapsed ? 'lg:w-16' : 'w-64'}
      `} style={{ background: 'var(--sidebar-bg)', borderRight: '1px solid var(--sidebar-border)' }}>

        {/* ── Logo ─────────────────────────────────────────────── */}
        <div className="relative flex-shrink-0 flex items-center justify-center"
          style={{
            borderBottom: '1px solid var(--sidebar-border)',
            padding: collapsed ? '10px 8px' : '14px 16px',
            minHeight: collapsed ? 56 : 104,
          }}>

          {collapsed ? (
            /* Plegada solo cabe el símbolo; el nombre volvería un borrón. */
            <img src="/images/agrosafe-icono.png" alt="AgroSafe"
              style={{ height: 34, width: 'auto', objectFit: 'contain' }} />
          ) : (
            <div className="w-full flex flex-col items-center gap-2">
              {otraEmpresa ? (
                /* Empresas distintas de AgroVenture conservan su propio logo al lado. */
                <div className="w-full flex items-center justify-center gap-3">
                  <img src="/images/agrosafe-marca.png" alt="AgroSafe"
                    style={{ width: 118, height: 'auto', maxWidth: '58%', objectFit: 'contain' }} />
                  <div className="self-stretch w-px" style={{ margin: '4px 0', background: 'var(--sidebar-border)' }} />
                  <img src={activeCompany!.logo_url} alt={activeCompany!.name}
                    style={{ height: 34, width: 'auto', maxWidth: '32%', objectFit: 'contain' }} />
                </div>
              ) : (
                <img src="/images/agrosafe-completo.png" alt="AgroSafe by AgroVenture Capital"
                  style={{ width: 182, maxWidth: '92%', height: 'auto', objectFit: 'contain' }} />
              )}
              <div className="text-[8px] font-bold uppercase tracking-[0.16em]"
                style={{ color: 'var(--sidebar-faint)' }}>
                {sessionLoading ? ' ' : menuPorPermisos ? 'Gestión del Personal'
                  : isPortero ? 'Control de Acceso'
                  : isConsulta ? 'Consulta'
                  : esComite ? 'Comités'
                  : 'Portal Trabajador'}
              </div>
            </div>
          )}

          {/* Mobile close */}
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden absolute right-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--sidebar-dim)' }}>
            <X size={18} />
          </button>
        </div>

        {/* ── Navigation ───────────────────────────────────────── */}
        <nav className="flex-1 overflow-y-auto py-2 px-2">
          {sessionLoading ? (
            <div className="pt-1 space-y-1.5 px-2" aria-hidden>
              {[0,1,2,3,4].map(i => (
                <div key={i} className="h-8 rounded-lg animate-pulse" style={{ background: 'var(--sidebar-skeleton, rgba(255,255,255,0.06))' }} />
              ))}
            </div>
          ) : menuPorPermisos ? (
            <div className="space-y-0.5">
              {navAdminVisible.map((entry, ei) => {

                /* ── Standalone link ── */
                if (entry.kind === 'link') {
                  const active = isActive(entry.href)
                  const Icon = entry.icon
                  return (
                    <Link key={entry.href} href={entry.href}
                      className={`nav-item ${active ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`}
                      title={collapsed ? entry.label : undefined}>
                      <Icon size={16} strokeWidth={2} className="flex-shrink-0" />
                      {!collapsed && <span className="truncate">{entry.label}</span>}
                      {active && !collapsed && (
                        <div className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0"
                          style={{ background: 'var(--sidebar-active-text)' }} />
                      )}
                    </Link>
                  )
                }

                /* ── Section header + flat items ── */
                if (entry.kind === 'section') {
                  return (
                    <div key={entry.label} className="mt-3">
                      {!collapsed && (
                        <div className="px-2 pt-1 pb-1">
                          <span className="text-[9px] font-bold tracking-[0.14em] uppercase"
                            style={{ color: 'var(--sidebar-faint)' }}>
                            {entry.label}
                          </span>
                        </div>
                      )}
                      {entry.items.map((item) => {
                        if (!navVisible((item as any).href ?? '', 'superadminOnly' in item && !!item.superadminOnly)) return null
                        if ('adminOnly' in item && (item as any).adminOnly && !isAdmin) return null
                        const Icon = item.icon
                        if (item.disabled) {
                          return (
                            <div key={item.label}
                              className={`nav-item opacity-35 cursor-not-allowed ${collapsed ? 'justify-center' : ''}`}
                              title={collapsed ? item.label : undefined}>
                              <Icon size={16} strokeWidth={2} className="flex-shrink-0" />
                              {!collapsed && (
                                <>
                                  <span className="truncate">{item.label}</span>
                                  <span className="ml-auto text-[8px] font-bold uppercase tracking-wide flex-shrink-0"
                                    style={{ color: 'var(--sidebar-faint)' }}>Próx.</span>
                                </>
                              )}
                            </div>
                          )
                        }
                        const active = isActive(item.href)
                        return (
                          <Link key={item.href} href={item.href}
                            className={`nav-item ${active ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`}
                            title={collapsed ? item.label : undefined}>
                            <Icon size={16} strokeWidth={2} className="flex-shrink-0" />
                            {!collapsed && <span className="truncate">{item.label}</span>}
                            {active && !collapsed && (
                              <div className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0"
                                style={{ background: 'var(--sidebar-active-text)' }} />
                            )}
                          </Link>
                        )
                      })}
                    </div>
                  )
                }

                /* ── Expandable module ── */
                if (entry.kind === 'module') {
                  const Icon = entry.icon
                  const isOpen = expanded[entry.id] ?? false
                  const hasActive = moduleHasActive(entry.id)
                  const allDisabled = entry.items.every(i => i.disabled)

                  return (
                    <div key={entry.id} className="mt-1">
                      {/* Module trigger */}
                      <button
                        onClick={() => !collapsed && toggleModule(entry.id)}
                        className={`nav-item w-full ${hasActive && collapsed ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`}
                        title={collapsed ? entry.label : undefined}>
                        <Icon size={16} strokeWidth={2} className="flex-shrink-0" />
                        {!collapsed && (
                          <>
                            <span className="truncate font-semibold text-[13px]">{entry.label}</span>
                            {allDisabled && (
                              <span className="ml-1 text-[8px] font-bold uppercase tracking-wide flex-shrink-0"
                                style={{ color: 'var(--sidebar-faint)' }}>Próx.</span>
                            )}
                            <ChevronDown size={12} strokeWidth={2.5}
                              className="ml-auto flex-shrink-0 transition-transform duration-200"
                              style={{
                                transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                                color: 'var(--sidebar-dim)',
                              }} />
                          </>
                        )}
                      </button>

                      {/* Sub-items */}
                      {isOpen && !collapsed && (
                        <div className="mt-0.5 mb-1 space-y-0.5"
                          style={{
                            marginLeft: 12,
                            paddingLeft: 10,
                            borderLeft: '1px solid var(--sidebar-border)',
                          }}>
                          {entry.items.map((item) => {
                            if (!navVisible((item as any).href ?? '', 'superadminOnly' in item && !!item.superadminOnly)) return null
                            if ('adminOnly' in item && (item as any).adminOnly && !isAdmin) return null
                            const ChildIcon = item.icon
                            if (item.disabled) {
                              return (
                                <div key={item.label}
                                  className="nav-item opacity-35 cursor-not-allowed"
                                  style={{ fontSize: 12, paddingTop: 6, paddingBottom: 6 }}>
                                  <ChildIcon size={13} strokeWidth={2} className="flex-shrink-0" />
                                  <span className="truncate">{item.label}</span>
                                  <span className="ml-auto text-[8px] font-bold uppercase tracking-wide flex-shrink-0"
                                    style={{ color: 'var(--sidebar-faint)' }}>Próx.</span>
                                </div>
                              )
                            }
                            const active = isActive(item.href)
                            return (
                              <Link key={item.href} href={item.href}
                                className={`nav-item ${active ? 'active' : ''}`}
                                style={{ fontSize: 12, paddingTop: 6, paddingBottom: 6 }}>
                                <ChildIcon size={13} strokeWidth={2} className="flex-shrink-0" />
                                <span className="truncate">{item.label}</span>
                                {/* Los pre-registros esperando validación se ven desde el menú. */}
                                {item.href === '/dashboard/users' && pendientes > 0 && (
                                  <span className="ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-md flex-shrink-0"
                                    style={{ background: '#F59E0B', color: '#0B1829' }}
                                    title={`${pendientes} registro(s) esperando validación`}>
                                    {pendientes}
                                  </span>
                                )}
                                {active && !(item.href === '/dashboard/users' && pendientes > 0) && (
                                  <div className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0"
                                    style={{ background: 'var(--sidebar-active-text)' }} />
                                )}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                }

                return null
              })}
            </div>
          ) : (
            /* ── Worker nav ── */
            /* La lista es la misma que pinta la barra de abajo en el celular. */
            <div className="pt-1 space-y-0.5">
              {enlacesTrabajador.map(({ href, icon: Icon, label, falta }) => {
                const active = isActive(href)
                return (
                  <Link key={href} href={href}
                    className={`nav-item ${active ? 'active' : ''}`}>
                    <Icon size={16} strokeWidth={2} className="flex-shrink-0" />
                    <span className="truncate">{label}</span>
                    {(falta ?? 0) > 0 ? (
                      <span className="ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-full flex-shrink-0"
                        style={{ background: '#F59E0B', color: '#111827' }}
                        title={href === '/dashboard/my-plan'
                          ? `${falta} formación(es) por hacer`
                          : href === '/dashboard/mis-entregas'
                            ? `${falta} entrega(s) por confirmar`
                            : href === '/dashboard/mi-salud'
                              ? `${falta} recomendación(es) médica(s) por firmar`
                            : `${falta} cosa(s) por responder`}>
                        {falta}
                      </span>
                    ) : active && (
                      <div className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ background: 'var(--sidebar-active-text)' }} />
                    )}
                  </Link>
                )
              })}
            </div>
          )}
        </nav>

        {/* ── Theme toggle (Navy ↔ Green) ───────────────────────── */}
        {!collapsed && (
          <div className="px-3 pb-2">
            <button
              onClick={() => setTheme(otherTheme)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-all"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--sidebar-border)',
                color: 'var(--sidebar-dim)',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.09)' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.05)' }}
              title={`Cambiar a ${otherThemeMeta.name}`}>
              <div className="flex items-center gap-1 flex-shrink-0">
                <div className="w-2 h-5 rounded-sm" style={{ background: otherThemeMeta.preview.sidebar }} />
                <div className="w-2 h-5 rounded-sm" style={{ background: otherThemeMeta.preview.bg }} />
              </div>
              <span className="flex-1 text-left font-medium truncate">{otherThemeMeta.name}</span>
              <span className="text-[9px] uppercase tracking-wider flex-shrink-0"
                style={{ color: 'var(--sidebar-faint)' }}>Cambiar</span>
            </button>
          </div>
        )}

        {/* ── User + sign-out ───────────────────────────────────── */}
        <div className="p-3" style={{ borderTop: '1px solid var(--sidebar-border)' }}>
          {!collapsed && (
            <div className="flex items-center gap-2.5 px-2 py-2 mb-2 rounded-lg"
              style={{ background: 'rgba(255,255,255,0.05)' }}>
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                style={{ background: 'var(--primary)' }}>
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate" style={{ color: 'var(--sidebar-text)' }}>
                  {/* Los trabajadores se guardan como APELLIDOS NOMBRES; se saluda por el nombre. */}
                  {workerDisplayName ?? session?.user?.name ?? 'Usuario'}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--sidebar-dim)' }}>
                  {session?.user?.email ?? ''}
                </div>
              </div>
            </div>
          )}
          {/* Cambiar la contraseña: la pantalla existía pero no tenía por dónde
              llegar, así que el trabajador quedaba con la clave que le pusieron. */}
          <Link href="/dashboard/configuracion"
            className={`flex items-center gap-2 px-2.5 py-2 mb-1 rounded-lg text-xs transition-all ${collapsed ? 'justify-center' : ''}`}
            style={{ color: 'var(--sidebar-dim)' }}
            title="Cambiar contraseña"
            onMouseEnter={e => { e.currentTarget.style.color = 'var(--sidebar-text)'; e.currentTarget.style.background = 'rgba(255,255,255,0.08)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'var(--sidebar-dim)'; e.currentTarget.style.background = 'transparent' }}>
            <KeyRound size={14} strokeWidth={2} />
            {!collapsed && 'Cambiar contraseña'}
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => signOut({ callbackUrl: '/login' })}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs transition-all ${collapsed ? 'w-full justify-center' : 'flex-1'}`}
              style={{ color: 'var(--sidebar-dim)' }}
              onMouseEnter={e => { e.currentTarget.style.color = '#FCA5A5'; e.currentTarget.style.background = 'rgba(239,68,68,0.10)' }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--sidebar-dim)'; e.currentTarget.style.background = 'transparent' }}>
              <LogOut size={14} strokeWidth={2} />
              {!collapsed && 'Cerrar sesión'}
            </button>
            {menuPorPermisos && (
              <button
                onClick={() => setCollapsed(!collapsed)}
                className="hidden lg:flex w-8 h-8 rounded-lg items-center justify-center transition-all flex-shrink-0"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--sidebar-border)', color: 'var(--sidebar-dim)' }}>
                {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Header */}
        <header className="h-16 flex items-center justify-between px-5 flex-shrink-0"
          style={{ background: 'var(--header-bg)', borderBottom: '1px solid var(--border)' }}>

          <div className="flex items-center gap-3">
            {/* Quien ya tiene la barra de abajo no necesita este botón: abría
                un menú lateral que decía exactamente lo mismo que la barra, y
                era el clic que muchos no daban. Lo de la cuenta —tema,
                contraseña, salir— se movió al nombre, aquí al lado. */}
            <button onClick={() => setMobileOpen(true)}
              className={`${conBarraInferior ? 'hidden' : 'lg:hidden'} w-9 h-9 rounded-lg flex items-center justify-center`}
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <Menu size={18} />
            </button>

            {menuPorPermisos ? (
              <>
              {/* En el celular el portero no tenía dónde cerrar sesión: el menú
                  lateral está oculto y la búsqueda también. Aquí sale la cuenta. */}
              {conBarraInferior && (
                <div className="sm:hidden">
                  <MenuDeCuenta
                    nombre={workerDisplayName ?? session?.user?.name ?? session?.user?.email?.split('@')[0] ?? 'trabajador'}
                    correo={session?.user?.email ?? ''}
                    iniciales={userInitials}
                    otroTema={otherThemeMeta.name} onTema={() => setTheme(otherTheme)} />
                </div>
              )}
              <button
                onClick={() => setSearchOpen(true)}
                className="relative hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg transition-all w-64"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-faint)' }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-strong)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)' }}>
                <Search size={14} />
                <span className="text-sm flex-1 text-left">Buscar...</span>
                <kbd className="text-[10px] px-1.5 py-0.5 rounded font-mono"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  ⌘K
                </kbd>
              </button>
              </>
            ) : (
              /* El nombre deja de ser un rótulo y pasa a ser el acceso a la
                 cuenta: es donde la gente ya busca «salir». Solo en el
                 celular; en el computador el menú lateral sigue teniendo todo
                 y tocarlo sería cambiarle la plataforma a quien no lo pidió. */
              conBarraInferior ? (
                <MenuDeCuenta
                  nombre={workerDisplayName ?? session?.user?.name ?? session?.user?.email?.split('@')[0] ?? 'trabajador'}
                  correo={session?.user?.email ?? ''}
                  iniciales={userInitials}
                  otroTema={otherThemeMeta.name} onTema={() => setTheme(otherTheme)} />
              ) : (
              <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                Bienvenido, {workerDisplayName ?? session?.user?.name ?? session?.user?.email?.split('@')[0] ?? 'trabajador'}
              </div>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            {menuPorPermisos && (
              <Link href="/dashboard/notifications"
                className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-all"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                <Bell size={16} strokeWidth={2} />
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
                  style={{ background: 'var(--red)' }} />
              </Link>
            )}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
              style={{ background: 'var(--primary-dim)', border: '1px solid var(--primary-border)' }}>
              <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--primary)' }} />
              <span className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>
                {menuPorPermisos ? 'Sistema activo' : 'En línea'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
          {children}
          <AvisoFirmaPendiente />
          {/* Hueco para que la barra de abajo no tape el final de la pantalla. */}
          {conBarraInferior && <div className="lg:hidden h-20" aria-hidden />}
        </main>
      </div>

      {conBarraInferior && (
        <BarraInferior enlaces={enlacesDeLaBarra} rutaActual={pathname} />
      )}
    </div>
  )
}

/**
 * El nombre de la persona, arriba, que abre lo de su cuenta.
 *
 * En el celular el menú lateral se fue: la barra de abajo ya lleva a todos los
 * módulos y el menú no hacía sino repetirlos detrás de un clic. Pero ahí
 * vivían tres cosas que no son módulos —el tema, la contraseña y salir— y sin
 * un sitio nuevo habrían quedado sin puerta.
 *
 * Van bajo el nombre porque es donde la gente las busca.
 */
function MenuDeCuenta({ nombre, correo, iniciales, otroTema, onTema }: {
  nombre: string; correo: string; iniciales: string
  otroTema: string; onTema: () => void
}) {
  const [abierto, setAbierto] = useState(false)

  // Un clic en cualquier otra parte lo cierra. Un menú que solo se cierra con
  // su propio botón se queda abierto tapando la pantalla.
  useEffect(() => {
    if (!abierto) return
    const cerrar = () => setAbierto(false)
    // En el siguiente turno: si no, el mismo clic que lo abrió lo cierra.
    const t = setTimeout(() => document.addEventListener('click', cerrar), 0)
    return () => { clearTimeout(t); document.removeEventListener('click', cerrar) }
  }, [abierto])

  return (
    <div className="relative">
      <button onClick={e => { e.stopPropagation(); setAbierto(v => !v) }}
        className="flex items-center gap-2.5 pr-2 py-1 rounded-lg"
        aria-haspopup="menu" aria-expanded={abierto}>
        <span className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
          style={{ background: 'var(--primary)' }}>{iniciales}</span>
        <span className="text-sm font-semibold text-left leading-tight" style={{ color: 'var(--text)' }}>
          {nombre.split(' ')[0]}
          <ChevronDown size={13} className="inline ml-1 -mt-0.5" style={{ color: 'var(--text-faint)' }} />
        </span>
      </button>

      {abierto && (
        <div role="menu" onClick={e => e.stopPropagation()}
          className="absolute left-0 top-full mt-2 w-60 rounded-2xl overflow-hidden z-50"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 16px 40px rgba(0,0,0,0.3)' }}>

          <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
            <p className="text-[13px] font-bold truncate" style={{ color: 'var(--text)' }}>{nombre}</p>
            {correo && <p className="text-[11px] truncate" style={{ color: 'var(--text-label)' }}>{correo}</p>}
          </div>

          <button onClick={() => { onTema(); setAbierto(false) }}
            className="w-full flex items-center gap-2.5 px-4 py-3 text-[13.5px] font-medium text-left"
            style={{ color: 'var(--text-dim)' }}>
            <Leaf size={15} /> Cambiar a {otroTema}
          </button>

          <Link href="/dashboard/configuracion" onClick={() => setAbierto(false)}
            className="w-full flex items-center gap-2.5 px-4 py-3 text-[13.5px] font-medium"
            style={{ color: 'var(--text-dim)' }}>
            <KeyRound size={15} /> Cambiar contraseña
          </Link>

          <button onClick={() => signOut({ callbackUrl: '/login' })}
            className="w-full flex items-center gap-2.5 px-4 py-3 text-[13.5px] font-semibold text-left"
            style={{ color: '#DC2626', borderTop: '1px solid var(--border)' }}>
            <LogOut size={15} /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}
