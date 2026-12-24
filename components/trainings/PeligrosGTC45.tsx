'use client'

import { useState } from 'react'
import { GTC45, etiquetaPeligro } from '@/lib/gtc45'

/**
 * Escoger los peligros de la GTC 45 que trata el curso. Se guardan como
 * «Grupo › subdivisión › peligro», la misma cadena que sale de la tabla.
 */
export default function PeligrosGTC45({ value, onChange }: {
  value: string[]
  onChange: (valor: string[]) => void
}) {
  const [busca, setBusca] = useState('')
  const texto = busca.trim().toLowerCase()
  const marcados = new Set(value)

  const alternar = (etiqueta: string) => {
    onChange(marcados.has(etiqueta) ? value.filter(x => x !== etiqueta) : [...value, etiqueta])
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>
          Peligros GTC 45 <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>(opcional)</span>
        </span>
        {value.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="text-[11px] font-bold underline" style={{ color: 'var(--text-dim)' }}>
            Quitar todos ({value.length})
          </button>
        )}
      </div>
      <input value={busca} onChange={e => setBusca(e.target.value)}
        placeholder="Buscar peligro (ruido, postura, químico…)"
        className="terra-input w-full mb-2 text-xs" />

      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
        {GTC45.map(g => {
          const hojas = g.subdivisiones.flatMap(s => s.peligros.length
            ? s.peligros.map(p => ({ sub: s.nombre, texto: p, etiqueta: etiquetaPeligro(g.grupo, s.nombre, p) }))
            : [{ sub: null, texto: s.nombre ?? g.grupo, etiqueta: etiquetaPeligro(g.grupo, s.nombre, null) }])
          const visibles = texto
            ? hojas.filter(h => `${g.grupo} ${h.sub ?? ''} ${h.texto}`.toLowerCase().includes(texto))
            : hojas
          if (texto && visibles.length === 0) return null
          const escogidos = hojas.filter(h => marcados.has(h.etiqueta)).length

          return (
            <details key={g.grupo} open={!!texto || escogidos > 0}
              className="rounded-lg" style={{ border: '1px solid var(--border)', background: 'var(--bg-card)' }}>
              <summary className="cursor-pointer px-3 py-2 text-xs font-bold flex items-center justify-between" style={{ color: 'var(--text)' }}>
                <span>{g.grupo}</span>
                {escogidos > 0 && <span className="text-[10px] px-1.5 rounded-full" style={{ background: 'var(--primary-dim)', color: 'var(--primary)' }}>{escogidos}</span>}
              </summary>
              <div className="px-3 pb-2 space-y-1">
                {g.subdivisiones.map(s => {
                  const delGrupo = visibles.filter(h => h.sub === s.nombre)
                  if (delGrupo.length === 0) return null
                  return (
                    <div key={s.nombre ?? 'sin'} className="space-y-1">
                      {s.nombre && s.peligros.length > 0 && (
                        <p className="text-[10px] font-bold uppercase tracking-wide pt-1" style={{ color: 'var(--text-faint)' }}>{s.nombre}</p>
                      )}
                      {delGrupo.map(h => (
                        <label key={h.etiqueta} className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: 'var(--text)' }}>
                          <input type="checkbox" className="mt-0.5" checked={marcados.has(h.etiqueta)} onChange={() => alternar(h.etiqueta)} />
                          <span>{h.texto}</span>
                        </label>
                      ))}
                    </div>
                  )
                })}
              </div>
            </details>
          )
        })}
      </div>
    </div>
  )
}
