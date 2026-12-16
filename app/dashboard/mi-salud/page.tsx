'use client'

/**
 * Mi Salud: lo que el trabajador necesita de su salud ocupacional.
 *
 * Las recomendaciones que SST le publicó llegan aquí como tarjetas, no como
 * PDF: las lee en pantalla y, si está de acuerdo, las firma con su trazo.
 * Las citas las registra él con sus propias palabras, para que SST pueda
 * seguir si asistió.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { HeartPulse, Loader2, AlertTriangle, CheckCircle2, CalendarPlus, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import SignaturePad from '@/components/SignaturePad'
import {
  TIPOS_EXAMEN, CONCEPTOS, TIPOS_RECOMENDACION, ESTADOS_RECOMENDACION, ESTADOS_CITA, VIGENCIA,
  vigencia, fmtFecha, fmtFechaHora, BLOQUES_CARGO, ETIQUETA_EXAMEN_CARGO,
} from '@/lib/salud'

interface Examen {
  id: string; tipo: string; nombre: string; estado: string
  fecha_realizado: string | null; vence: string | null; concepto: string | null; observacion: string | null
}
interface Recomendacion {
  id: string; tipo: string; texto: string; fecha_emision: string; fecha_limite: string | null
  estado: string; publicada_at: string | null; firmada_at: string | null; firmada_nombre: string | null
  cumplida_at: string | null; examen_id: string | null
}
interface Cita {
  id: string; recomendacion_id: string | null; fecha: string; hora: string | null
  lugar: string | null; motivo: string; estado: string
}
interface Datos {
  examenes: Examen[]; recomendaciones: Recomendacion[]; citas: Cita[]
  cargo: { id: string; nombre: string; periodicidad_meses: number; examenes: { bloque: string; examen: string }[] } | null
  cargos: { id: string; nombre: string }[]
}

const CAMPO = 'terra-input w-full py-2 text-sm'

function Pastilla({ texto, color }: { texto: string; color: string }) {
  return (
    <span className="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}>
      {texto}
    </span>
  )
}

function Seccion({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-sm font-bold mb-1" style={{ color: 'var(--text)' }}>{titulo}</h2>
      {ayuda && <p className="text-xs mb-3" style={{ color: 'var(--text-dim)' }}>{ayuda}</p>}
      {children}
    </section>
  )
}

function TarjetaRecomendacion({ rec, onFirmada }: { rec: Recomendacion; onFirmada: () => void }) {
  const [abierta, setAbierta] = useState(rec.estado === 'por_firmar' || rec.estado === 'divulgada')
  const [leida, setLeida] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const est = ESTADOS_RECOMENDACION[rec.estado] ?? { label: rec.estado, color: '#94A3B8' }
  const tipo = TIPOS_RECOMENDACION.find(t => t.id === rec.tipo)
  const porFirmar = rec.estado === 'por_firmar'

  async function firmar(firma: string) {
    setError(null)
    if (!leida) { setError('Antes de firmar, marque que leyó la recomendación.'); return }
    setEnviando(true)
    const r = await fetch('/api/mi-salud/firmar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rec.id, firma, confirmo: true }),
    })
    const data = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(data?.error ?? 'No se pudo firmar. Intente de nuevo.'); return }
    onFirmada()
  }

  return (
    <div className="rounded-xl p-4 mb-3"
      style={{ background: 'var(--bg-card)', border: `1px solid ${porFirmar ? 'rgba(245,158,11,0.55)' : 'var(--border)'}` }}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <Pastilla texto={tipo?.label ?? rec.tipo} color="#6366F1" />
        <Pastilla texto={est.label} color={est.color} />
        {rec.fecha_limite && (
          <span className="text-xs" style={{ color: 'var(--text-dim)' }}>Cumplir antes del {fmtFecha(rec.fecha_limite)}</span>
        )}
        <span className="text-xs ml-auto" style={{ color: 'var(--text-faint)' }}>Emitida el {fmtFecha(rec.fecha_emision)}</span>
      </div>

      <p className={`text-sm whitespace-pre-line ${abierta ? '' : 'line-clamp-2'}`} style={{ color: 'var(--text)' }}>
        {rec.texto}
      </p>

      {rec.firmada_at && (
        <p className="text-xs mt-3 flex items-center gap-1" style={{ color: '#10B981' }}>
          <CheckCircle2 size={13} /> Firmada por {rec.firmada_nombre ?? 'usted'} el {fmtFechaHora(rec.firmada_at)}
        </p>
      )}
      {rec.estado === 'divulgada' && (
        <p className="text-xs mt-3" style={{ color: 'var(--text-dim)' }}>SST le compartió esta recomendación. No requiere su firma.</p>
      )}
      {(rec.estado === 'cumplida' || rec.estado === 'no_aplica') && (
        <p className="text-xs mt-3" style={{ color: 'var(--text-dim)' }}>Cerrada por SST.</p>
      )}

      {porFirmar && (
        <>
          <button onClick={() => setAbierta(!abierta)} className="text-xs mt-3 flex items-center gap-1 font-semibold"
            style={{ color: 'var(--primary)' }}>
            {abierta ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {abierta ? 'Ocultar la firma' : 'Revisar y firmar'}
          </button>
          {abierta && (
            <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
              <label className="flex items-start gap-2 text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
                <input type="checkbox" className="mt-0.5" checked={leida} onChange={e => setLeida(e.target.checked)} />
                <span>La revisé con SST y recibí copia de esta recomendación médica.</span>
              </label>
              <p className="text-xs mb-2" style={{ color: 'var(--text-dim)' }}>
                Dibuje su firma y pulse guardar para firmar. Una vez firmada, la recomendación queda registrada.
              </p>
              {enviando ? (
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}>
                  <Loader2 size={14} className="animate-spin" /> Guardando su firma…
                </div>
              ) : (
                <SignaturePad onSave={firmar} />
              )}
              {error && <p className="text-xs mt-2 flex items-center gap-1" style={{ color: '#EF4444' }}>
                <AlertTriangle size={13} /> {error}
              </p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Mi cargo: lo escoge una sola vez; de él salen los exámenes que le corresponden. */
