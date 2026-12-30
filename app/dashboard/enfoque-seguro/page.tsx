'use client'

/**
 * Enfoque seguro: la observación de comportamiento del propio trabajador. Le
 * muestra cómo le fue en su tarea, qué hizo bien y qué aspectos debe mejorar, y
 * le pide firmar para confirmar que la conoce. Es para mejorar: no tiene carácter
 * sancionatorio. La hoja en PDF no se descarga aquí: es un documento de SST.
 */

import { useEffect, useState, useCallback } from 'react'
import { Eye, Loader2, CheckCircle2, AlertTriangle, ClipboardCheck, MessageSquareText, PenLine } from 'lucide-react'
import SignaturePad from '@/components/SignaturePad'
import { CATEGORIAS, INTERVENCIONES, PUNTAJE_MAXIMO, nivelDe, type ObservacionOBC } from '@/lib/obc'

type Observacion = ObservacionOBC & { id: string; created_at: string; firmada_at: string | null; firmada_nombre: string | null }
type Datos = { observaciones: Observacion[]; firma_registrada: string | null }

const COLOR_NIVEL = {
  adecuado: '#10B981',
  oportunidad: '#F59E0B',
  intervencion: '#EF4444',
} as const

const COLOR_PUNTAJE: Record<number, string> = { 2: '#10B981', 1: '#F59E0B', 0: '#EF4444' }
const ETIQUETA_PUNTAJE: Record<number, string> = { 2: 'Cumple', 1: 'Parcial', 0: 'No cumple' }

function fechaLarga(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!a || !m || !d) return iso
  return new Date(a, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function Pastilla({ texto, color }: { texto: string; color: string }) {
  return (
    <span className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}>
      {texto}
    </span>
  )
}

function Encabezado({ titulo, icono }: { titulo: string; icono: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'var(--text-dim)' }}>
      {icono}{titulo}
    </h2>
  )
}

/** La firma del trabajador: primero confirma que leyó, después firma. */
function BloqueFirma({ obs, firmaRegistrada, onFirmada }: {
  obs: Observacion; firmaRegistrada: string | null; onFirmada: () => void
}) {
  const [confirmo, setConfirmo] = useState(false)
  const [dibujando, setDibujando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function firmar(firma: string | null, usarRegistrada: boolean) {
    setError(null); setEnviando(true)
    const r = await fetch('/api/enfoque-seguro/firmar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: obs.id, confirmo: true, firma, usarRegistrada }),
    })
    const d = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo firmar. Intente de nuevo.'); return }
    onFirmada()
  }

  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--bg)', border: '1px solid rgba(245,158,11,0.55)' }}>
      <div className="flex items-center gap-2">
        <PenLine size={14} style={{ color: '#F59E0B' }} />
        <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>Firme para confirmar que la conoce</span>
      </div>
      <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: 'var(--text)' }}>
        <input type="checkbox" checked={confirmo} onChange={e => setConfirmo(e.target.checked)} className="mt-0.5" />
        <span>Leí lo observado y lo que debo mejorar.</span>
      </label>

      {confirmo && (enviando ? (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}>
          <Loader2 size={14} className="animate-spin" /> Guardando su firma…
        </div>
      ) : firmaRegistrada && !dibujando ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Firme con la firma que tiene registrada en su perfil:</p>
          <img src={firmaRegistrada} alt="Su firma registrada" className="h-14 rounded-lg bg-white p-2 self-start" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => firmar(null, true)} className="terra-btn px-4 py-2 text-sm">Firmar con mi firma registrada</button>
            <button type="button" onClick={() => setDibujando(true)} className="px-4 py-2 rounded-lg text-sm font-semibold"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Dibujar otra firma</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            {firmaRegistrada ? 'Dibuje la firma y pulse guardar.' : 'Todavía no tiene una firma registrada: dibuje su firma y pulse guardar.'}
          </p>
          <SignaturePad onSave={f => firmar(f, false)} />
        </div>
      ))}

      {error && <p className="text-xs flex items-center gap-1" style={{ color: '#EF4444' }}><AlertTriangle size={13} /> {error}</p>}
    </div>
  )
}

