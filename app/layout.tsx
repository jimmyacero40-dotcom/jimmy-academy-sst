import type { Metadata, Viewport } from 'next'
import './globals.css'
import SessionProviderWrapper from '@/components/SessionProviderWrapper'
import { ThemeProvider } from '@/components/ThemeProvider'

export const metadata: Metadata = {
  title: 'AgroSafe — Plataforma Integral de Gestión del Personal',
  description:
    'AgroSafe: plataforma profesional para la gestión integral del personal agroindustrial. Seguridad y Salud en el Trabajo, capacitaciones SSTudio, firma electrónica y certificados.',
  keywords: 'AgroSafe, SG-SST, gestión personal, seguridad agroindustrial, capacitaciones, Colombia',
  authors: [{ name: 'AgroSafe' }],
  // Instalable en el celular: el ícono y el nombre salen del manifiesto.
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'AgroSafe', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  openGraph: {
    title: 'AgroSafe — La cultura que nos protege',
    description: 'Plataforma integral de gestión del personal para el sector agroindustrial',
    type: 'website',
    locale: 'es_CO',
  },
}

/*
 * Pantalla del celular.
 *
 * `viewportFit: cover` deja que la plataforma use el alto completo del
 * teléfono; la barra de abajo respeta la franja del gesto de inicio con
 * `env(safe-area-inset-bottom)`. No se bloquea el zoom: hay trabajadores que
 * necesitan agrandar el texto.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1A5C1A',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="shortcut icon" href="/favicon.svg" />
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){
            try {
              var t = localStorage.getItem('sst-theme');
              var valid = ['dark','light','navy','verde','academy'];
              if (t && valid.indexOf(t) !== -1) {
                document.documentElement.setAttribute('data-theme', t);
              } else {
                document.documentElement.setAttribute('data-theme', 'light');
              }
            } catch(e) {
              document.documentElement.setAttribute('data-theme', 'light');
            }
          })();
        `}} />
      </head>
      <body className="antialiased">
        <SessionProviderWrapper>
          <ThemeProvider>{children}</ThemeProvider>
        </SessionProviderWrapper>
      </body>
    </html>
  )
}
