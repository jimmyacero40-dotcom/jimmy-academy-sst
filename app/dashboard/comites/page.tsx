'use client'

/**
 * Comités: COPASST, convivencia laboral, brigadas y vial.
 *
 * Esta primera pantalla es el comité en sí: quién lo integra, con qué papel,
 * desde cuándo está vigente, con qué documento se conformó y si se está
 * reuniendo como debe. De aquí sale todo lo demás —la asistencia, el quórum y
 * las firmas de cada acta— para no volver a escribirlo en cada reunión.
 */

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Users, Loader2, AlertTriangle, Plus, X, CalendarClock, ShieldCheck, Lock, Pencil, FileText,
  ClipboardList,
} from 'lucide-react'
import {
  TIPOS_COMITE, ROLES_COMITE, CONDICIONES_COMITE, alertasDeComite, diasParaVencer,
  finDeVigencia, quorum,
  type Comite, type TipoComite,
} from '@/lib/comites'

const inp = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

const dia = (f: string | null | undefined) => {
  if (!f) return '—'
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? '—'
    : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function ComitesPage() {
  const [comites, setComites] = useState<Comite[]>([])
  const [grupos, setGrupos] = useState<{ id: string; name: string }[]>([])
  const [cuentas, setCuentas] = useState<{ id: string; name: string; email: string }[]>([])
  const [puedeAdministrar, setPuede] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<Comite | null>(null)
  const [creando, setCreando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/comites')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setComites(d.comites ?? [])
      setCuentas(d.cuentas ?? [])
      setPuede(!!d.puedeAdministrar)
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
    fetch('/api/groups').then(r => (r.ok ? r.json() : null))
      .then(d => setGrupos(Array.isArray(d) ? d : (d?.groups ?? []))).catch(() => {})
  }, [cargar])

  if (cargando) return (
    <div className="flex justify-center py-32">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
    </div>
  )

  return (
    <div className="p-4 pb-24">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-5">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2"
            style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            <Users size={22} style={{ color: '#A855F7' }} /> Comités
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
            Quién los integra, desde cuándo están vigentes y si se están reuniendo como deben
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/dashboard/comites/actas"
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            <FileText size={14} /> Actas
          </a>
          {/* Lo que SST ya aprobó de las actas, para que el comité le siga la
              pista y escriba sus avances. El cierre sigue siendo de SST. */}
          <a href="/dashboard/comites/matriz"
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            <ClipboardList size={14} /> En la matriz
          </a>
        {puedeAdministrar && (
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ background: '#A855F7', color: '#fff' }}>
            <Plus size={14} /> Registrar comité
          </button>
        )}
        </div>
      </div>

      {error && (
        <div className="terra-card p-3 mb-4 flex items-start gap-2 text-sm" style={{ color: '#EF4444' }}>
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {!comites.length && (
        <div className="terra-card p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Todavía no hay comités registrados. Al registrarlos, sus integrantes salen de los
            grupos de Personal, así que no hay que volver a escribirlos.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {comites.map(c => {
          const t = TIPOS_COMITE[c.tipo as TipoComite] ?? TIPOS_COMITE.copasst
          const alertas = alertasDeComite(c)
          const vence = diasParaVencer(c)
          const q = quorum(c.integrantes)

          return (
            <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="terra-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
                      style={{ background: `${t.color}1F`, color: t.color }}>
                      {t.corto}
                    </span>
                    {c.reservado && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1"
                        style={{ background: 'rgba(139,92,246,0.14)', color: '#8B5CF6' }}>
                        <Lock size={9} /> Reservado
                      </span>
                    )}
                    {!c.activo && (
                      <span className="text-[10px] font-bold" style={{ color: 'var(--text-faint)' }}>Inactivo</span>
                    )}
                  </div>
                  <p className="text-base font-bold mt-1" style={{ color: 'var(--text)' }}>{c.nombre}</p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>{t.sustento}</p>
                </div>
                {puedeAdministrar && (
                  <button onClick={() => setEditando(c)} className="p-2 rounded-lg flex-shrink-0"
                    title="Editar" style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                    <Pencil size={13} />
                  </button>
                )}
              </div>

              {alertas.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {alertas.map(a => (
                    <span key={a.clave} className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: `${a.color}18`, color: a.color }}>
                      {a.label}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mt-4">
                <Dato titulo="Vigencia"
                  valor={c.vigencia_inicio ? `${dia(c.vigencia_inicio)} a ${dia(c.vigencia_fin)}` : 'Sin registrar'}
                  pie={vence !== null ? (vence >= 0 ? `faltan ${vence} días` : `venció hace ${-vence} días`) : null} />
                <Dato titulo="Documento de conformación"
                  valor={c.documento_codigo || 'Sin registrar'}
                  pie={c.documento_fecha ? dia(c.documento_fecha) : null} />
                <Dato titulo="Se reúne"
                  valor={c.periodicidad_dias === 30 ? 'Cada mes'
                    : c.periodicidad_dias === 90 ? 'Cada trimestre'
                    : `Cada ${c.periodicidad_dias} días`}
                  pie={c.ultima_reunion ? `última: ${dia(c.ultima_reunion)}` : 'sin reuniones'} />
                <Dato titulo="Próxima reunión"
                  valor={dia(c.proxima_reunion)}
                  pie={c.dias_sin_reunirse !== null ? `${c.dias_sin_reunirse} días desde la última` : null} />
              </div>

              <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <p className="text-[11px] font-black uppercase tracking-wider mb-2"
                  style={{ color: 'var(--text-faint)' }}>
                  {c.integrantes.length} {c.integrantes.length === 1 ? 'integrante' : 'integrantes'}
                  {c.grupo_nombre ? ` · del grupo ${c.grupo_nombre}` : ' · sin grupo asignado'}
                  {c.integrantes.length > 0 && (
                    q.sobrePrincipales
                      ? ` · ${q.principales} principales · quórum: ${q.minimo}`
                      : ` · quórum: ${q.minimo}`
                  )}
                </p>
                <div className="space-y-1">
                  {c.integrantes.map(i => (
                    <div key={i.user_id} className="flex items-center justify-between gap-2">
                      <span className="text-xs min-w-0" style={{ color: 'var(--text)' }}>
                        {i.nombre}
                        {i.cargo && <span style={{ color: 'var(--text-faint)' }}> · {i.cargo}</span>}
                      </span>
                      {puedeAdministrar && c.group_id ? (
                        <div className="flex gap-1.5 flex-shrink-0">
                          <select value={i.rol_comite ?? ''} className="text-[10px] px-2 py-1 rounded-lg"
                            style={{ ...estilo, width: 190 }}
                            onChange={async e => {
                              await fetch('/api/comites', {
                                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ rol_de: {
                                  group_id: c.group_id, user_id: i.user_id, rol_comite: e.target.value } }),
                              })
                              cargar()
                            }}>
                            <option value="">Sin papel asignado</option>
                            {ROLES_COMITE.map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                          <select value={i.condicion_comite ?? ''} className="text-[10px] px-2 py-1 rounded-lg"
                            style={{ ...estilo, width: 105 }}
                            title="Solo los principales cuentan para el quórum"
                            onChange={async e => {
                              await fetch('/api/comites', {
                                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ rol_de: {
                                  group_id: c.group_id, user_id: i.user_id, condicion_comite: e.target.value } }),
                              })
                              cargar()
                            }}>
                            <option value="">Sin marcar</option>
                            {CONDICIONES_COMITE.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                          </select>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold flex-shrink-0 text-right"
                          style={{ color: i.rol_comite ? t.color : 'var(--text-faint)' }}>
                          {i.rol_comite ?? 'Sin papel'}
                          {i.condicion_comite && (
                            <span style={{ color: 'var(--text-faint)' }}> · {i.condicion_comite}</span>
                          )}
                        </span>
                      )}
                    </div>
                  ))}
                  {c.integrantes.length > 0 && !q.sobrePrincipales && (
                    <p className="text-[10px] mt-1.5" style={{ color: '#F59E0B' }}>
                      Marque quién es principal y quién suplente: el quórum se cuenta sobre los
                      principales, que son los que sesionan.
                    </p>
                  )}
                  {!c.integrantes.length && (
                    <p className="text-[11px]" style={{ color: '#F59E0B' }}>
                      Este comité no tiene integrantes. Se toman del grupo de Personal: agréguelos
                      allá y aquí aparecen solos.
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>

      {(creando || editando) && (
        <Ficha comite={editando} grupos={grupos} cuentas={cuentas}
          onCerrar={() => { setCreando(false); setEditando(null) }}
          onGuardado={() => { setCreando(false); setEditando(null); cargar() }}
          onError={setError} />
      )}
    </div>
  )
}

function Dato({ titulo, valor, pie }: { titulo: string; valor: string; pie?: string | null }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
        {titulo}
      </p>
      <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>{valor}</p>
      {pie && <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{pie}</p>}
    </div>
  )
}

/**
 * Registrar o corregir el comité.
 *
 * La vigencia termina dos años después del inicio y se calcula sola; queda
 * editable porque un comité se puede reconformar antes de tiempo.
 */
function Ficha({ comite, grupos, cuentas, onCerrar, onGuardado, onError }: {
  comite: Comite | null
  grupos: { id: string; name: string }[]
  /** Las cuentas de oficio de comité, para amarrar una a este. */
  cuentas: { id: string; name: string; email: string }[]
  onCerrar: () => void
  onGuardado: () => void
  onError: (e: string) => void
}) {
  const [f, setF] = useState<any>(comite ?? {
    tipo: 'copasst', nombre: TIPOS_COMITE.copasst.label, group_id: '', cuenta_id: '',
    vigencia_inicio: '', vigencia_fin: '', documento_codigo: '', documento_fecha: '',
    periodicidad_dias: TIPOS_COMITE.copasst.periodicidad,
    reservado: TIPOS_COMITE.copasst.reservado, activo: true,
  })
  const [guardando, setGuardando] = useState(false)
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))

  const cambiarTipo = (tipo: TipoComite) => {
    const t = TIPOS_COMITE[tipo]
    setF((p: any) => ({
      ...p, tipo,
      nombre: comite ? p.nombre : t.label,
      periodicidad_dias: t.periodicidad,
      reservado: t.reservado,
    }))
  }

  async function guardar() {
    setGuardando(true)
    const cuerpo = { ...f, vigencia_fin: f.vigencia_fin || finDeVigencia(f.vigencia_inicio) }
    const r = await fetch('/api/comites', {
      method: comite ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(comite ? { ...cuerpo, id: comite.id } : cuerpo),
    })
    setGuardando(false)
    if (!r.ok) { onError((await r.json().catch(() => ({}))).error ?? 'No se pudo guardar'); return }
    onGuardado()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-3 max-h-[92vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            {comite ? `Editar ${comite.nombre}` : 'Registrar comité'}
          </h3>
          <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Campo titulo="Tipo de comité">
            <select value={f.tipo} onChange={e => cambiarTipo(e.target.value as TipoComite)}
              className={inp} style={estilo} disabled={!!comite}>
              {(Object.keys(TIPOS_COMITE) as TipoComite[]).map(k => (
                <option key={k} value={k}>{TIPOS_COMITE[k].label}</option>
              ))}
            </select>
          </Campo>
          <Campo titulo="Nombre como aparece en el acta">
            <input value={f.nombre ?? ''} onChange={e => set('nombre', e.target.value)}
              className={inp} style={estilo} />
          </Campo>

          <Campo titulo="Cuenta que levanta las actas de este comité" ancho>
            <select value={(f as any).cuenta_id ?? ''} onChange={e => set('cuenta_id', e.target.value)}
              className={inp} style={estilo}>
              <option value="">Sin cuenta asignada</option>
              {cuentas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
              Es una cuenta de oficio, como la del almacén: solo ve este comité. Quien la usa
              conserva aparte su cuenta personal de trabajador.
            </p>
          </Campo>

          <Campo titulo="Grupo de Personal del que salen los integrantes" ancho>
            <select value={f.group_id ?? ''} onChange={e => set('group_id', e.target.value)}
              className={inp} style={estilo}>
              <option value="">Sin grupo</option>
              {grupos.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </Campo>

          <Campo titulo="Vigencia desde">
            <input type="date" value={(f.vigencia_inicio ?? '').slice(0, 10)}
              onChange={e => setF((p: any) => ({
                ...p, vigencia_inicio: e.target.value, vigencia_fin: finDeVigencia(e.target.value) ?? '',
              }))}
              className={inp} style={estilo} />
          </Campo>
          <Campo titulo="Vigencia hasta">
            <input type="date" value={(f.vigencia_fin ?? '').slice(0, 10)}
              onChange={e => set('vigencia_fin', e.target.value)} className={inp} style={estilo} />
            <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
              Se calcula a dos años del inicio. Cámbiela si el comité se reconformó antes.
            </p>
          </Campo>

          <Campo titulo="Documento de conformación · código">
            <input value={f.documento_codigo ?? ''} onChange={e => set('documento_codigo', e.target.value)}
              placeholder="Resolución o acta de conformación" className={inp} style={estilo} />
          </Campo>
          <Campo titulo="Fecha de expedición">
            <input type="date" value={(f.documento_fecha ?? '').slice(0, 10)}
              onChange={e => set('documento_fecha', e.target.value)} className={inp} style={estilo} />
          </Campo>

          <Campo titulo="Se reúne cada (días)">
            <input type="number" min={1} value={f.periodicidad_dias ?? 30}
              onChange={e => set('periodicidad_dias', e.target.value)} className={inp} style={estilo} />
          </Campo>
          <Campo titulo="Reserva de las actas">
            <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text)' }}>
              <input type="checkbox" checked={!!f.reservado}
                onChange={e => set('reservado', e.target.checked)} />
              Solo las ven sus integrantes y SST
            </label>
          </Campo>
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={onCerrar} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button onClick={guardar} disabled={guardando || !f.nombre?.trim()}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#A855F7', color: '#fff' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
            Guardar
          </button>
        </div>
      </div>
    </div>
  )
}

function Campo({ titulo, children, ancho }: { titulo: string; children: React.ReactNode; ancho?: boolean }) {
  return (
    <div className={ancho ? 'sm:col-span-2' : ''}>
      <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>{titulo}</label>
      {children}
    </div>
  )
}