export default function EnfoqueSeguroPage() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(() => {
    fetch('/api/enfoque-seguro', { cache: 'no-store' })
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) { setAviso(d.error ?? 'No se pudo cargar'); setDatos({ observaciones: [], firma_registrada: null }); return }
        setDatos({ observaciones: d.observaciones ?? [], firma_registrada: d.firma_registrada ?? null })
      })
      .catch(() => { setAviso('No se pudo cargar'); setDatos({ observaciones: [], firma_registrada: null }) })
  }, [])

  useEffect(() => { cargar() }, [cargar])

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(59,130,246,0.1)' }}>
          <Eye size={20} style={{ color: 'var(--primary)' }} />
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Enfoque seguro</h1>
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            Cómo le fue en la observación de su tarea, qué hizo bien y qué debe mejorar. Es para mejorar: no tiene carácter sancionatorio.
          </p>
        </div>
      </div>

      {aviso && (
        <div className="rounded-xl px-4 py-3 text-sm mb-4" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.4)', color: 'var(--text)' }}>
          {aviso}
        </div>
      )}

      {datos === null ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-dim)' }}>
          <Loader2 size={14} className="animate-spin" /> Cargando sus observaciones…
        </div>
      ) : datos.observaciones.length === 0 ? (
        <div className="rounded-2xl p-8 flex flex-col items-center text-center gap-2" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-1" style={{ background: 'var(--bg)' }}>
            <ClipboardCheck size={22} style={{ color: 'var(--text-faint)' }} />
          </div>
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Todavía no tiene observaciones registradas</p>
          <p className="text-xs max-w-sm" style={{ color: 'var(--text-dim)' }}>
            Cuando el área de SST observe su forma de trabajar, aquí aparecerá el resultado y lo que puede mejorar.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {datos.observaciones.map(o => {
            const nivel = o.total !== null ? nivelDe(o.total) : null
            const color = nivel ? COLOR_NIVEL[nivel.id] : 'var(--text-dim)'
            const mejorar = CATEGORIAS
              .map((c, i) => ({ nombre: c.nombre, aspectos: c.aspectos, puntaje: o.puntajes[i], nota: o.observaciones[i] ?? '' }))
              .filter(c => c.puntaje !== null && c.puntaje < 2)
            const bien = CATEGORIAS
              .map((c, i) => ({ nombre: c.nombre, puntaje: o.puntajes[i] }))
              .filter(c => c.puntaje === 2)
            const intervenciones = INTERVENCIONES.filter(it => o.intervenciones.includes(it.id)).map(it => it.nombre)
            const hayCierre = intervenciones.length > 0 || o.mensaje_clave || o.respuesta_compromiso

            return (
              <article key={o.id} className="rounded-2xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                {/* Resumen: lo primero que se lee */}
                <header className="flex flex-wrap items-center justify-between gap-4 p-5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono font-bold" style={{ color: 'var(--text-faint)' }}>{o.consecutivo}</p>
                    <p className="text-base font-bold mt-0.5" style={{ color: 'var(--text)' }}>{fechaLarga(o.fecha)}{o.hora ? ` · ${o.hora}` : ''}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
                      Observó: {o.observador_nombre}{o.observador_cargo ? `, ${o.observador_cargo}` : ''}
                    </p>
                  </div>

                  {nivel && o.total !== null && (
                    <div className="text-right">
                      <p className="text-3xl font-black leading-none" style={{ color }}>
                        {o.total}<span className="text-sm font-bold" style={{ color: 'var(--text-dim)' }}> / {PUNTAJE_MAXIMO}</span>
                      </p>
                      <div className="mt-2 flex justify-end">
                        <Pastilla texto={nivel.nombre} color={color} />
                      </div>
                    </div>
                  )}
                </header>

                <div className="p-5 flex flex-col gap-5">
                  {/* Las seis categorías, una a una, con su puntaje */}
                  <div>
                    <Encabezado titulo="Lo observado en cada categoría" icono={<ClipboardCheck size={13} />} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {CATEGORIAS.map((c, i) => {
                        const p = o.puntajes[i]
                        const pc = p !== null ? COLOR_PUNTAJE[p] : 'var(--text-faint)'
                        return (
                          <div key={c.nombre} className="rounded-xl px-3 py-2.5 flex items-center justify-between gap-3"
                            style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                            <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>{c.nombre}</span>
                            {p !== null
                              ? <Pastilla texto={`${p} · ${ETIQUETA_PUNTAJE[p]}`} color={pc} />
                              : <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Sin calificar</span>}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Lo que debe mejorar: lo más importante para él */}
                  <div>
                    <Encabezado titulo="Aspectos que debe mejorar" icono={<AlertTriangle size={13} style={{ color: '#F59E0B' }} />} />
                    {mejorar.length === 0 ? (
                      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
                        En esta observación todas las categorías quedaron en «Cumple». Siga así.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {mejorar.map(c => {
                          const pc = COLOR_PUNTAJE[c.puntaje as number]
                          return (
                            <div key={c.nombre} className="rounded-xl p-4" style={{ background: 'var(--bg)', border: `1px solid ${pc}55` }}>
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>{c.nombre}</span>
                                <Pastilla texto={ETIQUETA_PUNTAJE[c.puntaje as number]} color={pc} />
                              </div>
                              {c.nota && (
                                <p className="text-xs mb-2" style={{ color: 'var(--text)' }}>
                                  <span className="font-bold">Lo que se observó: </span>{c.nota}
                                </p>
                              )}
                              <p className="text-[11px] font-semibold mb-1" style={{ color: 'var(--text-faint)' }}>Para cumplir, tenga en cuenta:</p>
                              <ul className="text-xs list-disc pl-4 space-y-0.5" style={{ color: 'var(--text-dim)' }}>
                                {c.aspectos.map(a => <li key={a}>{a}</li>)}
                              </ul>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Lo que hizo bien */}
                  {bien.length > 0 && (
                    <div>
                      <Encabezado titulo="Lo que hizo bien" icono={<CheckCircle2 size={13} style={{ color: '#10B981' }} />} />
                      <div className="flex flex-wrap gap-2">
                        {bien.map(b => <Pastilla key={b.nombre} texto={b.nombre} color="#10B981" />)}
                      </div>
                    </div>
                  )}

                  {/* Intervención, mensaje y compromiso */}
                  {hayCierre && (
                    <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                      <Encabezado titulo="Seguimiento" icono={<MessageSquareText size={13} />} />
                      {intervenciones.length > 0 && (
                        <p className="text-xs"><span className="font-bold" style={{ color: 'var(--text)' }}>Intervención: </span><span style={{ color: 'var(--text-dim)' }}>{intervenciones.join(', ')}</span></p>
                      )}
                      {o.mensaje_clave && (
                        <p className="text-xs"><span className="font-bold" style={{ color: 'var(--text)' }}>Mensaje clave: </span><span style={{ color: 'var(--text-dim)' }}>{o.mensaje_clave}</span></p>
                      )}
                      {o.respuesta_compromiso && (
                        <p className="text-xs"><span className="font-bold" style={{ color: 'var(--text)' }}>Su compromiso: </span><span style={{ color: 'var(--text-dim)' }}>{o.respuesta_compromiso}</span></p>
                      )}
                    </div>
                  )}

                  {/* Su firma: queda registrada con fecha, para demostrar que la conoció */}
                  <div>
                    <Encabezado titulo="Su firma" icono={<PenLine size={13} />} />
                    {o.firmada_at ? (
                      <p className="text-xs flex items-center gap-1" style={{ color: '#10B981' }}>
                        <CheckCircle2 size={13} /> Firmada por {o.firmada_nombre ?? 'usted'} el {fechaHora(o.firmada_at)}
                      </p>
                    ) : (
                      <BloqueFirma obs={o} firmaRegistrada={datos.firma_registrada} onFirmada={cargar} />
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