function TarjetaCargo({ datos, onGuardado }: { datos: Datos; onGuardado: () => void }) {
  const [escogido, setEscogido] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    if (!escogido) return
    setGuardando(true); setError(null)
    const r = await fetch('/api/mi-salud/cargo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cargo_id: escogido }),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d?.error ?? 'No se pudo guardar su cargo'); return }
    onGuardado()
  }

  if (!datos.cargo) {
    return (
      <Seccion titulo="Mi cargo"
        ayuda="Escoja el cargo con el que entró a la empresa. De él salen los exámenes médicos que le corresponden.">
        <div className="flex flex-wrap items-center gap-2">
          <select value={escogido} onChange={e => setEscogido(e.target.value)} className={CAMPO} style={{ maxWidth: 360 }}>
            <option value="">Escoja su cargo…</option>
            {datos.cargos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <button onClick={guardar} disabled={!escogido || guardando} className="terra-btn px-4 py-2 text-sm">
            {guardando && <Loader2 size={14} className="animate-spin" />} Guardar mi cargo
          </button>
        </div>
        {error && <p className="text-xs mt-2" style={{ color: '#EF4444' }}>{error}</p>}
      </Seccion>
    )
  }

  const cargo = datos.cargo
  const grupos = BLOQUES_CARGO
    .map(b => ({ ...b, items: cargo.examenes.filter(e => e.bloque === b.id).map(e => ETIQUETA_EXAMEN_CARGO[e.examen] ?? e.examen) }))
    .filter(b => b.items.length > 0)
  return (
    <Seccion titulo="Mi cargo"
      ayuda={`Cargo: ${cargo.nombre}. Si no es el correcto, escriba a SST o a talento humano.`}>
      <div className="space-y-3">
        {grupos.map(b => (
          <div key={b.id}>
            <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text)' }}>
              {b.label}{b.id === 'periodico' ? ` · cada ${cargo.periodicidad_meses} meses` : ''}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{b.items.join(' · ')}</p>
          </div>
        ))}
      </div>
    </Seccion>
  )
}

