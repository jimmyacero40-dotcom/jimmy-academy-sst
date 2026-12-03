'use client'

/**
 * El recuadro donde el asistente firma el acta, en la reunión.
 *
 * A propósito NO reutiliza la firma que la persona tiene registrada en la
 * plataforma: eso permitiría dar por firmada un acta de alguien que no
 * estuvo. La firma de una asistencia se da en el momento, como en el papel, y
 * quien no asistió se quita de la lista.
 */

import { useEffect, useRef, useState } from 'react'
import { Eraser, Check } from 'lucide-react'

export default function PadFirma({ onFirmar }: { onFirmar: (firma: string) => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [dibujando, setDibujando] = useState(false)
  const [hayTrazo, setHayTrazo] = useState(false)

  useEffect(() => {
    const c = lienzo.current
    if (!c) return
    // Se dibuja a la resolución real de la pantalla: en un celular, a tamaño
    // CSS, el trazo sale pixelado y la firma no se reconoce.
    const escala = window.devicePixelRatio || 1
    const caja = c.getBoundingClientRect()
    c.width = caja.width * escala
    c.height = caja.height * escala
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.scale(escala, escala)
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111827'
  }, [])

  const punto = (e: React.MouseEvent | React.TouchEvent) => {
    const c = lienzo.current!
    const caja = c.getBoundingClientRect()
    const t = 'touches' in e ? e.touches[0] : (e as React.MouseEvent)
    return { x: t.clientX - caja.left, y: t.clientY - caja.top }
  }

  const empezar = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    const ctx = lienzo.current?.getContext('2d')
    if (!ctx) return
    const p = punto(e)
    ctx.beginPath(); ctx.moveTo(p.x, p.y)
    setDibujando(true); setHayTrazo(true)
  }
  const mover = (e: React.MouseEvent | React.TouchEvent) => {
    if (!dibujando) return
    e.preventDefault()
    const ctx = lienzo.current?.getContext('2d')
    if (!ctx) return
    const p = punto(e)
    ctx.lineTo(p.x, p.y); ctx.stroke()
  }
  const soltar = () => setDibujando(false)

  const limpiar = () => {
    const c = lienzo.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    setHayTrazo(false)
  }

  return (
    <div className="space-y-2">
      <canvas ref={lienzo}
        className="w-full rounded-xl touch-none"
        style={{ height: 160, background: '#fff', border: '1px solid var(--border)' }}
        onMouseDown={empezar} onMouseMove={mover} onMouseUp={soltar} onMouseLeave={soltar}
        onTouchStart={empezar} onTouchMove={mover} onTouchEnd={soltar} />
      <div className="flex gap-2">
        <button onClick={limpiar}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold"
          style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
          <Eraser size={12} /> Borrar
        </button>
        <button disabled={!hayTrazo}
          onClick={() => {
            const c = lienzo.current
            if (c) onFirmar(c.toDataURL('image/png'))
          }}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-50"
          style={{ background: '#10B981', color: '#fff' }}>
          <Check size={12} /> Guardar firma
        </button>
      </div>
    </div>
  )
}
