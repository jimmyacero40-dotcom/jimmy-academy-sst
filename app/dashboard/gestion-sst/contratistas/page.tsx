'use client'

import { useState, useEffect, useCallback } from 'react'

type Hallazgo = {
  id: string; external_id: string; empresa: string; contratista_nit: string | null
  inspeccion_id: string | null; inspeccion_fecha: string | null; zona: string | null
  descripcion: string | null; propuesta: string | null; inspector: string | null
  estado: string; matriz_numero: string | null; motivo_rechazo: string | null; created_at: string
}

const ESTADO_LABEL: Record<string, { t: string; c: string }> = {
  pendiente_revision: { t: 'Pendiente de revisión', c: 'bg-amber-100 text-amber-800' },
  aceptado: { t: 'Aceptado', c: 'bg-green-100 text-green-800' },
  rechazado: { t: 'Rechazado', c: 'bg-red-100 text-red-800' },
}

export default function HallazgosContratistasPage() {
  const [items, setItems] = useState<Hallazgo[]>([])
  const [cargando, setCargando] = useState(true)
  const [procesando, setProcesando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/integracion/bandeja', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setItems(d.hallazgos ?? [])
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function decidir(h: Hallazgo, accion: 'aceptar' | 'rechazar') {
    let motivo = ''
    if (accion === 'rechazar') {
      motivo = window.prompt('Motivo del rechazo:') || ''
      if (!motivo.trim()) return
    }
    setProcesando(h.id); setError(null)
    try {
      const r = await fetch(`/api/integracion/bandeja/${h.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion, motivo }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo procesar'); return }
      await cargar()
    } finally { setProcesando(null) }
  }

  const pendientes = items.filter(i => i.estado === 'pendiente_revision')

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-800">Hallazgos de contratistas</h1>
        <p className="text-sm text-gray-500 mt-1">
          Hallazgos NO CUMPLE que llegan de las inspecciones de Gestión de Contratistas. Al <strong>aceptar</strong>, se crean en la Matriz de Mejoras con su consecutivo; al <strong>rechazar</strong>, se devuelve el motivo.
        </p>
      </div>

      {error && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3">{error}</div>}

      <div className="mb-3 text-sm text-gray-600">
        {cargando ? 'Cargando…' : `${pendientes.length} pendiente(s) · ${items.length} en total`}
        <button onClick={cargar} className="ml-3 text-emerald-700 hover:underline">Actualizar</button>
      </div>

      <div className="space-y-3">
        {items.map(h => {
          const est = ESTADO_LABEL[h.estado] ?? { t: h.estado, c: 'bg-gray-100 text-gray-700' }
          return (
            <div key={h.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-800">{h.empresa} {h.contratista_nit ? <span className="text-xs text-gray-400">· NIT {h.contratista_nit}</span> : null}</p>
                  <p className="text-sm text-gray-700 mt-1">{h.descripcion}</p>
                  {h.propuesta && <p className="text-xs text-gray-500 mt-1"><strong>Propuesta:</strong> {h.propuesta}</p>}
                  <p className="text-xs text-gray-400 mt-1">
                    {h.inspeccion_fecha ? `Inspección ${String(h.inspeccion_fecha).slice(0, 10)}` : ''}{h.inspector ? ` · Inspector: ${h.inspector}` : ''}
                  </p>
                  {h.matriz_numero && <p className="text-xs font-mono font-bold text-emerald-700 mt-1">Matriz: {h.matriz_numero}</p>}
                  {h.motivo_rechazo && <p className="text-xs text-red-600 mt-1">Rechazado: {h.motivo_rechazo}</p>}
                </div>
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${est.c}`}>{est.t}</span>
                  {h.estado === 'pendiente_revision' && (
                    <div className="flex gap-2">
                      <button disabled={procesando === h.id} onClick={() => decidir(h, 'aceptar')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50">Aceptar</button>
                      <button disabled={procesando === h.id} onClick={() => decidir(h, 'rechazar')}
                        className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-sm font-semibold hover:bg-red-50 disabled:opacity-50">Rechazar</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
        {!cargando && items.length === 0 && <p className="text-gray-500 text-sm py-8 text-center">No hay hallazgos de contratistas todavía.</p>}
      </div>
    </div>
  )
}