export default function MiSaludPage() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // Formulario de cita
  const [fecha, setFecha] = useState('')
  const [hora, setHora] = useState('')
  const [lugar, setLugar] = useState('')
  const [motivo, setMotivo] = useState('')
  const [recId, setRecId] = useState('')
  const [guardandoCita, setGuardandoCita] = useState(false)
  const [errorCita, setErrorCita] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/mi-salud')
    if (!r.ok) { setError('No se pudo cargar Mi Salud. Intente recargar la página.'); setCargando(false); return }
    setDatos(await r.json())
    setError(null)
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const porFirmar = useMemo(() => datos?.recomendaciones.filter(r => r.estado === 'por_firmar').length ?? 0, [datos])

  async function agendar(e: React.FormEvent) {
    e.preventDefault()
    setErrorCita(null)
    setGuardandoCita(true)
    const r = await fetch('/api/mi-salud', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fecha, hora: hora || null, lugar: lugar || null, motivo, recomendacion_id: recId || null }),
    })
    const data = await r.json().catch(() => ({}))
    setGuardandoCita(false)
    if (!r.ok) { setErrorCita(data?.error ?? 'No se pudo guardar la cita'); return }
    setFecha(''); setHora(''); setLugar(''); setMotivo(''); setRecId('')
    setAviso('Cita registrada. SST la verá en su seguimiento.')
    cargar()
  }

  async function cambiarEstadoCita(id: string, estado: string) {
    const r = await fetch(`/api/mi-salud?id=${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado }),
    })
    if (!r.ok) { const d = await r.json().catch(() => ({})); setAviso(d?.error ?? 'No se pudo cambiar la cita'); return }
    cargar()
  }

  async function quitarCita(id: string) {
    if (!confirm('¿Quitar esta cita? No tiene vuelta atrás.')) return
    const r = await fetch(`/api/mi-salud?id=${id}`, { method: 'DELETE' })
    if (!r.ok) { setAviso('No se pudo quitar la cita'); return }
    cargar()
  }

  if (cargando) {
    return <div className="p-6 flex justify-center py-24"><Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} /></div>
  }
  if (error || !datos) {
    return <div className="p-6"><p className="text-sm" style={{ color: 'var(--text-dim)' }}>{error ?? 'Sin datos'}</p></div>
  }

  const recomendacionesPublicadas = datos.recomendaciones
  const citasOrden = [...datos.citas].sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}>
          <HeartPulse size={20} style={{ color: '#EF4444' }} />
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Mi Salud</h1>
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Sus exámenes médicos, las recomendaciones que le dio el médico y sus citas.</p>
        </div>
      </div>

      {porFirmar > 0 && (
        <div className="flex items-start gap-3 rounded-xl p-4 mb-6"
          style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.5)' }}>
          <AlertTriangle size={18} className="shrink-0 mt-0.5" style={{ color: '#F59E0B' }} />
          <p className="text-sm" style={{ color: 'var(--text)' }}>
            Tiene {porFirmar} recomendación{porFirmar > 1 ? 'es' : ''} médica{porFirmar > 1 ? 's' : ''} por revisar y firmar.
          </p>
        </div>
      )}

      {aviso && (
        <div className="flex items-center justify-between gap-3 rounded-lg px-4 py-2 mb-4 text-xs"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="font-semibold">Cerrar</button>
        </div>
      )}

      <TarjetaCargo datos={datos} onGuardado={cargar} />

      <Seccion titulo="Recomendaciones médicas"
        ayuda="Son las que SST le publicó después de sus exámenes. Revísela y fírmela cuando esté de acuerdo.">
        {recomendacionesPublicadas.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Por ahora no tiene recomendaciones médicas.</p>
        ) : recomendacionesPublicadas.map(r => (
          <TarjetaRecomendacion key={r.id} rec={r} onFirmada={cargar} />
        ))}
      </Seccion>

      <Seccion titulo="Mis exámenes médicos" ayuda="El último examen de cada tipo, con su vencimiento.">
        {datos.examenes.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Todavía no hay exámenes registrados.</p>
        ) : (
          <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <table className="w-full text-xs">
              <thead>
                <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                  {['Examen', 'Realizado', 'Vence', 'Concepto', 'Vigencia'].map(h => (
                    <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datos.examenes.map(e => {
                  const tipo = TIPOS_EXAMEN.find(t => t.id === e.tipo)
                  const concepto = CONCEPTOS.find(c => c.id === e.concepto)
                  const vig = e.estado === 'realizado' ? vigencia(e.vence) : null
                  return (
                    <tr key={e.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text)' }}>
                        <p className="font-semibold">{e.nombre || tipo?.label}</p>
                        <p style={{ color: 'var(--text-faint)' }}>{tipo?.label}</p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>
                        {e.estado === 'realizado' ? fmtFecha(e.fecha_realizado) : e.estado === 'programado' ? 'Programado' : 'Cancelado'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(e.vence)}</td>
                      <td className="px-3 py-2.5">{concepto ? <Pastilla texto={concepto.label} color={concepto.color} /> : '—'}</td>
                      <td className="px-3 py-2.5">
                        {vig && <Pastilla texto={VIGENCIA[vig].label} color={VIGENCIA[vig].color} />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      <Seccion titulo="Mis citas"
        ayuda="Si tiene una cita médica por una recomendación o por un examen, regístrela aquí con sus palabras. SST le hace seguimiento.">
        <form onSubmit={agendar} className="rounded-xl p-4 mb-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
            <label className="block">
              <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Fecha de la cita</span>
              <input type="date" required className={CAMPO} value={fecha} onChange={e => setFecha(e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Hora (opcional)</span>
              <input type="time" className={CAMPO} value={hora} onChange={e => setHora(e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Lugar (opcional)</span>
              <input type="text" maxLength={120} className={CAMPO} value={lugar} onChange={e => setLugar(e.target.value)} placeholder="IPS, EPS, consultorio" />
            </label>
          </div>
          <label className="block mb-3">
            <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>¿Por qué es la cita? Con sus palabras</span>
            <input type="text" required maxLength={300} className={CAMPO} value={motivo} onChange={e => setMotivo(e.target.value)}
              placeholder="Ej.: control de la recomendación de no levantar peso" />
          </label>
          {datos.recomendaciones.length > 0 && (
            <label className="block mb-3">
              <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Es por una recomendación (opcional)</span>
              <select className={CAMPO} value={recId} onChange={e => setRecId(e.target.value)}>
                <option value="">No es por ninguna</option>
                {recomendacionesPublicadas.map(r => (
                  <option key={r.id} value={r.id}>{r.texto.slice(0, 80)}</option>
                ))}
              </select>
            </label>
          )}
          {errorCita && <p className="text-xs mb-2" style={{ color: '#EF4444' }}>{errorCita}</p>}
          <button type="submit" disabled={guardandoCita} className="terra-btn px-4 py-2 text-sm">
            {guardandoCita ? <Loader2 size={14} className="animate-spin" /> : <CalendarPlus size={14} />} Registrar cita
          </button>
        </form>

        {citasOrden.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>No tiene citas registradas.</p>
        ) : (
          <div className="space-y-2">
            {citasOrden.map(c => {
              const est = ESTADOS_CITA[c.estado] ?? { label: c.estado, color: '#94A3B8' }
              return (
                <div key={c.id} className="rounded-xl p-3 flex flex-wrap items-center gap-3"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <div className="flex-1 min-w-[200px]">
                    <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {fmtFecha(c.fecha)}{c.hora ? ` · ${c.hora}` : ''}{c.lugar ? ` · ${c.lugar}` : ''}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{c.motivo}</p>
                  </div>
                  <Pastilla texto={est.label} color={est.color} />
                  <select value={c.estado} onChange={e => cambiarEstadoCita(c.id, e.target.value)} className="terra-input py-1 text-xs">
                    {Object.entries(ESTADOS_CITA).map(([id, e]) => <option key={id} value={id}>{e.label}</option>)}
                  </select>
                  <button onClick={() => quitarCita(c.id)} className="p-1" title="Quitar cita" style={{ color: '#EF4444' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </Seccion>
    </div>
  )
}
