'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'

/**
 * Diálogo del módulo. No se cierra al tocar el fondo: solo con la X o con
 * Cancelar, para que no se pierda lo escrito por un clic afuera.
 */
export function Modal({ titulo, onCerrar, children, ancho = 'max-w-xl' }: {
  titulo: string
  onCerrar: () => void
  children: ReactNode
  ancho?: string
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(2,6,23,0.6)' }}>
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className={`w-full ${ancho} max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl overflow-hidden`}
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)' }}>
          <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

export const CLASES_CAMPO = 'w-full px-3 py-2 rounded-lg text-xs outline-none'
export const ESTILO_CAMPO = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' } as const

export interface DatosEvaluacion {
  tipo: 'anual' | 'seguimiento'
  titulo: string
  periodo: string
  fecha: string
  realizado_por: string
  cargo: string
  asesorado_por: string
  cargo_asesor: string
  ciudad: string
  departamento: string
  sector: string
  clase_riesgo: string
  trabajadores_directos: string
  trabajadores_indirectos: string
  base_id: string
}

export const DATOS_VACIOS: DatosEvaluacion = {
  tipo: 'anual', titulo: '', periodo: String(new Date().getFullYear()),
  fecha: new Date().toISOString().slice(0, 10), realizado_por: '', cargo: '',
  asesorado_por: '', cargo_asesor: '', ciudad: '', departamento: '', sector: '',
  clase_riesgo: '', trabajadores_directos: '', trabajadores_indirectos: '', base_id: '',
}

/** Los campos de la portada del anexo técnico, en el orden en que los llena quien evalúa. */
export function CamposDatos({ valores, onCambio, deshabilitado, mostrarTipo, opcionesBase }: {
  valores: DatosEvaluacion
  onCambio: (campo: keyof DatosEvaluacion, valor: string) => void
  deshabilitado?: boolean
  mostrarTipo?: boolean
  opcionesBase?: { id: string; titulo: string; periodo: string }[]
}) {
  const campo = (etiqueta: string, clave: keyof DatosEvaluacion, extra: Record<string, unknown> = {}) => (
    <label className="block">
      <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>{etiqueta}</span>
      <input value={valores[clave]} onChange={e => onCambio(clave, e.target.value)} disabled={deshabilitado}
        className={CLASES_CAMPO} style={ESTILO_CAMPO} {...extra} />
    </label>
  )
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {mostrarTipo && (
        <label className="block sm:col-span-2">
          <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Tipo</span>
          <select value={valores.tipo} onChange={e => onCambio('tipo', e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
            <option value="anual">Evaluación anual</option>
            <option value="seguimiento">Seguimiento periódico</option>
          </select>
        </label>
      )}
      {mostrarTipo && valores.tipo === 'seguimiento' && opcionesBase && (
        <label className="block sm:col-span-2">
          <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Partir de (evaluación cerrada)</span>
          <select value={valores.base_id} onChange={e => onCambio('base_id', e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
            <option value="">Empezar en blanco</option>
            {opcionesBase.map(o => <option key={o.id} value={o.id}>{o.titulo} · {o.periodo}</option>)}
          </select>
          <span className="block text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
            Se copian los resultados de esa evaluación como punto de partida. La original no cambia.
          </span>
        </label>
      )}
      <div className="sm:col-span-2">{campo('Título', 'titulo', { maxLength: 160, placeholder: 'Ej: Autoevaluación anual 2026' })}</div>
      {campo('Periodo', 'periodo', { maxLength: 40, placeholder: '2026 o 2026-S2' })}
      {campo('Fecha de realización', 'fecha', { type: 'date' })}
      {campo('Realizado por', 'realizado_por', { maxLength: 120 })}
      {campo('Cargo', 'cargo', { maxLength: 120 })}
      {campo('Asesorado por (si aplica)', 'asesorado_por', { maxLength: 120 })}
      {campo('Cargo del asesor', 'cargo_asesor', { maxLength: 120 })}
      {campo('Ciudad', 'ciudad', { maxLength: 80 })}
      {campo('Departamento', 'departamento', { maxLength: 80 })}
      {campo('Sector económico', 'sector', { maxLength: 120 })}
      <label className="block">
        <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Clase de riesgo (1 a 5)</span>
        <select value={valores.clase_riesgo} onChange={e => onCambio('clase_riesgo', e.target.value)} disabled={deshabilitado}
          className={CLASES_CAMPO} style={ESTILO_CAMPO}>
          <option value="">Sin indicar</option>
          {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        {campo('Trabajadores directos', 'trabajadores_directos', { type: 'number', min: 0 })}
        {campo('Indirectos', 'trabajadores_indirectos', { type: 'number', min: 0 })}
      </div>
    </div>
  )
}
