'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import {
  FileText, Plus, Loader2, MapPin, Calendar, ChevronDown, Lock, HelpCircle,
} from 'lucide-react'
import { TarjetaHSE } from '@/components/TarjetaHSE'
import { ESTADOS, TIPOS_REPORTE, type ReporteHSE, type EstadoReporte } from '@/lib/reportes-hse'
import { PASOS, type SeguimientoReporte } from '@/lib/seguimiento-reporte'

/**
 * Cuando SST le devuelve el reporte porque falta un dato.
 *
 * Él puede responder aquí mismo, sin volver a llenar la tarjeta entera: lo que
 * escribió el día del hecho queda tal cual y la aclaración se suma. Al
 * responder, el reporte vuelve solo a la bandeja de SST.
 */
function Aclarar({ id, falta, onListo }: { id: string; falta?: string | null; onListo: () => void }) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function responder() {
    setEnviando(true); setError(null)
    try {
      const r = await fetch('/api/reportes-hse', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ampliacion: texto.trim() }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'No se pudo enviar')
      setTexto(''); onListo()
    } catch (e: any) { setError(e.message) }
    setEnviando(false)
  }

  return (
    <div className="p-3 rounded-xl"
      style={{ background: 'rgba(236,72,153,0.07)', border: '1px solid rgba(236,72,153,0.35)' }}>
      <p className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#EC4899' }}>
        <HelpCircle size={14} /> Necesitamos que nos cuente un poco más
      </p>
      {falta && (
        <p className="text-sm mt-1.5 p-2 rounded-lg whitespace-pre-wrap"
          style={{ background: 'var(--bg-surface)', color: 'var(--text)' }}>
          {falta}
        </p>
      )}
      <textarea rows={3} value={texto} onChange={e => setTexto(e.target.value)}
        placeholder="Escriba aquí lo que le preguntan"
        className="w-full mt-2 px-3 py-2 rounded-xl text-sm resize-none"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
      {error && <p className="text-xs mt-1 font-bold" style={{ color: '#EF4444' }}>{error}</p>}
      <button onClick={responder} disabled={enviando || !texto.trim()}
        className="mt-2 px-3.5 py-2 rounded-lg text-xs font-bold disabled:opacity-50"
        style={{ background: '#EC4899', color: '#fff' }}>
        {enviando ? 'Enviando…' : 'Responder y reenviar'}
      </button>
    </div>
  )
}

/** Lo que el trabajador quiere saber: en qué va lo que reportó. */
function Avance({ s }: { s?: SeguimientoReporte | null }) {
  if (!s) return null
  if (s.paso === 'devuelto') return null
  const actual = PASOS.findIndex(p => p.id === s.paso)
  return (
    <div className="p-3 rounded-xl" style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.22)' }}>
      <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>{s.titulo}</p>
      <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>{s.detalle}</p>

      {/* Los pasos, para que se vea cuánto falta y no solo dónde está. */}
      <div className="flex items-center gap-1 mt-3">
        {PASOS.map((p, i) => (
          <div key={p.id} className="flex-1">
            <div className="h-1.5 rounded-full"
              style={{ background: i <= actual ? '#10B981' : 'var(--border)' }} />
            <p className="text-[9px] mt-1 leading-tight"
              style={{ color: i <= actual ? '#10B981' : 'var(--text-faint)', fontWeight: i === actual ? 700 : 400 }}>
              {p.label}
            </p>
          </div>
        ))}
      </div>

      {s.que_se_hizo && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
            Qué se hizo
          </p>
          <p className="text-xs whitespace-pre-wrap" style={{ color: 'var(--text)' }}>{s.que_se_hizo}</p>
        </div>
      )}
      {s.numero && (
        <p className="text-[10px] mt-2" style={{ color: 'var(--text-faint)' }}>
          Quedó registrado en la Matriz de Mejoras como {s.numero}.
        </p>
      )}
    </div>
  )
}

const COLOR_TIPO = Object.fromEntries(TIPOS_REPORTE.map(t => [t.id, t.color]))
const ICONO_TIPO = Object.fromEntries(TIPOS_REPORTE.map(t => [t.id, t.icono]))

const fechaCorta = (s?: string | null) =>
  s ? new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('es-CO') : null

