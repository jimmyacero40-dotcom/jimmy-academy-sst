'use client'

/**
 * Las actas del comité, en el orden del formato AVC-FR46.
 *
 * El acta se abre, se diligencia y se firma. Firmada no se edita: es un
 * registro que se audita, y si se pudiera cambiar después la firma no probaría
 * nada. Lo único que entra después es el número de la Matriz de Mejoras, que
 * llega cuando SST revisa los compromisos.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  FileText, Loader2, AlertTriangle, Plus, X, Trash2, Download, CheckCircle,
  PenLine, UserPlus, Lock,
} from 'lucide-react'
import {
  TIPOS_COMITE, type TipoComite,
  seArrastra, estadoDeCompromiso, observacionDeCompromiso,
} from '@/lib/comites'
import { exportarActaFR46 } from '@/lib/acta-comite-pdf'
import PadFirma from '@/components/comites/PadFirma'

const inp = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

const dia = (f?: string | null) => {
  if (!f) return '—'
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? '—'
    : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function ActasPage() {
  const [comites, setComites] = useState<any[]>([])
  const [reuniones, setReuniones] = useState<any[]>([])
  const [pendientes, setPendientes] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [porBorrar, setPorBorrar] = useState<any>(null)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/comites/reuniones')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setComites(d.comites ?? [])
      setReuniones(d.reuniones ?? [])
      setPendientes(d.pendientes ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  if (cargando) return (
    <div className="flex justify-center py-32">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
    </div>
  )

  return (
    <div className="p-4 pb-24 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-5">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2"
            style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            <FileText size={22} style={{ color: '#A855F7' }} /> Actas de comité
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
            AVC-FR46 · lo que el comité decide pasa a la Matriz de Mejoras con la revisión de SST
          </p>
        </div>
        {comites.length > 0 && (
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ background: '#A855F7', color: '#fff' }}>
            <Plus size={14} /> Abrir acta
          </button>
        )}
      </div>

      {error && (
        <div className="terra-card p-3 mb-4 flex items-start gap-2 text-sm" style={{ color: '#EF4444' }}>
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {!reuniones.length && (
        <div className="terra-card p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Todavía no hay actas. Al abrir una, los asistentes se traen del comité y solo hay que
            marcar quién asistió.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {reuniones.map(r => {
          const c = comites.find(x => x.id === r.comite_id)
          const t = TIPOS_COMITE[(c?.tipo ?? 'copasst') as TipoComite]
          const firmadas = r.asistentes.filter((a: any) => a.firma).length
          const sinRevisar = r.compromisos.filter((x: any) => x.estado_solicitud === 'pendiente').length
          return (
            <motion.div key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="terra-card p-4 flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
                    style={{ background: `${t.color}1F`, color: t.color }}>{t.corto}</span>
                  <span className="text-xs font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
                    {r.numero_acta}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={r.estado === 'firmada'
                      ? { background: 'rgba(16,185,129,0.14)', color: '#10B981' }
                      : { background: 'rgba(245,158,11,0.14)', color: '#F59E0B' }}>
                    {r.estado === 'firmada' ? 'Firmada' : 'Borrador'}
                  </span>
                  {/* Firmada a mano: las firmas están en el papel, no en la plataforma. */}
                  {r.firmada_en_papel && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'rgba(148,163,184,0.16)', color: 'var(--text-faint)' }}>
                      En físico
                    </span>
                  )}
                  {r.tipo_reunion === 'extraordinaria' && (
                    <span className="text-[10px] font-bold" style={{ color: 'var(--text-faint)' }}>
                      Extraordinaria
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold mt-1" style={{ color: 'var(--text)' }}>
                  {dia(r.fecha)}{r.lugar ? ` · ${r.lugar}` : ''}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                  {r.asistentes.length} en la lista · {firmadas} firmaron ·{' '}
                  {r.compromisos.length} {r.compromisos.length === 1 ? 'compromiso' : 'compromisos'}
                  {/* En borrador todavía no han salido: a SST llegan al firmar. */}
                  {sinRevisar > 0 && (r.estado === 'firmada'
                    ? ` · ${sinRevisar} esperando revisión de SST`
                    : ` · ${sinRevisar} que irán a SST al firmar el acta`)}
                </p>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <button onClick={() => setAbierta(r.id)}
                  className="text-xs font-bold px-3 py-2 rounded-lg"
                  style={{ border: '1px solid var(--border)', color: 'var(--primary)' }}>
                  {r.estado === 'firmada' ? 'Ver acta' : 'Diligenciar'}
                </button>
                {/* Borrar el acta. En borrador la borra quien la levanta; una
                    firmada solo el superadministrador, y avisando qué pierde. */}
                <button onClick={() => setPorBorrar(r)} title="Eliminar esta acta"
                  className="text-xs font-bold px-2.5 py-2 rounded-lg"
                  style={{ border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
                  <Trash2 size={12} />
                </button>
              </div>
            </motion.div>
          )
        })}
      </div>

      {creando && (
        <AbrirActa comites={comites}
          onCerrar={() => setCreando(false)}
          onAbierta={id => { setCreando(false); cargar(); setAbierta(id) }}
          onError={setError} />
      )}

      {porBorrar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}>
          <div className="w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-3"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
              ¿Eliminar {porBorrar.numero_acta}?
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              Se borra el acta con su lista de asistencia, sus firmas y sus compromisos.
              {porBorrar.estado === 'firmada' && ' Esta acta ya está firmada: es parte del registro del comité.'}
              {' '}No se puede deshacer.
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
              Los hallazgos que ya entraron a la Matriz de Mejoras se quedan: allá tienen vida propia.
            </p>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setPorBorrar(null)}
                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cancelar
              </button>
              <button onClick={async () => {
                const r = await fetch(`/api/comites/reuniones/${porBorrar.id}`, { method: 'DELETE' })
                if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? 'No se pudo eliminar'); return }
                setPorBorrar(null); cargar()
              }}
                className="flex-1 px-4 py-2 rounded-lg text-sm font-bold"
                style={{ background: '#EF4444', color: '#fff' }}>
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {abierta && (
        <Acta id={abierta} comites={comites} pendientes={pendientes}
          onCerrar={() => { setAbierta(null); cargar() }}
          onRecargarLista={cargar}
          onError={setError} />
      )}
    </div>
  )
}

