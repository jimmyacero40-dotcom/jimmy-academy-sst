'use client'

import { useEffect, useState } from 'react'
import { Eye, FileText, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react'
import { CATEGORIAS, INTERVENCIONES, PUNTAJE_MAXIMO, nivelDe, type ObservacionOBC } from '@/lib/obc'
import { exportarOBCPDF } from '@/lib/obc-pdf'

/**
 * Enfoque seguro: la observación de comportamiento de cada trabajador. Muestra
 * cómo le fue en la tarea, qué hizo bien y qué aspectos debe mejorar. No tiene
 * carácter sancionatorio: es para que sepa qué cambiar.
 */

type Observacion = ObservacionOBC & { id: string; created_at: string }

const COLOR_NIVEL: Record<string, string> = { adecuado: '#10B981', oportunidad: '#F59E0B', intervencion: '#EF4444' }

const TEXTO_PUNTAJE: Record<number, string> = {
  2: 'Cumple: comportamiento seguro',
  1: 'Parcial: desviaciones menores',
  0: 'No cumple: comportamiento inseguro',
}

export default function EnfoqueSeguroPage() {
  const [datos, setDatos] = useState<Observacion[] | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [descargando, setDescargando] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/enfoque-seguro', { cache: 'no-store' })
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) { setAviso(d.error ?? 'No se pudo cargar'); setDatos([]); return }
        setDatos(d.observaciones ?? [])
      })
      .catch(() => { setAviso('No se pudo cargar'); setDatos([]) })
  }, [])

  async function descargar(o: Observacion) {
    setDescargando(o.id)
    try { await exportarOBCPDF(o) } catch { setAviso('No se pudo generar la hoja') } finally { setDescargando(null) }
  }

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <div>
        <h1 className="text-xl font-black flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <Eye size={18} /> Enfoque seguro
        </h1>
        <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
          Cómo le fue en la observación de su tarea, qué hizo bien y qué aspectos debe mejorar.
          Es para mejorar: no tiene carácter sancionatorio.
        </p>
      </div>

      {aviso && (
        <div className="rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid #EF4444', color: 'var(--text)' }}>
          {aviso}
        </div>
      )}

      {datos === null ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-faint)' }}>
          <Loader2 size={14} className="animate-spin" /> Cargando…
        </div>
      ) : datos.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
          Todavía no tiene observaciones de comportamiento registradas.
        </p>
      ) : datos.map(o => {
        const nivel = o.total !== null ? nivelDe(o.total) : null
        const mejorar = CATEGORIAS
          .map((c, i) => ({ nombre: c.nombre, aspectos: c.aspectos, puntaje: o.puntajes[i], nota: o.observaciones[i] ?? '', i }))
          .filter(c => c.puntaje !== null && c.puntaje < 2)
        const bien = CATEGORIAS
          .map((c, i) => ({ nombre: c.nombre, puntaje: o.puntajes[i] }))
          .filter(c => c.puntaje === 2)
        const intervenciones = INTERVENCIONES.filter(it => o.intervenciones.includes(it.id)).map(it => it.nombre)

        return (
          <section key={o.id} className="rounded-2xl p-4 flex flex-col gap-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: 'var(--text-faint)' }}>{o.consecutivo}</div>
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  {o.fecha.slice(0, 10).split('-').reverse().join('/')}{o.hora ? ` · ${o.hora}` : ''}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
                  Observó: {o.observador_nombre}{o.observador_cargo ? ` (${o.observador_cargo})` : ''}
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{o.descripcion_actividad}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {nivel && o.total !== null && (
                  <>
                    <span className="text-2xl font-black" style={{ color: 'var(--text)' }}>{o.total}<span className="text-sm font-bold"> de {PUNTAJE_MAXIMO}</span></span>
                    <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: COLOR_NIVEL[nivel.id] }}>{nivel.nombre}</span>
                  </>
                )}
                <button type="button" onClick={() => descargar(o)} disabled={descargando === o.id}
                  className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
                  style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                  {descargando === o.id ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
                  Bajar la hoja (PDF)
                </button>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-black uppercase tracking-wider mb-2 flex items-center gap-1" style={{ color: 'var(--text)' }}>
                <AlertTriangle size={13} style={{ color: '#F59E0B' }} /> Aspectos que debe mejorar
              </h2>
              {mejorar.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ninguno: en esta observación todas las categorías quedaron en cumple.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {mejorar.map(c => (
                    <div key={c.nombre} className="rounded-xl p-3" style={{ border: '1px solid var(--border)' }}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>{c.nombre}</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: c.puntaje === 0 ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)', color: c.puntaje === 0 ? '#EF4444' : '#F59E0B' }}>
                          {TEXTO_PUNTAJE[c.puntaje as number]}
                        </span>
                      </div>
                      <ul className="text-[11px] mt-1 list-disc pl-4" style={{ color: 'var(--text-faint)' }}>
                        {c.aspectos.map(a => <li key={a}>{a}</li>)}
                      </ul>
                      {c.nota && <p className="text-xs mt-2" style={{ color: 'var(--text)' }}><span className="font-bold">Lo observado: </span>{c.nota}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {bien.length > 0 && (
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider mb-1 flex items-center gap-1" style={{ color: 'var(--text)' }}>
                  <CheckCircle2 size={13} style={{ color: '#10B981' }} /> Lo que hizo bien
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{bien.map(b => b.nombre).join(' · ')}</p>
              </div>
            )}

            {(intervenciones.length > 0 || o.mensaje_clave || o.respuesta_compromiso) && (
              <div className="rounded-xl p-3 flex flex-col gap-1" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                {intervenciones.length > 0 && <p className="text-xs"><span className="font-bold">Intervención: </span>{intervenciones.join(', ')}</p>}
                {o.mensaje_clave && <p className="text-xs"><span className="font-bold">Mensaje clave: </span>{o.mensaje_clave}</p>}
                {o.respuesta_compromiso && <p className="text-xs"><span className="font-bold">Su compromiso: </span>{o.respuesta_compromiso}</p>}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
