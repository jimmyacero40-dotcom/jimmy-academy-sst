'use client'

/**
 * La misma cara para los dos tipos de hallazgo: los de las inspecciones y los
 * de los contratistas. Mismo encabezado, mismas pestañas, mismo botón de
 * regreso a la matriz, mismas tarjetas, mismos filtros y mismos botones. Quien
 * revisa no tiene que aprender dos pantallas distintas.
 */

import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowLeft, Search, Loader2 } from 'lucide-react'

export const RUTA_MATRIZ = '/dashboard/gestion-sst/matriz'
export const RUTA_INSPECCIONES = '/dashboard/gestion-sst/matriz/inspecciones'
export const RUTA_CONTRATISTAS = '/dashboard/gestion-sst/contratistas'

type Tono = 'ambar' | 'verde' | 'rojo' | 'gris' | 'azul'

const TONOS: Record<Tono, { color: string; fondo: string }> = {
  ambar: { color: '#F59E0B', fondo: 'rgba(245,158,11,0.12)' },
  verde: { color: '#10B981', fondo: 'rgba(16,185,129,0.12)' },
  rojo: { color: '#EF4444', fondo: 'rgba(239,68,68,0.12)' },
  gris: { color: 'var(--text-dim)', fondo: 'var(--bg)' },
  azul: { color: '#0EA5E9', fondo: 'rgba(14,165,233,0.12)' },
}

export function Pill({ texto, tono }: { texto: string; tono: Tono }) {
  return (
    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap"
      style={{ background: TONOS[tono].fondo, color: TONOS[tono].color }}>
      {texto}
    </span>
  )
}

export function HallazgosShell({ activa, titulo, descripcion, children }: {
  activa: 'inspecciones' | 'contratistas'
  titulo: string
  descripcion: string
  children: ReactNode
}) {
  const pestanas = [
    { id: 'inspecciones', texto: 'Hallazgos de inspecciones', href: RUTA_INSPECCIONES },
    { id: 'contratistas', texto: 'Hallazgos de contratistas', href: RUTA_CONTRATISTAS },
  ] as const
  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <Link href={RUTA_MATRIZ}
        className="inline-flex items-center gap-1.5 text-xs font-bold mb-3"
        style={{ color: 'var(--text-dim)' }}>
        <ArrowLeft size={13} /> Volver a la Matriz de Mejoras
      </Link>
      <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>{titulo}</h1>
      <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>{descripcion}</p>

      <div className="flex gap-1 mt-4 mb-4 p-1 rounded-xl w-fit flex-wrap" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
        {pestanas.map(p => (
          <Link key={p.id} href={p.href}
            className="px-3.5 py-2 rounded-lg text-xs font-bold"
            style={activa === p.id
              ? { background: '#0EA5E9', color: '#fff' }
              : { color: 'var(--text-dim)' }}>
            {p.texto}
          </Link>
        ))}
      </div>
      {children}
    </div>
  )
}

export function ResumenLinea({ texto, cargando, onActualizar }: {
  texto: string
  cargando: boolean
  onActualizar: () => void
}) {
  return (
    <div className="flex items-center gap-3 mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>
      {cargando ? <Loader2 size={13} className="animate-spin" /> : <span>{texto}</span>}
      <button onClick={onActualizar} className="font-bold underline" style={{ color: '#0EA5E9' }}>Actualizar</button>
    </div>
  )
}

