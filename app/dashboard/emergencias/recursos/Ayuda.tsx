'use client'

import { useState } from 'react'
import { Info } from 'lucide-react'

/**
 * La ayuda que sale al dejar el cursor encima, como en la franja del editor
 * del tablero.
 *
 * Al lado del control y no debajo: una nota escrita debajo de cada campo
 * convierte un formulario de doce campos en una pared de texto que nadie
 * lee. Y con clic además del cursor, porque en el celular no hay cursor.
 */
export default function Ayuda({ texto }: { texto: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="relative inline-flex items-center">
      <button type="button"
        onMouseEnter={() => setVisible(true)} onMouseLeave={() => setVisible(false)}
        onClick={e => { e.preventDefault(); setVisible(v => !v) }}
        className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <Info size={9} style={{ color: 'var(--text-faint)' }} />
      </button>
      {visible && (
        <span className="absolute left-5 top-0 z-30 w-60 rounded-lg p-2 text-[11px] font-normal leading-snug shadow-xl"
          style={{
            background: 'var(--bg-card-hover)',
            border: '1px solid var(--border)',
            color: 'var(--text-dim)',
          }}>
          {texto}
        </span>
      )}
    </span>
  )
}