export default function RePortalPage() {
  const [reportes, setReportes] = useState<ReporteHSE[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState<string | null>(null)

  const cargar = useCallback(() => {
    fetch('/api/reportes-hse').then(r => r.json())
      .then(d => setReportes(d.reportes ?? []))
      .catch(() => {})
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => { cargar() }, [cargar])

  return (
    <div className="max-w-3xl mx-auto p-4 pb-24">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-5">
        <div>
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            RePortal
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
            Reporte lo que vea. Un acto inseguro, una condición peligrosa o una idea para mejorar.
          </p>
        </div>
        <Link href="/dashboard/reportal/nuevo" className="terra-btn flex items-center gap-1.5 font-bold"
          style={{ padding: '12px 20px', fontSize: 14 }}>
          <Plus size={16} /> Nuevo reporte
        </Link>
      </div>

      <p className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-faint)' }}>
        Mis reportes
      </p>

      {cargando && (
        <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin" style={{ color: 'var(--primary)' }} /></div>
      )}

      {!cargando && !reportes.length && (
        <div className="terra-card p-10 flex flex-col items-center text-center gap-3">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(6,182,212,0.12)', color: '#06B6D4' }}>
            <FileText size={24} />
          </div>
          <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>Todavía no ha hecho reportes</p>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-dim)', maxWidth: 380 }}>
            Cuando reporte algo, aquí verá el número de su reporte y en qué va.
          </p>
        </div>
      )}

      <div className="space-y-2.5">
        {reportes.map(r => {
          const estado = ESTADOS[(r.estado ?? 'nuevo') as EstadoReporte] ?? ESTADOS.nuevo
          const expandido = abierto === r.id
          return (
            <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="terra-card overflow-hidden">
              <button onClick={() => setAbierto(expandido ? null : r.id!)} className="w-full text-left p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold" style={{ color: 'var(--primary)' }}>{r.codigo}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg"
                        style={{ background: `${estado.color}1F`, color: estado.color }}>
                        {(r as any).seguimiento?.titulo ?? estado.paraTrabajador}
                      </span>
                    </div>
                    <p className="text-sm mt-1.5 line-clamp-2" style={{ color: 'var(--text)' }}>{r.descripcion}</p>
                    <div className="flex items-center gap-3 mt-1.5 flex-wrap text-[11px]" style={{ color: 'var(--text-faint)' }}>
                      <span className="flex items-center gap-1"><Calendar size={10} />
                        {r.fecha_reporte ? new Date(r.fecha_reporte + 'T12:00:00').toLocaleDateString('es-CO') : '—'}</span>
                      {r.lugar && <span className="flex items-center gap-1"><MapPin size={10} />{r.lugar}</span>}
                    </div>
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {(r.tipos ?? []).map(t => (
                        <span key={t} className="text-[10px] font-semibold px-2 py-0.5 rounded-lg"
                          style={{ background: `${COLOR_TIPO[t] ?? '#64748B'}18`, color: COLOR_TIPO[t] ?? '#64748B' }}>
                          {ICONO_TIPO[t] ?? ''} {t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ChevronDown size={16} className="flex-shrink-0 mt-1 transition-transform"
                    style={{ color: 'var(--text-faint)', transform: expandido ? 'rotate(180deg)' : undefined }} />
                </div>
              </button>

              {expandido && (
                <div className="px-4 pb-4" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  {/* La misma tarjeta que ve SST, para que no haya dos versiones. */}
                  <TarjetaHSE r={r} />

                  <div className="mt-3 space-y-3">
                    {(r as any).seguimiento?.paso === 'devuelto' && r.id && (
                      <Aclarar id={r.id} falta={(r as any).seguimiento?.falta} onListo={cargar} />
                    )}
                    <Avance s={(r as any).seguimiento} />
                  </div>

                  <div className="mt-3 p-3 rounded-xl" style={{ background: 'rgba(148,163,184,0.08)', border: '1px dashed var(--border)' }}>
                    <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-faint)' }}>
                      <Lock size={10} /> El detalle
                    </p>
                    {/* Todo lo que registre SST se le muestra al trabajador, no solo una parte. */}
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                      {([
                        ['A cargo de', (r as any).seguimiento?.responsable ?? r.responsable_nombre],
                        ['N.º en Matriz de Mejoras', (r as any).seguimiento?.numero ?? (r as any).matriz_numero ?? r.matriz_mejoras_num],
                        ['Fecha comprometida', fechaCorta((r as any).seguimiento?.fecha_compromiso)],
                        ['Fecha de cierre', fechaCorta((r as any).seguimiento?.fecha_cierre ?? r.fecha_cierre)],
                      ] as [string, string | null | undefined][]).map(([k, v]) => (
                        <div key={k}>
                          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{k}</p>
                          <p className="text-xs font-semibold" style={{ color: v ? 'var(--text)' : 'var(--text-faint)' }}>{v || 'Sin registrar'}</p>
                        </div>
                      ))}
                    </div>

                    {([
                      ['Observaciones de SST', r.observaciones_sst],
                      ['Acción o intervención realizada', r.accion_intervencion],
                      ['Observaciones de cierre', r.observaciones_cierre],
                    ] as [string, string | null | undefined][]).filter(([, v]) => !!v).map(([k, v]) => (
                      <div key={k} className="mt-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{k}</p>
                        <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--text)' }}>{v}</p>
                      </div>
                    ))}

                    {!(r as any).seguimiento?.numero && !r.responsable_nombre && !r.observaciones_sst && (
                      <p className="text-xs mt-2" style={{ color: 'var(--text-dim)' }}>
                        Cuando SST lo reciba y lo registre como mejora, aquí aparecerá quién lo ejecuta
                        y para cuándo quedó.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