export function BarraFiltros({ busca, onBusca, estado, onEstado, opciones, extra, placeholder }: {
  busca: string
  onBusca: (v: string) => void
  estado: string
  onEstado: (v: string) => void
  opciones: { valor: string; texto: string }[]
  extra?: ReactNode
  placeholder?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
        <input value={busca} onChange={e => onBusca(e.target.value)}
          placeholder={placeholder ?? 'Buscar por empresa, zona, texto o responsable'}
          className="w-full pl-8 pr-3 py-2 rounded-lg text-xs outline-none"
          style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
      </div>
      <select value={estado} onChange={e => onEstado(e.target.value)}
        className="px-3 py-2 rounded-lg text-xs outline-none"
        style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
        {opciones.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
      </select>
      {extra}
    </div>
  )
}

/** Un botón de la barra de acciones o de una tarjeta, con el mismo estilo en las dos pantallas. */
export function Boton({ onClick, disabled, children, tono = 'secundario', title }: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
  tono?: 'primario' | 'secundario' | 'peligro' | 'indigo' | 'exito'
  title?: string
}) {
  const estilo = {
    primario: { background: '#0EA5E9', color: '#fff', border: '1px solid #0EA5E9' },
    exito: { background: '#10B981', color: '#fff', border: '1px solid #10B981' },
    indigo: { color: '#6366F1', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.4)' },
    peligro: { color: '#EF4444', background: 'transparent', border: '1px solid rgba(239,68,68,0.3)' },
    secundario: { color: 'var(--text-dim)', background: 'var(--bg)', border: '1px solid var(--border)' },
  }[tono]
  return (
    <button onClick={onClick} disabled={disabled} title={title}
      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40 whitespace-nowrap"
      style={estilo}>
      {children}
    </button>
  )
}

export function Tarjeta({ marcado, onMarcar, pill, encabezado, texto, detalle, acciones, enGrupo }: {
  marcado?: boolean
  onMarcar?: () => void
  pill?: { texto: string; tono: Tono }
  encabezado: string
  texto: string
  detalle?: ReactNode
  acciones?: ReactNode
  enGrupo?: boolean
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3"
      style={{
        borderTop: enGrupo ? '1px dashed var(--border)' : '1px solid var(--border-subtle)',
        background: marcado ? 'rgba(14,165,233,0.08)' : 'transparent',
      }}>
      {onMarcar && (
        <input type="checkbox" checked={!!marcado} onChange={onMarcar} className="mt-1 flex-shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap text-[11px]" style={{ color: 'var(--text-faint)' }}>
          <span className="font-mono font-bold" style={{ color: 'var(--text-dim)' }}>{encabezado}</span>
          {pill && <Pill texto={pill.texto} tono={pill.tono} />}
        </div>
        <p className="text-xs mt-1 break-words" style={{ color: 'var(--text)' }}>{texto}</p>
        {detalle && <div className="text-[11px] mt-1 break-words" style={{ color: 'var(--text-faint)' }}>{detalle}</div>}
      </div>
      {acciones && <div className="flex flex-col items-end gap-1.5 flex-shrink-0">{acciones}</div>}
    </div>
  )
}

export function Aviso({ tipo, texto }: { tipo: 'error' | 'ok'; texto: string }) {
  return (
    <p className="mb-3 text-xs" style={{ color: tipo === 'error' ? '#EF4444' : '#10B981' }}>{texto}</p>
  )
}

/** Registros abiertos que tienen todas las palabras escritas. Sin texto, los más recientes. */
export function encontrarAbiertos<T extends { numero: string; zona?: string | null; tarea?: string | null; descripcion: string; origen?: string | null; etiqueta?: string | null }>(q: string, lista: T[], maximo = 8): T[] {
  const numeroDe = (n: string) => Number(String(n).replace(/\D/g, '')) || 0
  const ordenados = [...lista].sort((a, b) => numeroDe(b.numero) - numeroDe(a.numero))
  const palabras = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!palabras.length) return ordenados.slice(0, maximo)
  return ordenados.filter(m => {
    const texto = `${m.numero} ${m.numero.replace('-', '')} ${m.etiqueta ?? ''} ${m.zona ?? ''} ${m.tarea ?? ''} ${m.descripcion} ${m.origen ?? ''}`.toLowerCase()
    return palabras.every(w => texto.includes(w))
  }).slice(0, maximo)
}

/**
 * Título de un registro en las búsquedas: su etiqueta si la tiene; si no, el texto
 * del hallazgo. Así siempre sale algo que reconocer, sin repetir el texto abajo.
 */
export function tituloRegistro(m: { etiqueta?: string | null; descripcion: string }): { titulo: string; detalle: string | null } {
  const etiqueta = (m.etiqueta ?? '').trim()
  if (etiqueta) return { titulo: etiqueta.toUpperCase(), detalle: m.descripcion || null }
  return { titulo: m.descripcion || '—', detalle: null }
}
