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
  CalendarClock, Flame, Share2, Lock, History,
} from 'lucide-react'
import {
  type Indicadores, type CambioDeFecha, type Derivacion,
  esCritica, estadoDeFecha, diasPara, hoy as hoyCol,
} from '@/lib/gestion-tareas'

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
  compromiso_cambios: number | null
  compromiso_historial: CambioDeFecha[] | null
  derivaciones: Derivacion[] | null
  /** Si puede escribir la fecha, resuelto en el servidor. */
  fecha_editable: { puede: true; esPrimera: boolean } | { puede: false; porque: string }
}

interface Cuenta { id: string; nombre: string; cargo: string | null }

function dia(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(String(iso).length <= 10 ? String(iso) + 'T12:00:00' : String(iso))
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
}

const hoy = hoyCol

export default function MisAccionesPage() {
  const [acciones, setAcciones] = useState<Accion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [filtro, setFiltro] = useState<'pendientes' | 'criticas' | 'todas'>('pendientes')
  const [ind, setInd] = useState<Indicadores | null>(null)
  const [cuentas, setCuentas] = useState<Cuenta[]>([])
  // Qué formulario está abierto en qué tarjeta: el de la fecha, el de
  // derivar o el de contar lo que se hizo.
  const [panel, setPanel] = useState<{ numero: string; cual: 'fecha' | 'derivar' } | null>(null)
  const [fecha, setFecha] = useState('')
  const [motivo, setMotivo] = useState('')
  const [aQuien, setAQuien] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/mis-acciones')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setAcciones(d.acciones ?? [])
      setInd(d.indicadores ?? null)
      setCuentas(d.aQuienDerivar ?? [])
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

  const visibles = filtro === 'criticas'
    ? acciones.filter(esCritica)
    : filtro === 'pendientes' ? [...porHacer, ...enCurso] : acciones

  /** Una acción de las nuevas contra el servidor, con su cuerpo. */
  async function mandar(cuerpo: Record<string, unknown>, alSalir: () => void) {
    setGuardando(true); setError(null)
    try {
      const r = await fetch('/api/mis-acciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo guardar')
      alSalir()
      await cargar()
    } catch (e: any) { setError(e.message) }
    setGuardando(false)
  }

  const cerrarPanel = () => { setPanel(null); setFecha(''); setMotivo(''); setAQuien('') }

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

      {/* Los indicadores. Lo primero es cuántas tiene abiertas y cuántas de
          esas hay que mirar hoy: lo demás es consecuencia. */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { n: ind?.abiertas ?? porHacer.length + enCurso.length, t: 'Abiertas', c: '#F59E0B', i: Clock },
          { n: ind?.criticas ?? 0, t: 'Críticas', c: '#DC2626', i: Flame },
          { n: ind?.sinFecha ?? 0, t: 'Sin fecha comprometida', c: '#8B5CF6', i: CalendarClock },
          { n: ind?.cerradas ?? cerradas.length, t: 'Cerradas por SST', c: '#10B981', i: CheckCircle },
        ].map(x => (
          <div key={x.t} className="terra-card p-3">
            <div className="flex items-center gap-1.5">
              <x.i size={12} style={{ color: x.c }} />
              <p className="text-2xl font-black tabular-nums leading-none" style={{ color: x.c }}>{x.n}</p>
            </div>
            <p className="text-[11px] font-bold mt-1.5 leading-tight" style={{ color: 'var(--text-dim)' }}>{x.t}</p>
          </div>
        ))}
      </div>

      {/* El detalle de la fecha, en una línea: lo vencido, lo que está por
          vencerse y qué tan bien ha cumplido. */}
      {ind && (
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] px-1" style={{ color: 'var(--text-dim)' }}>
          <span><strong style={{ color: ind.vencidas ? '#DC2626' : 'var(--text)' }}>{ind.vencidas}</strong> vencidas</span>
          <span><strong style={{ color: ind.porVencer ? '#F59E0B' : 'var(--text)' }}>{ind.porVencer}</strong> vencen esta semana</span>
          <span><strong style={{ color: 'var(--text)' }}>{ind.enProceso}</strong> en ejecución, esperando que SST verifique</span>
          {ind.aTiempo !== null && (
            <span>
              <strong style={{ color: ind.aTiempo >= 80 ? '#10B981' : '#F59E0B' }}>{ind.aTiempo}%</strong>
              {' '}de las cerradas se hicieron dentro de la fecha comprometida
            </span>
          )}
        </div>
      )}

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
        {([['pendientes', 'Lo que falta'], ['criticas', 'Críticas'], ['todas', 'Todas']] as const).map(([k, l]) => (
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
            const estadoF = estadoDeFecha(a)
            const vencida = estadoF === 'vencida'
            const porVencer = estadoF === 'por_vencer'
            const dias = diasPara(a.fecha_compromiso)
            const critica = esCritica(a)
            const color = cerrada ? '#10B981' : vencida ? '#DC2626'
              : enProceso ? '#6366F1' : '#F59E0B'
            const puedeFecha = a.fecha_editable?.puede === true
            const esPrimeraFecha = a.fecha_editable?.puede === true && a.fecha_editable.esPrimera
            const seCerroLaFecha = a.fecha_editable?.puede === false
              ? a.fecha_editable.porque : null
            const historial = a.compromiso_historial ?? []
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
                        {critica && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1"
                            style={{ background: 'rgba(220,38,38,0.12)', color: '#DC2626' }}>
                            <Flame size={9} /> CRÍTICA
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
                        {a.fecha_compromiso ? (
                          <span className="text-[11px] flex items-center gap-1"
                            style={{ color: vencida ? '#DC2626' : porVencer ? '#F59E0B' : 'var(--text-dim)' }}>
                            <Clock size={11} /> Para el {dia(a.fecha_compromiso)}
                            {vencida ? ` · vencida hace ${Math.abs(dias ?? 0)} día(s)`
                              : porVencer ? ` · faltan ${dias} día(s)` : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] flex items-center gap-1" style={{ color: '#8B5CF6' }}>
                            <CalendarClock size={11} /> Sin fecha comprometida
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

                  {/* El rastro de la fecha. Una fecha de compromiso que se
                      mueve sin dejar rastro no compromete a nadie. */}
                  {historial.length > 0 && (
                    <div className="rounded-xl px-3 py-2.5"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                      <p className="text-[10px] font-black uppercase tracking-wider mb-1.5 flex items-center gap-1"
                        style={{ color: 'var(--text-faint)' }}>
                        <History size={10} /> La fecha comprometida
                      </p>
                      <div className="space-y-1">
                        {historial.map((h, i) => (
                          <p key={i} className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                            {h.anterior
                              ? <>Movida del {dia(h.anterior)} al <strong style={{ color: 'var(--text)' }}>{dia(h.fecha)}</strong></>
                              : <>Comprometida para el <strong style={{ color: 'var(--text)' }}>{dia(h.fecha)}</strong></>}
                            {' · '}{h.por}
                            {h.motivo ? <> · {h.motivo}</> : null}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Las derivaciones: de quién venía y por qué llegó aquí. */}
                  {(a.derivaciones ?? []).length > 0 && (
                    <div className="rounded-xl px-3 py-2.5"
                      style={{ background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.2)' }}>
                      <p className="text-[10px] font-black uppercase tracking-wider mb-1 flex items-center gap-1"
                        style={{ color: '#8B5CF6' }}>
                        <Share2 size={10} /> Derivaciones
                      </p>
                      {(a.derivaciones ?? []).map((d, i) => (
                        <p key={i} className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                          {d.de} → <strong style={{ color: 'var(--text)' }}>{d.a}</strong> · {d.motivo}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* ── Comprometerse con una fecha ── */}
                  {!cerrada && panel?.numero === a.numero && panel.cual === 'fecha' && (
                    <div className="space-y-2 rounded-xl p-3"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                      <label className="block text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>
                        {esPrimeraFecha
                          ? '¿Para cuándo se compromete a tenerlo listo?'
                          : 'Nueva fecha. Es el único cambio que puede hacer: después hay que hablar con SST.'}
                      </label>
                      <input type="date" value={fecha} min={hoy()}
                        onChange={e => setFecha(e.target.value)}
                        className="w-full rounded-xl px-3 py-2.5 text-sm"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                      {!esPrimeraFecha && (
                        <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2}
                          placeholder="¿Por qué se mueve la fecha? Ej.: el repuesto llega el 20."
                          className="w-full rounded-xl px-3 py-2.5 text-sm"
                          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                      )}
                      <div className="flex gap-2">
                        <button onClick={cerrarPanel}
                          className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
                          style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          Cancelar
                        </button>
                        <button disabled={guardando || !fecha || (!esPrimeraFecha && !motivo.trim())}
                          onClick={() => mandar(
                            { numero: a.numero, accion: 'fecha', fecha_compromiso: fecha, motivo },
                            cerrarPanel)}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
                          style={{ background: '#8B5CF6', color: '#fff' }}>
                          {guardando ? <Loader2 size={14} className="animate-spin" /> : <CalendarClock size={14} />}
                          {esPrimeraFecha ? 'Comprometerme' : 'Mover la fecha'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── Derivar al que sí le corresponde ── */}
                  {!cerrada && panel?.numero === a.numero && panel.cual === 'derivar' && (
                    <div className="space-y-2 rounded-xl p-3"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                      <label className="block text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>
                        ¿A quién le corresponde? Deja de ser suya y pasa a ser de quien escoja.
                      </label>
                      <select value={aQuien} onChange={e => setAQuien(e.target.value)}
                        className="w-full rounded-xl px-3 py-2.5 text-sm"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                        <option value="">Escoja a quién</option>
                        {cuentas.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}{c.cargo ? ` — ${c.cargo}` : ''}
                          </option>
                        ))}
                      </select>
                      <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2}
                        placeholder="¿Por qué no le corresponde? Quien la reciba necesita saberlo."
                        className="w-full rounded-xl px-3 py-2.5 text-sm"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                      <div className="flex gap-2">
                        <button onClick={cerrarPanel}
                          className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
                          style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          Cancelar
                        </button>
                        <button disabled={guardando || !aQuien || !motivo.trim()}
                          onClick={() => mandar(
                            { numero: a.numero, accion: 'derivar', a_id: aQuien, motivo },
                            cerrarPanel)}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
                          style={{ background: '#0EA5E9', color: '#fff' }}>
                          {guardando ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
                          Derivar
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Los dos botones de gestión, cuando no hay panel abierto. */}
                  {!cerrada && !panel && abierta !== a.numero && (
                    <div className="flex gap-2">
                      {puedeFecha ? (
                        <button onClick={() => {
                          setPanel({ numero: a.numero, cual: 'fecha' })
                          setFecha(a.fecha_compromiso ?? ''); setMotivo('')
                        }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold"
                          style={{ border: '1px solid rgba(139,92,246,0.4)', color: '#8B5CF6' }}>
                          <CalendarClock size={13} />
                          {esPrimeraFecha ? 'Poner fecha' : 'Mover la fecha (una vez)'}
                        </button>
                      ) : seCerroLaFecha ? (
                        <span className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] text-center leading-tight"
                          style={{ border: '1px dashed var(--border)', color: 'var(--text-faint)' }}
                          title={seCerroLaFecha}>
                          <Lock size={12} className="flex-shrink-0" /> Fecha fijada · solo SST la mueve
                        </span>
                      ) : null}
                      {cuentas.length > 0 && (
                        <button onClick={() => {
                          setPanel({ numero: a.numero, cual: 'derivar' })
                          setAQuien(''); setMotivo('')
                        }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold"
                          style={{ border: '1px solid rgba(14,165,233,0.4)', color: '#0EA5E9' }}>
                          <Share2 size={13} /> No me corresponde
                        </button>
                      )}
                    </div>
                  )}

                  {!cerrada && !panel && (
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
