'use client'

/**
 * El recuadro donde firma el acta quien viene de afuera.
 *
 * Es solo para los invitados externos, que no tienen cuenta ni firma
 * registrada. Quien trabaja en la empresa confirma desde «Mi comité» con la
 * firma que ya registró: una sola firma por persona, y así nadie puede dar
 * por firmada el acta de alguien que no estuvo.
 *
 * Firma dibujada o foto de la firma en papel. La foto se comprime antes de
 * guardarse —una foto de celular llega de 2 MB y queda en decenas de KB—,
 * con el mismo tratamiento que las firmas del resto de la plataforma.
 */

import { useEffect, useRef, useState } from 'react'
import { Eraser, Check, Upload, Loader2 } from 'lucide-react'
import { comprimirFirma } from '@/lib/comprimir-firma'

export default function PadFirma({ onFirmar }: { onFirmar: (firma: string) => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const [dibujando, setDibujando] = useState(false)
  const [hayTrazo, setHayTrazo] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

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

  async function desdeArchivo(f: File | undefined) {
    if (!f) return
    setFallo(null)
    if (!f.type.startsWith('image/')) {
      setFallo('Suba una imagen de la firma (una foto o un escaneado).')
      return
    }
    setSubiendo(true)
    try {
      // Recorta el margen, reduce el tamaño y elige el formato que menos pese.
      onFirmar(await comprimirFirma(f))
    } catch {
      setFallo('No se pudo leer esa imagen. Intente con otra foto.')
    }
    setSubiendo(false)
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

      {/* O la foto de su firma en papel, para quien no quiere dibujar con el mouse. */}
      <input ref={archivo} type="file" accept="image/*" className="hidden"
        onChange={e => { desdeArchivo(e.target.files?.[0]); e.target.value = '' }} />
      <button onClick={() => archivo.current?.click()} disabled={subiendo}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
        style={{ border: '1px dashed var(--border)', color: 'var(--text-dim)' }}>
        {subiendo ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
        {subiendo ? 'Procesando la imagen…' : 'O subir una foto de la firma'}
      </button>
      <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
        La imagen se recorta y se comprime antes de guardarse, para que no ocupe de más.
      </p>
      {fallo && <p className="text-[11px]" style={{ color: '#EF4444' }}>{fallo}</p>}
    </div>
  )
}
