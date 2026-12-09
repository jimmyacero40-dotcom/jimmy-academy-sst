import type { MetadataRoute } from 'next'

/**
 * Manifiesto de la aplicación: lo que permite instalar AgroSafe en el celular.
 *
 * Con esto el trabajador entra una vez desde el navegador, le aparece
 * «Agregar a pantalla de inicio» y le queda el ícono como cualquier otra app,
 * abriendo a pantalla completa y sin la barra del navegador. Es la misma
 * plataforma: no hay que publicar nada en ninguna tienda.
 *
 * Arranca en /dashboard/inicio, que es la portada del trabajador, no en la
 * página pública: quien instala la app es quien ya trabaja aquí.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AgroSafe — Gestión del Personal',
    short_name: 'AgroSafe',
    description: 'Formación, reportes y entregas de Seguridad y Salud en el Trabajo.',
    lang: 'es-CO',
    start_url: '/dashboard/inicio',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0A0F1E',
    theme_color: '#1A5C1A',
    icons: [
      { src: '/icons/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // «maskable» deja que Android recorte el ícono a la forma del sistema
      // (círculo, cuadrado redondeado) sin dejar bordes blancos.
      { src: '/icons/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
