import { withAuth } from 'next-auth/middleware'
import { NextResponse } from 'next/server'
import { tienePermiso, permisoDeRuta } from '@/lib/permisos'

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token
    const path = req.nextUrl.pathname
    const role = token?.role as string | undefined

    // Superadmin must have an active company context
    if (role === 'superadmin' && path.startsWith('/dashboard')) {
      const activeCompany = req.cookies.get('x-active-company')?.value
      if (!activeCompany) {
        if (token?.companyId) {
          const response = NextResponse.next()
          response.cookies.set('x-active-company', token.companyId as string, {
            httpOnly: false,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 30,
          })
          return response
        }
        return NextResponse.redirect(new URL('/select-company', req.url))
      }
    }

    const isAdmin = role === 'admin' || role === 'superadmin'
    const isPortero = role === 'portero'
    // Cuenta de solo lectura: consulta movimientos y listados, pero no entra a
    // las pantallas donde se registra o se configura algo.
    const isConsulta = role === 'consulta'

    // Quien tenga el permiso de entregas entra a esa pantalla aunque su rol
    // sea trabajador: el almacenista reparte los EPP y no es administrador de
    // nada más. El permiso es lo que manda, no el rol.
    // Cuentas de oficio: el almacén y el analista de SST. No son
    // administradores; entran a entregar y a poco más.
    const isEntregador = role === 'almacen' || role === 'analista_sst'

    // Quien ejecuta lo que sale de un reporte: mantenimiento, el jefe de
    // campo, gerencia. Entra a una sola pantalla, la de sus acciones.
    const isResponsable = role === 'responsable'
    // Quien levanta las actas de su comité. Es también trabajador de la
    // empresa, así que conserva su portal: su perfil, sus capacitaciones y
    // sus reportes. Lo que no ve es la matriz ni el Radar.
    const isComite = role === 'comite'
    // Talento humano: personal y exámenes médicos, nada más de la plataforma.
    const isTalento = role === 'talento_humano'

    const permisos = (token?.permissions as string[] | null | undefined) ?? []
    const puedeEntregas = permisos.includes('sst.entregas.registrar')
      || permisos.includes('sst.entregas.ver')

    // El portero no tiene nada que hacer en el tablero general: entra directo a
    // su portería en vez de pasar por una pantalla que no puede usar.
    if (isPortero && path === '/dashboard') {
      return NextResponse.redirect(new URL('/dashboard/control-operativo/porteria', req.url))
    }

    // Su pantalla es la de movimientos, no el tablero general de gestión.
    if (isConsulta && path === '/dashboard') {
      return NextResponse.redirect(new URL('/dashboard/control-operativo', req.url))
    }

    // Las pantallas de registrar y de configurar porterías son de quien opera.
    if (isConsulta && (
      path.startsWith('/dashboard/control-operativo/porteria') ||
      path.startsWith('/dashboard/control-operativo/salida') ||
      path.startsWith('/dashboard/settings') ||
      path.startsWith('/dashboard/configuracion')
    )) {
      return NextResponse.redirect(new URL('/dashboard/control-operativo', req.url))
    }

    const RUTAS_CONSULTA = [
      '/dashboard', '/dashboard/control-operativo',
      '/dashboard/users', '/dashboard/worker-profiles',
      '/dashboard/reports', '/dashboard/gestion-sst',
    ]

    // Admin-only routes: portería admin
    if (path.startsWith('/dashboard/control-operativo/porterias')) {
      if (!isAdmin) return NextResponse.redirect(new URL('/dashboard', req.url))
    }

    // Gestión SST es un módulo administrativo: el trabajador participa desde
    // Tú Cuentas, no entra a la consola donde se ven las respuestas de todos.
    if (path.startsWith('/dashboard/gestion-sst')) {
      const esEntregas = path.startsWith('/dashboard/gestion-sst/entregas')
      if (!isTalento && !isAdmin && !isConsulta && !isEntregador && !(esEntregas && puedeEntregas)) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
    }

    // El tablero lo ve todo el mundo; editarlo no. El API ya lo comprueba por
    // su cuenta, pero sin esto la pantalla de edición se abría igual y el
    // trabajador veía la lista de lo que está apagado o programado.
    if (path.startsWith('/dashboard/inicio/editar')) {
      if (!isAdmin) return NextResponse.redirect(new URL('/dashboard/inicio', req.url))
    }

    // Admin-only routes: retired workers
    if (path.startsWith('/dashboard/users/retirados')) {
      if (!isAdmin && !(isTalento && tienePermiso(role ?? '', permisos, 'personal.ver'))) return NextResponse.redirect(new URL('/dashboard', req.url))
    }

    // Un trabajador solo entra a su portal. Antes el menú no mostraba el resto,
    // pero escribiendo la dirección se abría la biblioteca de cursos, Personas o
    // Reportes: ocultar el botón no era suficiente.
    // Ojo: /dashboard se compara exacta. Si se tratara como prefijo dejaría pasar
    // todo el sitio, que es justo lo que se quiere impedir.
    const permite = (rutas: string[]) =>
      rutas.some(r => path === r || (r !== '/dashboard' && path.startsWith(r + '/')))

    // Los cuatro módulos del trabajador, más las pantallas que viven dentro de
    // ellos: la firma dentro de Mi Perfil y los certificados dentro de SSTudio.
    // En revisión: puede completar su perfil y nada más. Todavía no es un
    // trabajador de la empresa, así que no entra a formación ni a reportes.
    if (token?.estadoRegistro === 'pendiente') {
      if (!path.startsWith('/dashboard/my-profile')) {
        return NextResponse.redirect(new URL('/dashboard/my-profile', req.url))
      }
      return NextResponse.next()
    }

    const RUTAS_TRABAJADOR = [
      '/dashboard', '/dashboard/inicio', '/dashboard/my-profile', '/dashboard/my-plan',
      '/dashboard/tu-cuentas', '/dashboard/reportal',
      // Lo del comité que integra: confirmar asistencia y consultar sus actas.
      '/dashboard/mi-comite',
      '/dashboard/my-signature', '/dashboard/certificates',
      '/dashboard/settings', '/dashboard/configuracion',
      // Lo que le entregaron, para confirmarlo.
      '/dashboard/mis-entregas',
      // Sus exámenes, recomendaciones médicas y citas.
      '/dashboard/mi-salud',
      // Sus observaciones de comportamiento: su inspección y lo que debe mejorar.
      '/dashboard/enfoque-seguro',
      // Las políticas y el reglamento del SG-SST, para consulta permanente.
      '/dashboard/documentos-sst',
    ]

    // El trabajador tiene que poder abrir la capacitación que le asignaron.
    // Se le deja un curso concreto, /dashboard/trainings/<id>, pero no la
    // biblioteca ni la creación, que son del administrador. Sin esto, pulsar
    // "Iniciar" lo devolvía a Mi Perfil.
    const esUnCurso = /^\/dashboard\/trainings\/(?!create(?:\/|$))[^/]+/.test(path)
    if (role === 'worker' && esUnCurso) return NextResponse.next()

    // Mis acciones (lo que se le asignó a ejecutar) se abre por permiso, no por rol:
    // lo tiene quien responde acciones, sea almacén, comité o mantenimiento.
    if (path === '/dashboard/mis-acciones' && tienePermiso(role ?? '', permisos, 'sst.reportes.responder')) {
      return NextResponse.next()
    }

    // La pantalla de inicio (tablero) se abre por su permiso a cualquier cuenta que
    // lo tenga, y es la primera que ve al entrar. El superadministrador conserva su entrada.
    if (role !== 'superadmin' && tienePermiso(role ?? '', permisos, 'tablero.ver')) {
      if (path === '/dashboard') return NextResponse.redirect(new URL('/dashboard/inicio', req.url))
      if (path === '/dashboard/inicio') return NextResponse.next()
    }

    // El trabajador que además reparte entra a la consola de entregas.
    if (role === 'worker' && puedeEntregas && path.startsWith('/dashboard/gestion-sst/entregas')) {
      return NextResponse.next()
    }

    if (role === 'worker' && !permite(RUTAS_TRABAJADOR)) {
      return NextResponse.redirect(new URL('/dashboard/my-profile', req.url))
    }
    // El tablero general es de gestión; lo del trabajador es la cartelera.
    if (role === 'worker' && path === '/dashboard') {
      return NextResponse.redirect(new URL('/dashboard/inicio', req.url))
    }

    // Sin esto, un rol que no sea ninguno de los conocidos se colaría a todo:
    // las puertas de abajo preguntan por worker, consulta y portero, y lo que
    // no encaje en ninguna llega al final sin que nadie lo pare.
    if (isResponsable) {
      const RUTAS_RESPONSABLE = [
        '/dashboard', '/dashboard/mis-acciones',
        '/dashboard/settings', '/dashboard/configuracion',
      ]
      const firmaPropia = path === '/dashboard/my-signature' && tienePermiso(role ?? '', permisos, 'firma.propia')
      if (path === '/dashboard' || (!permite(RUTAS_RESPONSABLE) && !firmaPropia)) {
        return NextResponse.redirect(new URL('/dashboard/mis-acciones', req.url))
      }
      return NextResponse.next()
    }

    if (isComite) {
      // Cuenta de oficio: su módulo y su configuración. El perfil, las
      // capacitaciones y los reportes son de la cuenta personal de cada quien.
      const RUTAS_COMITE = [
        '/dashboard', '/dashboard/comites',
        '/dashboard/settings', '/dashboard/configuracion',
      ]
      if (path === '/dashboard') {
        return NextResponse.redirect(new URL('/dashboard/comites', req.url))
      }
      if (!permite(RUTAS_COMITE)) {
        return NextResponse.redirect(new URL('/dashboard/comites', req.url))
      }
      return NextResponse.next()
    }

    if (isEntregador) {
      // El almacén solo entrega. El analista de SST además consulta lo suyo.
      const RUTAS_ENTREGADOR = role === 'almacen'
        ? ['/dashboard', '/dashboard/gestion-sst/entregas',
          '/dashboard/settings', '/dashboard/configuracion']
        : ['/dashboard', '/dashboard/gestion-sst/entregas',
          '/dashboard/mis-entregas', '/dashboard/my-profile', '/dashboard/my-plan',
          '/dashboard/settings', '/dashboard/configuracion']
      if (path === '/dashboard') {
        return NextResponse.redirect(new URL('/dashboard/gestion-sst/entregas', req.url))
      }
      // Lo que se abre además de la lista del rol sale de los permisos: la firma propia y el tablero.
      const extra = (path === '/dashboard/my-signature' && tienePermiso(role ?? '', permisos, 'firma.propia'))
        || (path === '/dashboard/inicio' && tienePermiso(role ?? '', permisos, 'tablero.ver'))
      if (!permite(RUTAS_ENTREGADOR) && !extra) {
        return NextResponse.redirect(new URL('/dashboard/gestion-sst/entregas', req.url))
      }
      return NextResponse.next()
    }

    if (isTalento) {
      // Lo que puede abrir sale de sus permisos, igual que el menú. Antes una lista
      // fija dejaba entrar solo a Personas y Salud: Registro de Ingresos, Retirados o
      // Mi Firma devolvían a Personas aunque la cuenta tuviera el permiso.
      const RUTAS_TALENTO = ['/dashboard/settings', '/dashboard/configuracion']
      const permiso = permisoDeRuta(path)
      const permitida = permite(RUTAS_TALENTO) || (permiso !== null && tienePermiso(role ?? '', permisos, permiso))
      if (path === '/dashboard' || !permitida) {
        return NextResponse.redirect(new URL('/dashboard/users', req.url))
      }
      return NextResponse.next()
    }

    if (isConsulta && !permite(RUTAS_CONSULTA)) {
      return NextResponse.redirect(new URL('/dashboard/control-operativo', req.url))
    }

    // El portero se mueve en control operativo y en su configuración.
    const RUTAS_PORTERO = ['/dashboard', '/dashboard/control-operativo', '/dashboard/settings', '/dashboard/configuracion']
    if (isPortero && !permite(RUTAS_PORTERO)) {
      return NextResponse.redirect(new URL('/dashboard/control-operativo/porteria', req.url))
    }

    // Control Operativo (ingreso/salida/porteria) requires admin OR portero
    if (
      path.startsWith('/dashboard/control-operativo/porteria') ||
      path.startsWith('/dashboard/control-operativo/salida') ||
      path === '/dashboard/control-operativo'
    ) {
      if (!isAdmin && !isPortero && !isConsulta) return NextResponse.redirect(new URL('/dashboard', req.url))
    }

    return NextResponse.next()
  },
  { pages: { signIn: '/login' } }
)

export const config = {
  matcher: ['/dashboard/:path*', '/select-company'],
}
