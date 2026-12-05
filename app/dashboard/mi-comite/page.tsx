'use client'

/**
 * Mi comité: lo que le toca al integrante.
 *
 * Dos cosas. Confirmar que asistió a una reunión —y con eso queda su firma en
 * el acta, la que él mismo registró— y consultar las actas de sus comités.
 * Solo las de los suyos: un acta de convivencia trata casos con nombres y no
 * la ve quien no es de ese comité.
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Users, Loader2, AlertTriangle, CheckCircle, PenLine, Calendar, X, Lock,
} from 'lucide-react'
import { TIPOS_COMITE, type TipoComite } from '@/lib/comites'

const dia = (f?: string | null) => {
  if (!f) return '—'
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? '—'
    : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}
const hora = (h?: string | null) => (h ? String(h).slice(0, 5) : null)

export default function MiComitePage() {
  const [comites, setComites] = useState<any[]>([])
  const [actas, setActas] = useState<any[]>([])
  const [porFirmar, setPorFirmar] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [viendo, setViendo] = useState<any>(null)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/mi-comite')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setComites(d.comites ?? [])
      setActas(d.actas ?? [])
      setPorFirmar(d.porFirmar ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function confirmar(acta: any, asistio: boolean) {
    setConfirmando(acta.id); setError(null)
    const r = await fetch('/api/mi-comite', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ asistente_id: acta.mi_asistente_id, asistio }),
    })
    const d = await r.json().catch(() => ({}))
    setConfirmando(null)
    if (!r.ok) { setError(d.error ?? 'No se pudo confirmar'); return }
    await cargar()
  }

  if (cargando) return (
    <div className="flex justify-center py-32">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
    </div>
  )

  if (!comites.length) return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <div className="terra-card p-8 text-center">
        <Users size={26} className="mx-auto mb-2" style={{ color: 'var(--text-faint)' }} />
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
          Usted no está en ningún comité. Si debería estarlo, dígale al área de SST.
        </p>
      </div>
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto p-4 pb-24">
      <div className="mb-5">
        <h1 className="text-2xl font-black flex items-center gap-2"
          style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
          <Users size={22} style={{ color: '#A855F7' }} /> Mi comité
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
          Confirme su asistencia a las reuniones y consulte las actas
        </p>
      </div>

      {error && (
        <div className="terra-card p-3 mb-4 flex items-start gap-2 text-sm" style={{ color: '#EF4444' }}>
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <div>
            {error}
            {/isValid|firma registrada/i.test(error) && (
              <Link href="/dashboard/my-signature" className="block mt-1 font-bold underline">
                Registrar mi firma
              </Link>
            )}
          </div>
        </div>
      )}

      {/* ── Lo que espera mi confirmación ── */}
      {porFirmar.length > 0 && (
        <div className="terra-card p-5 mb-4"
          style={{ borderColor: 'rgba(245,158,11,0.4)', background: 'rgba(245,158,11,0.04)' }}>
          <h2 className="text-sm font-black flex items-center gap-2" style={{ color: '#F59E0B' }}>
            <PenLine size={15} />
            {porFirmar.length === 1 ? 'Una reunión espera su confirmación' : `${porFirmar.length} reuniones esperan su confirmación`}
          </h2>
          <p className="text-[11px] mt-0.5 mb-3" style={{ color: 'var(--text-dim)' }}>
            Al confirmar queda su firma en el acta, la misma que usted registró. El acta no se
            puede cerrar mientras falte alguna.
          </p>
          <div className="space-y-2">
            {porFirmar.map(a => (
              <motion.div key={a.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="p-3 rounded-xl"
                style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
                    {a.numero_acta}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                    {a.comite_nombre}
                  </span>
                  {/* No integra el comité: lo invitaron a esta reunión. */}
                  {a.soy_invitado && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                      style={{ background: 'rgba(168,85,247,0.16)', color: '#A855F7' }}>
                      Lo invitaron
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--text)' }}>
                  {dia(a.fecha)}
                  {hora(a.hora_inicio) ? ` · ${hora(a.hora_inicio)}` : ''}
                  {a.lugar ? ` · ${a.lugar}` : ''}
                </p>
                <div className="flex gap-2 mt-2.5 flex-wrap">
                  <button onClick={() => confirmar(a, true)} disabled={confirmando === a.id}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-60"
                    style={{ background: '#10B981', color: '#fff' }}>
                    {confirmando === a.id
                      ? <Loader2 size={12} className="animate-spin" />
                      : <CheckCircle size={12} />}
                    Sí asistí, firmar
                  </button>
                  <button onClick={() => confirmar(a, false)} disabled={confirmando === a.id}
                    className="px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-60"
                    style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                    No asistí
                  </button>
                  <button onClick={() => setViendo(a)}
                    className="px-3 py-2 rounded-lg text-xs font-semibold"
                    style={{ border: '1px solid var(--border)', color: 'var(--primary)' }}>
                    Ver el acta
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* ── Mis comités ── */}
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        {comites.map(c => {
          const t = TIPOS_COMITE[(c.tipo ?? 'copasst') as TipoComite]
          return (
            <div key={c.id} className="terra-card p-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
                  style={{ background: `${t.color}1F`, color: t.color }}>{t.corto}</span>
                {c.reservado && (
                  <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: '#8B5CF6' }}>
                    <Lock size={9} /> Reservado
                  </span>
                )}
              </div>
              <p className="text-sm font-bold mt-1" style={{ color: 'var(--text)' }}>{c.nombre}</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                {[c.mi_rol, c.mi_condicion].filter(Boolean).join(' · ') || 'Integrante'}
              </p>
            </div>
          )
        })}
      </div>

      {/* ── Las actas, para consultarlas ── */}
      <div className="terra-card p-5">
        <h2 className="text-sm font-black flex items-center gap-2 mb-1" style={{ color: 'var(--text)' }}>
          <Calendar size={15} style={{ color: '#A855F7' }} /> Actas de mis comités
        </h2>
        <p className="text-[11px] mb-3" style={{ color: 'var(--text-dim)' }}>
          Solo las de los comités que usted integra.
        </p>
        {!actas.length && (
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>Todavía no hay actas.</p>
        )}
        <div className="space-y-2">
          {actas.map(a => (
            <button key={a.id} onClick={() => setViendo(a)}
              className="w-full text-left p-3 rounded-xl flex items-center justify-between gap-3"
              style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
                    {a.numero_acta}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={a.estado === 'firmada'
                      ? { background: 'rgba(16,185,129,0.14)', color: '#10B981' }
                      : { background: 'rgba(245,158,11,0.14)', color: '#F59E0B' }}>
                    {a.estado === 'firmada' ? 'Firmada' : 'Borrador'}
                  </span>
                  {a.ya_firme && (
                    <span className="text-[10px] font-bold" style={{ color: '#10B981' }}>usted firmó</span>
                  )}
                </div>
                <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text)' }}>
                  {dia(a.fecha)}{a.lugar ? ` · ${a.lugar}` : ''}
                </p>
              </div>
              <span className="text-[11px] flex-shrink-0" style={{ color: 'var(--primary)' }}>Ver</span>
            </button>
          ))}
        </div>
      </div>

      {viendo && <VerActa acta={viendo} onCerrar={() => setViendo(null)} />}
    </div>
  )
}

