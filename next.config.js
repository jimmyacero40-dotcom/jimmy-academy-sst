/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // pdfjs se carga tal cual desde node_modules y no empaquetado: empaquetado
    // pierde de vista su propio «worker» y no puede abrir ningún PDF. Es la
    // librería con la que se lee la Matriz de Mejoras.
    serverComponentsExternalPackages: ['pdfjs-dist'],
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
