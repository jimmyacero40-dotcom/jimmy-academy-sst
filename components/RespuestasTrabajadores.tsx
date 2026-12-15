'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import type { Fila } from '@/lib/peligros-tabulacion'
import { respuestasDe } from '@/lib/peligros-analisis'
import { exportarRespuestasCSV } from '@/app/dashboard/gestion-sst/participacion/export-csv'
import { exportarResultadosExcel } from '@/app/dashboard/gestion-sst/participacion/export-excel'

/**
 * Las respuestas una a una, como en un formulario de Google Forms: una
 * respuesta por pantalla, con la pregunta y lo que contestó, y la lista para
 * saltar a cualquier trabajador. Abajo, la descarga de todas en CSV.
 */
export function RespuestasTrabajadores({ filas, periodo, empresa }: { filas: Fila[]; periodo: number; empresa: string }) {
  const enviados = useMemo(() => filas
    .filter(f => f.estado === 'Participó' && f.participacion)
    .sort((a, b) => (a.nombre ?? '').localeCompare(b.nombre ?? '')), [filas])

  const [indice, setIndice] = useState(0)
  const [buscar, setBuscar] = useState('')

  const coinciden = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return q ? enviados.filter(f => `${f.nombre ?? ''} ${f.area ?? ''} ${f.cargo ?? ''}`.toLowerCase().includes(q)) : enviados
  }, [enviados, buscar])

  if (!enviados.length) {
    return (
      <div className="terra-card p-6 text-center">
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Todavía no hay respuestas enviadas en este periodo.</p>
      </div>
    )
  }

  const actual = enviados[Math.min(indice, enviados.length - 1)]
  const pos = enviados.indexOf(actual)
  const r = respuestasDe(actual)
  const fecha = actual.enviado_at ? new Date(actual.enviado_at).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          {enviados.length} respuestas en el periodo {periodo}. Revísela una por una o descárguelas todas.
        </p>
        <div className="flex items-center gap-2">
          <button onClick={() => exportarResultadosExcel(filas, periodo, empresa)}
            className="terra-btn-outline flex items-center gap-1.5" style={{ padding: '8px 14px', fontSize: 12 }}>
            <Download size={13} /> Excel
          </button>
          <button onClick={() => exportarRespuestasCSV(filas, periodo)}
            className="terra-btn-outline flex items-center gap-1.5" style={{ padding: '8px 14px', fontSize: 12 }}>
            <Download size={13} /> CSV
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-4">
        {/* Lista de respuestas */}
        <div className="terra-card p-3 flex flex-col gap-2 lg:max-h-[70vh]">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
            <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar trabajador, área o cargo"
              className="w-full pl-8 pr-3 py-2 rounded-lg text-xs focus:outline-none"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
          </div>
          <div className="overflow-y-auto space-y-1 pr-1">
            {coinciden.map(f => {
              const activa = f.user_id === actual.user_id
              return (
                <button key={f.user_id} onClick={() => setIndice(enviados.indexOf(f))}
                  className="w-full text-left rounded-lg px-3 py-2 transition-colors"
                  style={activa
                    ? { background: 'var(--primary)', color: '#fff' }
                    : { background: 'transparent', color: 'var(--text)' }}>
                  <p className="text-xs font-bold truncate">{f.nombre ?? 'Sin nombre'}</p>
                  <p className="text-[10px] truncate" style={{ opacity: activa ? 0.85 : 0.6 }}>{f.area ?? '—'} · {f.cargo ?? '—'}</p>
                </button>
              )
            })}
            {!coinciden.length && <p className="text-xs p-2" style={{ color: 'var(--text-faint)' }}>Ninguna respuesta coincide.</p>}
          </div>
        </div>

        {/* La respuesta, como formulario */}
        <div className="terra-card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
              Respuesta {pos + 1} de {enviados.length}
            </p>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setIndice(Math.max(0, pos - 1))} disabled={pos === 0}
                className="p-2 rounded-lg disabled:opacity-30" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
                aria-label="Respuesta anterior"><ChevronLeft size={14} /></button>
              <button onClick={() => setIndice(Math.min(enviados.length - 1, pos + 1))} disabled={pos === enviados.length - 1}
                className="p-2 rounded-lg disabled:opacity-30" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
                aria-label="Respuesta siguiente"><ChevronRight size={14} /></button>
            </div>
          </div>

          <div className="mb-5 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
            <p className="text-lg font-bold" style={{ color: 'var(--text)' }}>{actual.nombre ?? 'Sin nombre'}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Cédula {actual.cedula ?? '—'} · {actual.area ?? '—'} · {actual.cargo ?? '—'} · {actual.centro_trabajo ?? '—'}
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>Enviado el {fecha}</p>
          </div>

          <div className="space-y-4">
            {r.map(x => (
              <div key={x.n}>
                <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>{x.n}. {x.pregunta}</p>
                <div className="rounded-lg px-3 py-2.5 text-sm whitespace-pre-wrap break-words"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)',
                    color: x.respuesta === '—' ? 'var(--text-faint)' : 'var(--text)' }}>
                  {x.respuesta}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
