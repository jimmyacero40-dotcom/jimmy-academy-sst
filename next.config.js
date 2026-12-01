/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // pdfjs se carga tal cual desde node_modules y no empaquetado: empaquetado
    // pierde de vista su propio «worker» y no puede abrir ningún PDF. Es la
    // librería con la que se lee la Matriz de Mejoras.
    serverComponentsExternalPackages: ['pdfjs-dist'],
    /**
     * Y su «worker» viaja con la función que lee la matriz.
     *
     * En el computador funciona porque está todo node_modules al lado; en el
     * servidor solo se sube lo que se detecta que hace falta, y este archivo
     * se carga por una ruta que el rastreador no ve. Sin él, subir la matriz
     * falla en la plataforma pero no en las pruebas locales.
     */
    outputFileTracingIncludes: {
      '/api/radar/matriz': ['./node_modules/pdfjs-dist/legacy/build/pdf.worker.js'],
    },
  },
  webpack: (config) => {
    config.resolve.alias.canvas = false
    return config
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [],
  },
  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

module.exports = nextConfig