/** Abrir el acta: el comité, la fecha y el lugar. Lo demás se diligencia dentro. */
function AbrirActa({ comites, onCerrar, onAbierta, onError }: {
  comites: any[]
  onCerrar: () => void
  onAbierta: (id: string) => void
  onError: (e: string) => void
}) {
  const hoy = new Date().toISOString().slice(0, 10)
  const [f, setF] = useState<any>({
    comite_id: comites[0]?.id ?? '', tipo_reunion: 'ordinaria', fecha: hoy,
    lugar: '', hora_inicio: '',
  })
  const [guardando, setGuardando] = useState(false)

  async function abrir() {
    setGuardando(true)
    const r = await fetch('/api/comites/reuniones', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f),
    })
    const d = await r.json()
    setGuardando(false)
    if (!r.ok) { onError(d.error ?? 'No se pudo abrir el acta'); return }
    onAbierta(d.id)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-lg rounded-2xl shadow-2xl p-5 space-y-3"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>Abrir acta</h3>
          <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>
        <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
          Los integrantes del comité se traen solos a la lista de asistencia. Adentro se marca
          quién asistió y se agregan los invitados.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Comité</label>
            <select value={f.comite_id} onChange={e => setF({ ...f, comite_id: e.target.value })}
              className={inp} style={estilo}>
              {comites.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Tipo</label>
            <select value={f.tipo_reunion} onChange={e => setF({ ...f, tipo_reunion: e.target.value })}
              className={inp} style={estilo}>
              <option value="ordinaria">Ordinaria</option>
              <option value="extraordinaria">Extraordinaria</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Fecha</label>
            <input type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })}
              className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Lugar</label>
            <input value={f.lugar} onChange={e => setF({ ...f, lugar: e.target.value })}
              className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Hora de inicio</label>
            <input type="time" value={f.hora_inicio} onChange={e => setF({ ...f, hora_inicio: e.target.value })}
              className={inp} style={estilo} />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={onCerrar} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Cancelar</button>
          <button onClick={abrir} disabled={guardando || !f.comite_id}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#A855F7', color: '#fff' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Abrir
          </button>
        </div>
      </div>
    </div>
  )
}

