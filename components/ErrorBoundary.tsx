'use client'

import { Component, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

// ── Límite de errores ─────────────────────────────────────────────────────
// Si una parte de la pantalla falla al dibujarse, React quita todo el árbol y
// queda la página en blanco. Con este límite solo se cae esa parte: se muestra
// el motivo y un botón para cerrarla, y el resto de la pantalla sigue viva.
// ──────────────────────────────────────────────────────────────────────────

interface Props {
  children: ReactNode
  /** Qué se está mostrando, para el mensaje. */
  titulo: string
  /** Cuando cambia, el límite se rearma (por ejemplo, al abrir otra capacitación). */
  resetKey?: unknown
  onCerrar?: () => void
}

interface State {
  error: Error | null
  clave: unknown
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, clave: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.clave) return { error: null, clave: props.resetKey }
    return null
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error(`[ErrorBoundary] ${this.props.titulo}:`, error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div role="alert" className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.3)' }}>
        <div className="w-full max-w-md rounded-2xl p-5 space-y-3 shadow-2xl"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" style={{ color: '#F59E0B' }} />
            <div className="min-w-0">
              <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                No se pudo mostrar {this.props.titulo}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
                Lo demás de la pantalla sigue funcionando. Si vuelve a pasar, envíe este detalle a soporte:
              </p>
              <p className="text-[11px] mt-2 font-mono break-words" style={{ color: '#FCA5A5' }}>
                {error.message || String(error)}
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            {this.props.onCerrar && (
              <button onClick={() => { this.setState({ error: null }); this.props.onCerrar?.() }}
                className="terra-btn-outline text-xs py-1.5 px-3">
                Cerrar
              </button>
            )}
            <button onClick={() => this.setState({ error: null })}
              className="terra-btn text-xs py-1.5 px-3">
              Reintentar
            </button>
          </div>
        </div>
      </div>
    )
  }
}
