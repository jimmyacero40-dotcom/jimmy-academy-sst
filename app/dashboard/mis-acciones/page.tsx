'use client'

/**
 * Mis acciones: lo que esta cuenta tiene que ejecutar.
 *
 * Es la única pantalla del responsable —mantenimiento, el jefe de campo,
 * gerencia—. Sale de la Matriz de Mejoras, que es donde se gestiona todo:
 * así le llega lo que nació de un reporte y también lo de una inspección o una
 * auditoría, que antes no le aparecía por ninguna parte.
 *
 * Quien ejecuta no cierra: escribe qué hizo y SST verifica. Quedan dos
 * nombres y dos fechas, que es lo que pide una auditoría.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Wrench, Loader2, CheckCircle, Clock, MapPin, Calendar, AlertTriangle, Send,
} from 'lucide-react'

interface Accion {
  numero: string
  fecha: string | null
  zona: string | null
  descripcion: string | null
  origen: string | null
  tipo_accion: string | null
  propuesta: string | null
  prioridad: string | null
  responsable: string | null
  fecha_solicitud: string | null
  fecha_compromiso: string | null
  fecha_ejecucion: string | null
  evidencia_cierre: string | null
  estado: string | null
  observaciones: string | null
  movido_at: string | null
  reportes: string[]
}

function dia(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(String(iso).length <= 10 ? String(iso) + 'T12:00:00' : String(iso))
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
}

const hoy = () => new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10)

export default function MisAccionesPage() {
  const [acciones, setAcciones] = useState<Accion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [filtro, setFiltro] = useState<'pendientes' | 'todas'>('pendientes')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/mis-acciones')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setAcciones(d.acciones ?? [])
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const porHacer = useMemo(() => acciones.filter(a => a.estado === 'ABIERTA'), [acciones])
  const enCurso = useMemo(() => acciones.filter(a => a.estado === 'EN PROCESO'), [acciones])
  const cerradas = useMemo(() => acciones.filter(a => a.estado === 'CERRADA'), [acciones])
  const vencidas = useMemo(
    () => acciones.filter(a => a.estado !== 'CERRADA' && a.fecha_compromiso && a.fecha_compromiso < hoy()),
    [acciones])

  const visibles = filtro === 'pendientes' ? [...porHacer, ...enCurso] : acciones

  async function registrar(a: Accion) {
    if (!texto.trim()) return
    setGuardando(true); setError(null)
    try {
      const r = await fetch('/api/mis-acciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero: a.numero, ejecucion_descripcion: texto }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo guardar')
      setAbierta(null); setTexto('')
      await cargar()
    } catch (e: any) { setError(e.message) }
    setGuardando(false)
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.25)' }}>
          <Wrench size={18} style={{ color: '#6366F1' }} />
        </div>
        <div>
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Mis acciones
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Lo que le asignaron en la Matriz de Mejoras. Escriba qué hizo; SST lo verifica y lo cierra.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { n: porHacer.length, t: 'Por hacer', c: '#F59E0B' },
          { n: enCurso.length, t: 'En ejecución, esperando verificación', c: '#6366F1' },
          { n: cerradas.length, t: 'Cerradas por SST', c: '#10B981' },
        ].map(x => (
          <div key={x.t} className="terra-card p-3">
            <p className="text-2xl font-black tabular-nums leading-none" style={{ color: x.c }}>{x.n}</p>
            <p className="text-[11px] font-bold mt-1.5 leading-tight" style={{ color: 'var(--text-dim)' }}>{x.t}</p>
          </div>
        ))}
      </div>

      {vencidas.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', color: '#DC2626' }}>
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />
          <span>
            <strong>{vencidas.length} {vencidas.length === 1 ? 'acción se pasó' : 'acciones se pasaron'} de la fecha comprometida.</strong>{' '}
            {vencidas.map(v => v.numero).join(', ')}
          </span>
        </div>
      )}

      <div className="flex gap-1 p-1 rounded-xl w-fit" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        {([['pendientes', 'Lo que falta'], ['todas', 'Todas']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFiltro(k)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: filtro === k ? 'var(--primary)' : 'transparent', color: filtro === k ? '#fff' : 'var(--text-dim)' }}>
            {l}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#EF4444' }}>
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {cargando ? (
        <div className="flex justify-center py-16">
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--primary)' }} />
        </div>
      ) : visibles.length === 0 ? (
        <div className="terra-card p-12 text-center">
          <CheckCircle size={30} className="mx-auto mb-3" style={{ color: '#10B981' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>No tiene acciones pendientes</p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
            Cuando SST le asigne una mejora, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibles.map(a => {
            const cerrada = a.estado === 'CERRADA'
            const enProceso = a.estado === 'EN PROCESO'
            const vencida = !cerrada && a.fecha_compromiso && a.fecha_compromiso < hoy()
            const color = cerrada ? '#10B981' : enProceso ? '#6366F1' : vencida ? '#DC2626' : '#F59E0B'
            return (
              <div key={a.numero} className="terra-card overflow-hidden" style={{ borderLeft: `3px solid ${color}` }}>
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-black tabular-nums" style={{ color: 'var(--text-faint)' }}>
                          {a.numero}
                        </span>
                        {a.prioridad && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                            {a.prioridad}
                          </span>
                        )}
                        {a.reportes.map(c => (
                          <span key={c} className="text-[10px] px-2 py-0.5 rounded-full"
                            style={{ background: 'rgba(14,165,233,0.1)', color: '#0EA5E9' }}>
                            lo reportó {c}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm font-bold mt-1.5" style={{ color: 'var(--text)' }}>
                        {a.descripcion || 'Sin descripción'}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5">
                        {a.zona && (
                          <span className="text-[11px] flex items-center gap-1" style={{ color: 'var(--text-dim)' }}>
                            <MapPin size={11} /> {a.zona}
                          </span>
                        )}
                        <span className="text-[11px] flex items-center gap-1" style={{ color: 'var(--text-dim)' }}>
                          <Calendar size={11} /> Detectado el {dia(a.fecha)}
                        </span>
                        {a.fecha_compromiso && (
                          <span className="text-[11px] flex items-center gap-1"
                            style={{ color: vencida ? '#DC2626' : 'var(--text-dim)' }}>
                            <Clock size={11} /> Para el {dia(a.fecha_compromiso)}
                            {vencida ? ' · vencida' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-black px-2 py-1 rounded-full flex-shrink-0"
                      style={{ background: `${color}1A`, color }}>
                      {cerrada ? 'CERRADA' : enProceso ? 'EN EJECUCIÓN' : 'POR HACER'}
                    </span>
                  </div>

                  {a.propuesta && (
                    <div className="rounded-xl px-3 py-2.5" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                      <p className="text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: 'var(--text-faint)' }}>
                        Lo que hay que hacer
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text)' }}>{a.propuesta}</p>
                    </div>
                  )}

                  {a.observaciones && (
                    <div className="rounded-xl px-3 py-2.5" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)' }}>
                      <p className="text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: '#6366F1' }}>
                        Lo que se ha hecho
                      </p>
                      <p className="text-xs whitespace-pre-wrap" style={{ color: 'var(--text)' }}>{a.observaciones}</p>
                    </div>
                  )}

                  {cerrada && a.evidencia_cierre && (
                    <div className="rounded-xl px-3 py-2.5" style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
                      <p className="text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: '#10B981' }}>
                        Cierre de SST · {dia(a.fecha_ejecucion)}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text)' }}>{a.evidencia_cierre}</p>
                    </div>
                  )}

                  {!cerrada && (
                    abierta === a.numero ? (
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>
                          ¿Qué se hizo? Escríbalo como quedará en el soporte
                        </label>
                        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4} autoFocus
                          placeholder="Ej.: Se cambió la guarda del motor 3 y se verificó su ajuste."
                          className="w-full rounded-xl px-3 py-2.5 text-sm"
                          style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                        <div className="flex gap-2">
                          <button onClick={() => { setAbierta(null); setTexto('') }}
                            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
                            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                            Cancelar
                          </button>
                          <button onClick={() => registrar(a)} disabled={guardando || !texto.trim()}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
                            style={{ background: '#6366F1', color: '#fff' }}>
                            {guardando ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                            Registrar lo hecho
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => { setAbierta(a.numero); setTexto('') }}
                        className="w-full py-2.5 rounded-xl text-sm font-bold"
                        style={enProceso
                          ? { border: '1px solid var(--border)', color: 'var(--text-dim)' }
                          : { background: '#6366F1', color: '#fff' }}>
                        {enProceso ? 'Agregar otro avance' : 'Registrar lo que hice'}
                      </button>
                    )
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