/** El acta completa, punto por punto como el formato. */
function Acta({ id, comites, pendientes, onCerrar, onRecargarLista, onError }: {
  id: string
  comites: any[]
  pendientes: any[]
  onCerrar: () => void
  onRecargarLista: () => void
  onError: (e: string) => void
}) {
  const [datos, setDatos] = useState<any>(null)
  const [f, setF] = useState<any>({})
  const [firmando, setFirmando] = useState<any>(null)
  const [invitando, setInvitando] = useState(false)
  const [porCerrar, setPorCerrar] = useState<any>(null)
  const [notaCierre, setNotaCierre] = useState('')

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/comites/reuniones/${id}`)
    const d = await r.json()
    if (!r.ok) { onError(d.error ?? 'No se pudo abrir'); return }
    setDatos(d)
    setF({
      lugar: d.reunion.lugar ?? '', hora_inicio: d.reunion.hora_inicio ?? '',
      hora_fin: d.reunion.hora_fin ?? '', hora_cierre: d.reunion.hora_cierre ?? '',
      proxima_reunion: d.reunion.proxima_reunion ?? '',
      acta_anterior_aprobada: d.reunion.acta_anterior_aprobada,
      novedades: d.reunion.novedades ?? '', hallazgos: d.reunion.hallazgos ?? '',
    })
  }, [id, onError])

  useEffect(() => { cargar() }, [cargar])

  const comite = useMemo(
    () => comites.find(c => c.id === datos?.reunion?.comite_id), [comites, datos])
  const firmada = datos?.reunion?.estado === 'firmada'

  /*
   * §4: los compromisos de las actas anteriores de este mismo comité.
   *
   * El criterio es `seArrastra`, el mismo del PDF: sigue apareciendo el que
   * está abierto, y el que se cerró se queda solo en el acta donde se informó
   * el cierre. Las de otro comité no entran aquí ni cuando la cuenta ve varios.
   */
  const mios = useMemo(
    () => pendientes
      .filter(p => !datos?.reunion?.comite_id || p.comite_id === datos.reunion.comite_id)
      .filter(p => seArrastra(p, id)),
    [pendientes, id, datos])

  async function cerrarCompromiso(c: any, nota: string, reabrir = false) {
    const ok = await guardar({ cerrar_compromiso: { id: c.id, nota, reabrir } })
    if (ok) { onRecargarLista(); setPorCerrar(null); setNotaCierre('') }
  }

  async function guardar(cambios: any) {
    const r = await fetch(`/api/comites/reuniones/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
    })
    if (!r.ok) { onError((await r.json().catch(() => ({}))).error ?? 'No se pudo guardar'); return false }
    await cargar()
    return true
  }

  if (!datos) return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <Loader2 size={28} className="animate-spin" style={{ color: '#fff' }} />
    </div>
  )

  // El quórum se cuenta sobre los principales que de verdad asistieron.
  const cuentan = datos.asistentes.filter((a: any) => a.cuenta_quorum && a.asistio)
  const minimo = cuentan.length > 0 ? Math.floor(cuentan.length / 2) + 1 : 0

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-3xl rounded-2xl shadow-2xl p-5 space-y-4 my-6"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold font-mono" style={{ color: 'var(--text)' }}>
              {datos.reunion.numero_acta}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {comite?.nombre} · {dia(datos.reunion.fecha)}
              {firmada && <span style={{ color: '#10B981' }}> · firmada</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => exportarActaFR46({
              comite: comite ?? { nombre: '', tipo: 'copasst' },
              reunion: datos.reunion, asistentes: datos.asistentes,
              compromisos: datos.compromisos, pendientes: mios,
            })}
              className="text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <Download size={12} /> AVC-FR46
            </button>
            <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
          </div>
        </div>

        {firmada && (
          <div className="p-2.5 rounded-xl flex items-start gap-2 text-[11px]"
            style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', color: 'var(--text-dim)' }}>
            <Lock size={12} className="flex-shrink-0 mt-0.5" style={{ color: '#10B981' }} />
            <div className="min-w-0">
              {datos.reunion.firmada_en_papel
                ? 'Esta acta se diligenció y se firmó en físico; aquí está transcrita. Las firmas '
                  + 'reposan en el original escaneado, por eso la casilla de firma sale vacía. '
                  + 'No se edita: si hay que corregir algo, se hace con un acta aclaratoria.'
                : 'Esta acta ya se firmó y no se edita. Si hay que corregir algo, se hace con un '
                  + 'acta aclaratoria en la siguiente reunión.'}
              {/* Nada queda bajo llave para quien administra: si se cerró por
                  error, el superadministrador puede devolverla a borrador. */}
              <button onClick={async () => {
                if (!window.confirm(
                  'Reabrir el acta la devuelve a borrador y se podrá editar.' + String.fromCharCode(10, 10)
                  + 'Hágalo solo si se cerró por error: las firmas que ya dieron se conservan.'
                  + String.fromCharCode(10, 10) + '¿Reabrir?')) return
                await guardar({ reabrir: true })
              }}
                className="block mt-1.5 font-bold underline" style={{ color: '#F59E0B' }}>
                Reabrir el acta
              </button>
            </div>
          </div>
        )}

        {/* ── 1. Asistencia ── */}
        <Punto titulo="1. Verificación de asistencia">
          <div className="space-y-1.5">
            {datos.asistentes.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between gap-2 p-2 rounded-lg"
                style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                    {a.nombre}
                    {a.es_invitado && <span style={{ color: '#A855F7' }}> · invitado</span>}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    {[a.cedula, a.cargo, a.rol_comite].filter(Boolean).join(' · ')}
                    {a.cuenta_quorum ? ' · cuenta para el quórum' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {a.firma ? (
                    <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: '#10B981' }}>
                      <CheckCircle size={11} /> firmó
                    </span>
                  ) : !firmada && (
                    <>
                      {/*
                        * Quien trabaja en la empresa firma desde su cuenta.
                        *
                        * Tiene su firma registrada y la estampa él mismo en
                        * «Mi comité», sea integrante o invitado a esta
                        * reunión. Dibujársela aquí sería firmar por otro.
                        * El pad queda para el invitado externo, que no tiene
                        * cuenta ni firma registrada.
                        */}
                      {a.user_id ? (
                        <span className="text-[10px] font-bold text-right"
                          style={{ color: '#F59E0B' }}
                          title="Lo confirma desde su cuenta, en «Mi comité»">
                          esperando su confirmación
                        </span>
                      ) : (
                        <button onClick={() => setFirmando(a)}
                          className="text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1"
                          style={{ background: '#A855F7', color: '#fff' }}>
                          <PenLine size={10} /> Firmar
                        </button>
                      )}
                      <button onClick={() => guardar({ asistencia: { id: a.id, asistio: false } })}
                        title="No asistió: se quita de la lista"
                        className="p-1 rounded-lg" style={{ color: '#EF4444' }}>
                        <Trash2 size={11} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!firmada && (
            <button onClick={() => setInvitando(true)}
              className="mt-2 text-[11px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              style={{ border: '1px dashed var(--border)', color: 'var(--text-dim)' }}>
              <UserPlus size={11} /> ¿Quién más asistió? Agregar invitado
            </button>
          )}
        </Punto>

        {/* ── 2. Quórum ── */}
        <Punto titulo="2. Verificación del quórum">
          <div className="flex items-center gap-4 flex-wrap text-xs" style={{ color: 'var(--text)' }}>
            <span><strong>{cuentan.length}</strong> principales que asistieron</span>
            <span>mínimo requerido: <strong>{minimo}</strong></span>
            <span className="font-bold px-2 py-1 rounded-lg"
              style={cuentan.length >= minimo && minimo > 0
                ? { background: 'rgba(16,185,129,0.14)', color: '#10B981' }
                : { background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}>
              {cuentan.length >= minimo && minimo > 0 ? 'Hay quórum' : 'Sin quórum'}
            </span>
          </div>
          <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
            Se cuenta sobre los principales. Los invitados no cuentan.
          </p>
        </Punto>

        {/* ── 3. Acta anterior ── */}
        <Punto titulo="3. Revisión y aprobación del acta anterior">
          <div className="flex gap-2">
            {[['Se aprueba', true], ['No se aprueba', false]].map(([t, v]) => (
              <button key={String(v)} disabled={firmada}
                onClick={() => guardar({ acta_anterior_aprobada: v })}
                className="text-xs font-bold px-3 py-2 rounded-lg disabled:opacity-60"
                style={datos.reunion.acta_anterior_aprobada === v
                  ? { background: '#A855F7', color: '#fff' }
                  : { border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                {t as string}
              </button>
            ))}
          </div>
        </Punto>

        {/* ── 4. Pendientes, que se traen solos ── */}
        <Punto titulo="4. Seguimiento a compromisos pendientes">
          {!mios.length && (
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
              Sin compromisos pendientes de actas anteriores.
            </p>
          )}
          <div className="space-y-1.5">
            {mios.map((p, i) => {
              const cerrado = !!p.cerrado_en_reunion_id
              const estado = estadoDeCompromiso(p)
              return (
                <div key={p.id} className="p-2 rounded-lg text-[11px]"
                  style={{
                    background: 'var(--bg)',
                    border: `1px solid ${cerrado ? 'rgba(16,185,129,0.35)' : 'var(--border-subtle)'}`,
                  }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
                      {i + 1}. {p.acta}
                    </span>
                    <span className="font-bold px-1.5 rounded"
                      style={cerrado
                        ? { background: 'rgba(16,185,129,0.14)', color: '#10B981' }
                        : { color: p.matriz_numero ? '#F59E0B' : 'var(--text-faint)' }}>
                      {estado}
                    </span>
                    {p.responsable && (
                      <span style={{ color: 'var(--text-dim)' }}>· {p.responsable}</span>
                    )}
                  </div>
                  <p style={{ color: 'var(--text)' }}>{p.accion}</p>
                  {/* OBSERVACIONES: el identificador de la matriz, escrito completo
                      para que no se confunda con el número del acta. */}
                  <p className="text-[10px] mt-1 font-mono" style={{ color: 'var(--text-faint)' }}>
                    {observacionDeCompromiso(p)}
                  </p>
                  {cerrado && p.cerrado_nota && (
                    <p className="text-[10px] mt-0.5" style={{ color: '#10B981' }}>
                      Cierre informado en esta acta: {p.cerrado_nota}
                    </p>
                  )}
                  {/*
                    * Informar el cierre solo de los acuerdos internos.
                    *
                    * Lo que está esperando revisión de SST todavía no tiene
                    * decisión, y lo que ya tiene número se cierra en la matriz.
                    * Dejar cerrar aquí lo uno o lo otro sería saltarse la
                    * revisión, que es justo lo que no debe pasar.
                    */}
                  {!firmada && !cerrado && !p.matriz_numero
                    && p.estado_solicitud === 'sin_tramite' && (
                    <button onClick={() => { setPorCerrar(p); setNotaCierre('') }}
                      className="text-[10px] font-bold mt-1" style={{ color: '#10B981' }}>
                      Informar el cierre
                    </button>
                  )}
                  {!cerrado && p.estado_solicitud === 'pendiente' && !p.matriz_numero && (
                    <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                      Esperando la revisión de SST. Cuando la apruebe, aquí aparece su número de
                      la matriz y el cierre lo hace SST.
                    </p>
                  )}
                  {!firmada && cerrado && p.cerrado_en_reunion_id === id && (
                    <button onClick={() => cerrarCompromiso(p, '', true)}
                      className="text-[10px] font-bold mt-1" style={{ color: 'var(--text-faint)' }}>
                      Deshacer el cierre
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-[10px] mt-1.5" style={{ color: 'var(--text-faint)' }}>
            Se traen solos de las actas anteriores de este comité y siguen apareciendo hasta que se
            cierren. El estado de los que tienen registro sale de la Matriz de Mejoras: cuando SST
            los cierra allá, aquí quedan cerrados sin tocar nada.
          </p>
        </Punto>

        {/* ── 5 y 6 ── */}
        <Punto titulo="5. Revisión de novedades">
          <textarea rows={4} value={f.novedades ?? ''} disabled={firmada}
            onChange={e => setF({ ...f, novedades: e.target.value })}
            onBlur={() => guardar({ novedades: f.novedades })}
            placeholder="Resumen claro y objetivo de los temas tratados, análisis realizados y observaciones."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </Punto>
        <Punto titulo="6. Hallazgos y recomendaciones del comité">
          <textarea rows={4} value={f.hallazgos ?? ''} disabled={firmada}
            onChange={e => setF({ ...f, hallazgos: e.target.value })}
            onBlur={() => guardar({ hallazgos: f.hallazgos })}
            placeholder="Condiciones inseguras, actos inseguros, situaciones de convivencia, riesgos identificados."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </Punto>

        {/* ── 7. Compromisos ── */}
        <Punto titulo="7. Decisiones, acuerdos y compromisos">
          <p className="text-[11px] mb-2" style={{ color: 'var(--text-dim)' }}>
            {firmada
              ? 'Estos compromisos ya están en revisión de SST. Lo que apruebe queda con su número '
                + 'en la Matriz de Mejoras, aquí mismo.'
              : 'Mientras el acta esté en borrador, estos compromisos NO han llegado a SST. '
                + 'Salen a revisión al firmar el acta, y lo que SST apruebe queda con su número '
                + 'en la Matriz de Mejoras, aquí mismo.'}
          </p>
          <Compromisos compromisos={datos.compromisos} firmada={firmada}
            onGuardar={c => guardar({ compromiso: c })} />
        </Punto>

        {/* ── 9. Cierre ── */}
        <Punto titulo="9. Cierre de la reunión">
          <div className="grid sm:grid-cols-2 gap-3">
            {([
              ['hora_fin', 'Hora de finalización', 'time'],
              ['hora_cierre', 'Hora de cierre', 'time'],
              ['proxima_reunion', 'Fecha próxima reunión', 'date'],
              ['lugar', 'Lugar', 'text'],
            ] as const).map(([campo, titulo, tipo]) => (
              <div key={campo}>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  {titulo}
                </label>
                <input type={tipo} value={(f[campo] ?? '').toString().slice(0, tipo === 'time' ? 5 : 10)}
                  disabled={firmada}
                  onChange={e => setF({ ...f, [campo]: e.target.value })}
                  onBlur={() => guardar({ [campo]: f[campo] })}
                  className={inp} style={estilo} />
              </div>
            ))}
          </div>
        </Punto>

        {!firmada && (
          <div className="flex gap-2 pt-1">
            <button onClick={async () => {
              if (!window.confirm(
                'Al firmar, el acta queda cerrada y no se puede editar.\n\n'
                + 'Los compromisos pasan a revisión de SST para entrar a la Matriz de Mejoras.\n\n'
                + '¿Firmar el acta?')) return
              if (await guardar({ cerrar: true })) onCerrar()
            }}
              className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-bold"
              style={{ background: '#10B981', color: '#fff' }}>
              <CheckCircle size={14} /> Firmar y cerrar el acta
            </button>
          </div>
        )}
      </div>

      {firmando && (
        <FirmaDeAsistente asistente={firmando}
          onCerrar={() => setFirmando(null)}
          onFirmada={async firma => {
            await guardar({ firmar: firmando.id, firma })
            setFirmando(null)
          }} />
      )}

      {invitando && (
        <Invitado onCerrar={() => setInvitando(false)}
          onAgregar={async inv => { await guardar({ invitado: inv }); setInvitando(false) }} />
      )}

      {/* Informar en esta acta el cierre de un compromiso de una anterior. */}
      {porCerrar && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }} onClick={() => setPorCerrar(null)}>
          <div onClick={e => e.stopPropagation()}
            className="w-full max-w-md p-5 rounded-2xl space-y-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              Informar el cierre del compromiso
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              {porCerrar.accion}
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
              Viene del acta {porCerrar.acta}. Queda la constancia en esta acta y deja de aparecer
              en las siguientes; el acta de origen y esta lo conservan en su historial.
            </p>
            <textarea rows={3} value={notaCierre} onChange={e => setNotaCierre(e.target.value)}
              placeholder="Cómo se cumplió el compromiso."
              className={inp} style={{ ...estilo, resize: 'none' }} />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setPorCerrar(null)} className="text-xs font-bold px-3 py-2"
                style={{ color: 'var(--text-faint)' }}>Cancelar</button>
              <button disabled={!notaCierre.trim()}
                onClick={() => cerrarCompromiso(porCerrar, notaCierre)}
                className="text-xs font-bold px-3 py-2 rounded-lg disabled:opacity-40"
                style={{ background: '#10B981', color: '#0A0F1E' }}>
                Informar el cierre
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Punto({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="p-3 rounded-xl" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
      <p className="text-[11px] font-black uppercase tracking-wider mb-2" style={{ color: '#A855F7' }}>
        {titulo}
      </p>
      {children}
    </div>
  )
}

/** Los compromisos del punto 7, con su número de matriz cuando llegue. */
function Compromisos({ compromisos, firmada, onGuardar }: {
  compromisos: any[]
  firmada: boolean
  onGuardar: (c: any) => Promise<boolean>
}) {
  const [nuevo, setNuevo] = useState<any>({ accion: '', responsable: '', fecha_compromiso: '', evidencia: '' })

  const ESTADOS: Record<string, { label: string; color: string }> = {
    pendiente:   { label: 'esperando revisión de SST', color: '#F59E0B' },
    aprobado:    { label: 'aprobado', color: '#10B981' },
    adjuntado:   { label: 'sumado a un hallazgo abierto', color: '#6366F1' },
    rechazado:   { label: 'no pasó a la matriz', color: '#EF4444' },
    sin_tramite: { label: 'acuerdo interno', color: '#64748B' },
  }

  return (
    <div className="space-y-2">
      {compromisos.map((c, i) => {
        const e = ESTADOS[c.estado_solicitud] ?? ESTADOS.pendiente
        return (
          <div key={c.id} className="p-2.5 rounded-lg"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                  {i + 1}. {c.accion}
                </p>
                <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                  {[c.responsable, c.fecha_compromiso ? `para el ${dia(c.fecha_compromiso)}` : null,
                    c.evidencia].filter(Boolean).join(' · ')}
                </p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-[10px] font-bold" style={{ color: e.color }}>{e.label}</span>
                  {c.matriz_numero && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded"
                      style={{ background: 'rgba(99,102,241,0.14)', color: '#6366F1' }}>
                      {c.matriz_numero}
                    </span>
                  )}
                  {c.motivo_rechazo && (
                    <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                      · {c.motivo_rechazo}
                    </span>
                  )}
                  {/* Quién decidió y cuándo: la constancia vale por eso, no
                      solo por el motivo. */}
                  {c.revisado_por_nombre && (
                    <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      · revisó {c.revisado_por_nombre}
                      {c.revisado_at ? ` el ${dia(c.revisado_at)}` : ''}
                    </span>
                  )}
                </div>
              </div>
              {!firmada && (
                <button onClick={() => onGuardar({ borrar: c.id })} className="p-1 flex-shrink-0"
                  style={{ color: '#EF4444' }}><Trash2 size={11} /></button>
              )}
            </div>
          </div>
        )
      })}

      {!firmada && (
        <div className="p-2.5 rounded-lg space-y-2"
          style={{ background: 'var(--bg-card)', border: '1px dashed var(--border)' }}>
          <textarea rows={2} value={nuevo.accion}
            onChange={e => setNuevo({ ...nuevo, accion: e.target.value })}
            placeholder="¿Qué se decidió? Esto es lo que pasa a la Matriz de Mejoras."
            className={inp} style={{ ...estilo, resize: 'none' }} />
          <div className="grid sm:grid-cols-3 gap-2">
            <input value={nuevo.responsable} onChange={e => setNuevo({ ...nuevo, responsable: e.target.value })}
              placeholder="Responsable" className={inp} style={estilo} />
            <input type="date" value={nuevo.fecha_compromiso}
              onChange={e => setNuevo({ ...nuevo, fecha_compromiso: e.target.value })}
              className={inp} style={estilo} />
            <input value={nuevo.evidencia} onChange={e => setNuevo({ ...nuevo, evidencia: e.target.value })}
              placeholder="Evidencia" className={inp} style={estilo} />
          </div>
          <button onClick={async () => {
            if (!nuevo.accion.trim()) return
            if (await onGuardar(nuevo)) setNuevo({ accion: '', responsable: '', fecha_compromiso: '', evidencia: '' })
          }}
            className="text-[11px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            style={{ background: '#A855F7', color: '#fff' }}>
            <Plus size={11} /> Agregar compromiso
          </button>
        </div>
      )}
    </div>
  )
}

function FirmaDeAsistente({ asistente, onCerrar, onFirmada }: {
  asistente: any
  onCerrar: () => void
  onFirmada: (firma: string) => void
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-3"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>Firma de {asistente.nombre}</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              Firme en el recuadro. Queda en el acta con la fecha y la hora.
            </p>
          </div>
          <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>
        <PadFirma onFirmar={onFirmada} />
      </div>
    </div>
  )
}

function Invitado({ onCerrar, onAgregar }: {
  onCerrar: () => void
  onAgregar: (inv: any) => void
}) {
  const [f, setF] = useState({ nombre: '', cedula: '', cargo: '' })
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-3"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>¿Quién más asistió?</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              Un invitado firma el acta igual que los integrantes, pero no cuenta para el quórum.
            </p>
          </div>
          <button onClick={onCerrar} style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>
        <input value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })}
          onBlur={e => setF({ ...f, nombre: e.target.value.toUpperCase() })}
          placeholder="Nombres y apellidos" className={inp} style={estilo} />
        <div className="grid grid-cols-2 gap-2">
          <input value={f.cedula} onChange={e => setF({ ...f, cedula: e.target.value })}
            placeholder="Cédula" className={inp} style={estilo} />
          <input value={f.cargo} onChange={e => setF({ ...f, cargo: e.target.value })}
            placeholder="Cargo o función" className={inp} style={estilo} />
        </div>
        <button onClick={() => f.nombre.trim() && onAgregar(f)}
          className="w-full px-4 py-2 rounded-lg text-sm font-bold"
          style={{ background: '#A855F7', color: '#fff' }}>
          Agregar a la lista
        </button>
      </div>
    </div>
  )
}
