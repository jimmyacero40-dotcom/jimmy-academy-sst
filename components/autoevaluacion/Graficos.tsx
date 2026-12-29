'use client'

/**
 * Gráficos del módulo de autoevaluación. Se dibujan en SVG a mano para no
 * sumar una librería solo para tres barras: se adaptan al ancho de la pantalla
 * y se leen igual en el celular.
 */

import type { Nivel } from '@/lib/autoevaluacion'

export const COLOR_NIVEL: Record<Nivel, string> = {
  critico: '#EF4444',
  moderado: '#F59E0B',
  aceptable: '#10B981',
}

export const COLORES_RESULTADO = {
  cumple: '#10B981',
  no_cumple: '#EF4444',
  no_aplica: '#94A3B8',
  pendiente: '#F59E0B',
} as const

/** Barras horizontales: lo obtenido sobre lo máximo que valía cada grupo. */
export function BarrasObtenidoMaximo({ datos }: { datos: { nombre: string; obtenido: number; maximo: number }[] }) {
  const fila = 34
  const etiquetaAncho = 220
  const alto = datos.length * fila + 12
  const ancho = 560
  const escala = ancho - etiquetaAncho - 70
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="w-full h-auto" role="img"
      aria-label="Puntaje obtenido frente al máximo por grupo">
      {datos.map((d, i) => {
        const y = i * fila + 6
        const pct = d.maximo ? Math.min(1, d.obtenido / d.maximo) : 0
        const color = pct >= 0.85 ? COLOR_NIVEL.aceptable : pct >= 0.6 ? COLOR_NIVEL.moderado : COLOR_NIVEL.critico
        return (
          <g key={i}>
            <text x={0} y={y + 14} fontSize="11" fill="currentColor" className="fill-current" style={{ opacity: 0.85 }}>
              {d.nombre.length > 34 ? d.nombre.slice(0, 33) + '…' : d.nombre}
            </text>
            <rect x={etiquetaAncho} y={y + 4} width={escala} height={14} rx={4} fill="none" stroke="currentColor" strokeOpacity={0.25} />
            <rect x={etiquetaAncho} y={y + 4} width={escala * pct} height={14} rx={4} fill={color} />
            <text x={etiquetaAncho + escala + 8} y={y + 15} fontSize="11" fill="currentColor" style={{ opacity: 0.85 }}>
              {d.obtenido.toLocaleString('es-CO', { maximumFractionDigits: 2 })} / {d.maximo.toLocaleString('es-CO', { maximumFractionDigits: 2 })}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** Barra apilada con la cantidad de ítems en cada resultado. */
export function DistribucionBarra({ distribucion }: {
  distribucion: { cumple: number; no_cumple: number; no_aplica: number; pendiente: number }
}) {
  const partes: { clave: keyof typeof COLORES_RESULTADO; etiqueta: string; n: number }[] = [
    { clave: 'cumple', etiqueta: 'Cumple totalmente', n: distribucion.cumple },
    { clave: 'no_cumple', etiqueta: 'No cumple', n: distribucion.no_cumple },
    { clave: 'no_aplica', etiqueta: 'No aplica', n: distribucion.no_aplica },
    { clave: 'pendiente', etiqueta: 'Pendiente', n: distribucion.pendiente },
  ]
  const total = partes.reduce((a, p) => a + p.n, 0) || 1
  let x = 0
  const ancho = 560
  return (
    <div>
      <svg viewBox={`0 0 ${ancho} 34`} className="w-full h-auto" role="img" aria-label="Distribución de resultados">
        {partes.filter(p => p.n > 0).map(p => {
          const w = (p.n / total) * ancho
          const rect = <rect key={p.clave} x={x} y={0} width={w} height={34} fill={COLORES_RESULTADO[p.clave]} />
          x += w
          return rect
        })}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
        {partes.map(p => (
          <span key={p.clave} className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: COLORES_RESULTADO[p.clave] }} />
            {p.etiqueta}: <strong style={{ color: 'var(--text)' }}>{p.n}</strong>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Columnas verticales: puntaje de cada evaluación cerrada, para ver su evolución. */
export function HistorialBarras({ datos }: { datos: { etiqueta: string; puntaje: number; nivel: Nivel | null }[] }) {
  if (!datos.length) return null
  const ancho = 560
  const alto = 200
  const base = 170
  const paso = ancho / datos.length
  const barra = Math.min(60, paso * 0.55)
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="w-full h-auto" role="img" aria-label="Evolución del puntaje">
      {[60, 85, 100].map(u => (
        <g key={u}>
          <line x1={0} x2={ancho} y1={base - (u / 100) * base} y2={base - (u / 100) * base} stroke="currentColor" strokeOpacity={0.15} strokeDasharray="4 4" />
          <text x={ancho - 2} y={base - (u / 100) * base - 3} fontSize="9" textAnchor="end" fill="currentColor" style={{ opacity: 0.5 }}>{u}</text>
        </g>
      ))}
      {datos.map((d, i) => {
        const h = (Math.min(100, d.puntaje) / 100) * base
        const x = i * paso + (paso - barra) / 2
        return (
          <g key={i}>
            <rect x={x} y={base - h} width={barra} height={h} rx={4} fill={d.nivel ? COLOR_NIVEL[d.nivel] : '#94A3B8'} />
            <text x={x + barra / 2} y={base - h - 4} fontSize="11" textAnchor="middle" fill="currentColor">{d.puntaje.toLocaleString('es-CO', { maximumFractionDigits: 1 })}</text>
            <text x={x + barra / 2} y={base + 14} fontSize="10" textAnchor="middle" fill="currentColor" style={{ opacity: 0.8 }}>
              {d.etiqueta.length > 14 ? d.etiqueta.slice(0, 13) + '…' : d.etiqueta}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