/** El acta en solo lectura, para el integrante. */
function VerActa({ acta, onCerrar }: { acta: any; onCerrar: () => void }) {
  const ESTADOS: Record<string, string> = {
    pendiente: 'en revisión de SST', aprobado: 'aprobado', adjuntado: 'sumado a un hallazgo',
    rechazado: 'no pasó a la matriz', sin_tramite: 'acuerdo interno',
  }
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-2xl rounded-2xl shadow-2xl p-5 space-y-4 my-6"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold font-mono" style={{ color: 'var(--text)' }}>
              {acta.numero_acta}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {acta.comite_nombre} · {dia(acta.fecha)}
              {acta.lugar ? ` · ${acta.lugar}` : ''}
            </p>
          </div>
          <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>

        <Bloque titulo="Asistencia">
          <div className="space-y-1">
            {acta.asistentes.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
                <span style={{ color: a.asistio ? 'var(--text)' : 'var(--text-faint)' }}>
                  {a.nombre}
                  {a.es_invitado && <span style={{ color: '#A855F7' }}> · invitado</span>}
                  {a.rol_comite && <span style={{ color: 'var(--text-faint)' }}> · {a.rol_comite}</span>}
                </span>
                <span className="text-[10px] font-bold flex-shrink-0"
                  style={{ color: a.firmo ? '#10B981' : a.asistio ? '#F59E0B' : 'var(--text-faint)' }}>
                  {a.firmo ? 'firmó' : a.asistio ? 'sin confirmar' : 'no asistió'}
                </span>
              </div>
            ))}
          </div>
        </Bloque>

        {acta.novedades && <Bloque titulo="Novedades"><Texto>{acta.novedades}</Texto></Bloque>}
        {acta.hallazgos && <Bloque titulo="Hallazgos y recomendaciones"><Texto>{acta.hallazgos}</Texto></Bloque>}

        <Bloque titulo="Decisiones, acuerdos y compromisos">
          {!acta.compromisos.length && (
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Sin compromisos.</p>
          )}
          <div className="space-y-1.5">
            {acta.compromisos.map((c: any, i: number) => (
              <div key={c.id} className="text-xs">
                <p style={{ color: 'var(--text)' }}>{i + 1}. {c.accion}</p>
                <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {[c.responsable, c.fecha_compromiso ? `para el ${dia(c.fecha_compromiso)}` : null,
                    ESTADOS[c.estado_solicitud], c.matriz_numero].filter(Boolean).join(' · ')}
                </p>
              </div>
            ))}
          </div>
        </Bloque>
      </div>
    </div>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="p-3 rounded-xl" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
      <p className="text-[11px] font-black uppercase tracking-wider mb-2" style={{ color: '#A855F7' }}>
        {titulo}
      </p>
      {children}
    </div>
  )
}
const Texto = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs whitespace-pre-wrap" style={{ color: 'var(--text)' }}>{children}</p>
)
