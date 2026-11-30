'use client'

/**
 * Radar: qué está pendiente, desde cuándo, de quién es y en qué va.
 *
 * Es la pregunta que hace gerencia y que hasta ahora había que armar a mano
 * cruzando el Excel de la matriz con los reportes. Aquí se ve de una vez, sin
 * fotos: lo que pesa en la matriz es la evidencia fotográfica, y eso se queda
 * donde está.
 *
 * Lo que nació de un reporte se lee de RePortal en vivo; lo demás —inspecciones,
 * auditorías, COPASST, accidentes, la matriz— se registra aquí.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Radar as RadarIcon, Loader2, AlertTriangle, Plus, X, Search, FileDown,
  ChevronRight, Clock, Trash2, ExternalLink,
} from 'lucide-react'
import {
  ORIGENES, NOMBRE_ORIGEN, ESTADOS, PRIORIDADES, TRAMOS, tramoDe,
  diasAbierta, estaVencida, diasDeVencida, venceEstaSemana, hoyCol,
  type AccionRadar, type EstadoAccion,
} from '@/lib/radar'
import { Bloque, BarrasH, ColumnasAgrupadas, Circular, Cifra, TINTA, pct } from '@/components/panel/Graficos'
import { exportarRadarPDF } from './export-pdf'

interface Responsable { id: string; nombre: string; cargo: string | null }

const inp = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

function dia(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function RadarPage() {
  const [acciones, setAcciones] = useState<AccionRadar[]>([])
  const [responsables, setResponsables] = useState<Responsable[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'pendientes' | 'vencidas' | 'sin_responsable' | 'sin_plazo' | 'todas'>('pendientes')
  const [abierta, setAbierta] = useState<AccionRadar | null>(null)
  const [creando, setCreando] = useState(false)
  const [empresa, setEmpresa] = useState({ nombre: '', logo: '' })

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/radar')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setAcciones(d.acciones ?? [])
      setResponsables(d.responsables ?? [])
      setError(null)
    } catch (e: any) {
      setError(e.message)
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
    fetch('/api/companies').then(r => r.ok ? r.json() : [])
      .then((d: any[]) => setEmpresa({ nombre: d?.[0]?.name ?? '', logo: d?.[0]?.logo_url ?? '' }))
      .catch(() => {})
  }, [cargar])

  // ── Lo que mide el radar ──
  const pendientes = useMemo(() => acciones.filter(a => a.estado !== 'cerrada'), [acciones])
  const vencidas = useMemo(() => pendientes.filter(estaVencida), [pendientes])
  const porVencer = useMemo(() => pendientes.filter(venceEstaSemana), [pendientes])
  const sinResponsable = useMemo(() => pendientes.filter(a => !a.responsable_nombre), [pendientes])
  const sinPlazo = useMemo(() => pendientes.filter(a => !a.fecha_compromiso), [pendientes])
  const cerradas = useMemo(() => acciones.filter(a => a.estado === 'cerrada'), [acciones])

  const porTramo = useMemo(() => TRAMOS.map(t => ({
    nombre: t.label,
    valor: pendientes.filter(a => tramoDe(diasAbierta(a)) === t.label).length,
  })), [pendientes])

  const porResponsable = useMemo(() => {
    const m = new Map<string, { pend: number; venc: number }>()
    for (const a of pendientes) {
      const k = a.responsable_nombre ?? 'Sin asignar'
      const v = m.get(k) ?? { pend: 0, venc: 0 }
      v.pend++
      if (estaVencida(a)) v.venc++
      m.set(k, v)
    }
    return [...m.entries()]
      .map(([nombre, v]) => ({ nombre, ...v }))
      .sort((a, b) => b.pend - a.pend)
  }, [pendientes])

  const porOrigen = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of pendientes) m.set(a.origen, (m.get(a.origen) ?? 0) + 1)
    return [...m.entries()]
      .map(([o, n]) => ({ nombre: NOMBRE_ORIGEN(o), valor: n }))
      .sort((a, b) => b.valor - a.valor)
  }, [pendientes])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    let lista = acciones
    if (filtro === 'pendientes') lista = pendientes
    else if (filtro === 'vencidas') lista = vencidas
    else if (filtro === 'sin_responsable') lista = sinResponsable
    else if (filtro === 'sin_plazo') lista = sinPlazo
    if (q) {
      lista = lista.filter(a => [a.titulo, a.codigo, a.area, a.responsable_nombre, a.lugar]
        .some(x => (x ?? '').toLowerCase().includes(q)))
    }
    // Lo más atrasado primero: es lo que hay que mirar.
    return [...lista].sort((a, b) => diasAbierta(b) - diasAbierta(a))
  }, [acciones, pendientes, vencidas, sinResponsable, sinPlazo, filtro, busca])

  async function guardar(cambios: Record<string, any>) {
    const r = await fetch('/api/radar', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambios),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error || 'No se pudo guardar'); return false }
    await cargar()
    return true
  }

  if (cargando) return (
    <div className="flex flex-col items-center justify-center py-32 gap-3">
      <Loader2 size={26} className="animate-spin" style={{ color: 'var(--primary)' }} />
      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Reuniendo las acciones…</p>
    </div>
  )

  return (
    <div className="p-4 sm:p-6 w-full space-y-5">

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.25)' }}>
            <RadarIcon size={18} style={{ color: '#6366F1' }} />
          </div>
          <div>
            <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
              Radar
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              Acciones de mejora: qué está pendiente, desde cuándo, de quién es y en qué va
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => exportarRadarPDF(acciones, empresa.nombre)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <FileDown size={13} /> Informe para gerencia
          </button>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ background: '#6366F1', color: '#fff' }}>
            <Plus size={14} /> Registrar acción
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#EF4444' }}>
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {/* ── Lo que se pregunta primero ── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Cifra valor={pendientes.length} de={acciones.length} color={TINTA.dato}
          titulo="Acciones pendientes"
          pie={`${cerradas.length} cerradas · ${pct(cerradas.length, acciones.length)} % del total`} />
        <Cifra valor={vencidas.length} color={vencidas.length ? TINTA.vencido : TINTA.hecho}
          titulo="Vencidas"
          pie={vencidas.length ? 'Se pasaron de la fecha comprometida' : 'Ninguna se pasó del plazo'} />
        <Cifra valor={sinResponsable.length} color={sinResponsable.length ? TINTA.curso : TINTA.hecho}
          titulo="Sin responsable"
          pie={sinResponsable.length ? 'Nadie respondería por ellas' : 'Todas tienen quién responda'} />
        <Cifra valor={sinPlazo.length} color={sinPlazo.length ? TINTA.curso : TINTA.hecho}
          titulo="Sin fecha comprometida"
          pie={sinPlazo.length ? 'No se puede decir si van tarde' : 'Todas tienen plazo'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Bloque titulo="Cuánto llevan esperando"
          pregunta="Acciones pendientes por antigüedad, desde que se detectaron">
          <ColumnasAgrupadas alto={170}
            series={[{ nombre: 'Pendientes', color: TINTA.curso }]}
            grupos={porTramo.map(t => ({ nombre: t.nombre, valores: [t.valor] }))} />
        </Bloque>

        <Bloque titulo="De quién son" pregunta="Pendientes por responsable, y cuántas van vencidas">
          <ColumnasAgrupadas alto={170}
            series={[
              { nombre: 'Pendientes', color: TINTA.dato },
              { nombre: 'De esas, vencidas', color: TINTA.vencido },
            ]}
            grupos={porResponsable.slice(0, 6).map(r => ({
              nombre: r.nombre.split(' ').slice(0, 2).join(' '),
              valores: [r.pend, r.venc],
            }))} />
        </Bloque>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Bloque titulo="De dónde salieron" pregunta="Origen de las acciones pendientes">
          <BarrasH color={TINTA.dato} filas={porOrigen} />
        </Bloque>
        <Bloque titulo="Cómo va el cumplimiento" pregunta="Sobre el total registrado en el Radar">
          <Circular centro={`${pct(cerradas.length, acciones.length)} %`}
            pie={`${acciones.length} acciones en total · ${porVencer.length} vencen esta semana`}
            partes={[
              { etiqueta: 'cerradas', valor: cerradas.length, color: TINTA.hecho },
              { etiqueta: 'en gestión o ejecutadas', valor: pendientes.filter(a => a.estado !== 'abierta').length, color: TINTA.curso },
              { etiqueta: 'sin empezar', valor: pendientes.filter(a => a.estado === 'abierta').length, color: TINTA.vencido },
            ]} />
        </Bloque>
      </div>

      {/* ── La lista ── */}
      <div className="terra-card overflow-hidden">
        <div className="p-4 flex items-center gap-3 flex-wrap" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="relative flex-1" style={{ minWidth: 220 }}>
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
            <input value={busca} onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por acción, código, área o responsable…"
              className={`${inp} pl-8`} style={estilo} />
          </div>
          <div className="flex gap-1 p-1 rounded-xl flex-wrap" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            {([
              ['pendientes', `Pendientes (${pendientes.length})`],
              ['vencidas', `Vencidas (${vencidas.length})`],
              ['sin_responsable', `Sin responsable (${sinResponsable.length})`],
              ['sin_plazo', `Sin plazo (${sinPlazo.length})`],
              ['todas', 'Todas'],
            ] as const).map(([k, l]) => (
              <button key={k} onClick={() => setFiltro(k)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ background: filtro === k ? 'var(--primary)' : 'transparent', color: filtro === k ? '#fff' : 'var(--text-dim)' }}>
                {l}
              </button>
            ))}
          </div>
        </div>

        {visibles.length === 0 ? (
          <p className="text-sm text-center py-12" style={{ color: 'var(--text-faint)' }}>
            No hay acciones que mostrar con ese filtro.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="terra-table w-full">
              <thead>
                <tr>
                  <th>Acción</th>
                  <th>Origen</th>
                  <th>Responsable</th>
                  <th>Detectada</th>
                  <th>Lleva</th>
                  <th>Compromiso</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(a => {
                  const dias = diasAbierta(a)
                  const venc = estaVencida(a)
                  const meta = ESTADOS[a.estado]
                  return (
                    <tr key={a.id}>
                      <td>
                        <div className="max-w-[320px]">
                          <p className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>{a.titulo}</p>
                          <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                            {a.codigo ?? 'Sin código'}{a.area ? ` · ${a.area}` : ''}
                          </p>
                        </div>
                      </td>
                      <td>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          {a.fuente === 'reportal' ? 'RePortal' : NOMBRE_ORIGEN(a.origen)}
                        </span>
                      </td>
                      <td>
                        <span className="text-xs" style={{ color: a.responsable_nombre ? 'var(--text)' : '#F59E0B' }}>
                          {a.responsable_nombre ?? 'Sin asignar'}
                        </span>
                      </td>
                      <td><span className="text-xs" style={{ color: 'var(--text-dim)' }}>{dia(a.fecha_deteccion)}</span></td>
                      <td>
                        <span className="text-xs font-bold tabular-nums"
                          style={{ color: dias > 60 ? '#EF4444' : dias > 30 ? '#F59E0B' : 'var(--text-dim)' }}>
                          {dias} {dias === 1 ? 'día' : 'días'}
                        </span>
                      </td>
                      <td>
                        {a.fecha_compromiso ? (
                          <span className="text-xs" style={{ color: venc ? '#EF4444' : 'var(--text-dim)' }}>
                            {dia(a.fecha_compromiso)}
                            {venc && <strong> · {diasDeVencida(a)} d tarde</strong>}
                          </span>
                        ) : (
                          <span className="text-xs" style={{ color: '#F59E0B' }}>sin plazo</span>
                        )}
                      </td>
                      <td>
                        <span className="text-[10px] font-black px-2 py-1 rounded-full"
                          style={{ background: `${meta.color}1A`, color: meta.color }}>
                          {meta.label.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <button onClick={() => setAbierta(a)} className="p-1.5 rounded-lg" title="Abrir"
                          style={{ color: 'var(--primary)' }}>
                          <ChevronRight size={15} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {abierta && (
        <Detalle accion={abierta} responsables={responsables}
          onCerrar={() => setAbierta(null)}
          onGuardar={async cambios => {
            const ok = await guardar({ id: abierta.id, ...cambios })
            if (ok) setAbierta(null)
          }}
          onBorrar={async () => {
            if (!window.confirm('¿Borrar esta acción del Radar? No se puede deshacer.')) return
            const r = await fetch(`/api/radar?id=${abierta.id}`, { method: 'DELETE' })
            if (r.ok) { setAbierta(null); cargar() }
            else setError((await r.json().catch(() => ({}))).error ?? 'No se pudo borrar')
          }} />
      )}

      {creando && (
        <Nueva responsables={responsables}
          onCerrar={() => setCreando(false)}
          onListo={() => { setCreando(false); cargar() }} />
      )}
    </div>
  )
}

/** El detalle de una acción, donde se asigna y se registra el avance. */
function Detalle({ accion, responsables, onCerrar, onGuardar, onBorrar }: {
  accion: AccionRadar
  responsables: Responsable[]
  onCerrar: () => void
  onGuardar: (cambios: Record<string, any>) => void
  onBorrar: () => void
}) {
  const [responsable, setResponsable] = useState(accion.responsable_id ?? '')
  const [compromiso, setCompromiso] = useState(accion.fecha_compromiso ?? '')
  const [estado, setEstado] = useState<EstadoAccion>(accion.estado)
  const [gestion, setGestion] = useState(accion.gestion ?? '')
  const [guardando, setGuardando] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-black" style={{ color: 'var(--text-faint)' }}>
              {accion.codigo ?? 'Sin código'} · {accion.fuente === 'reportal' ? 'Viene de RePortal' : NOMBRE_ORIGEN(accion.origen)}
            </p>
            <h3 className="text-base font-bold mt-0.5" style={{ color: 'var(--text)' }}>{accion.titulo}</h3>
            <p className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>
              Detectada el {dia(accion.fecha_deteccion)} · lleva {diasAbierta(accion)} días
              {accion.area ? ` · ${accion.area}` : ''}{accion.lugar ? ` · ${accion.lugar}` : ''}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={15} />
          </button>
        </div>

        {accion.descripcion && (
          <div className="rounded-xl px-3 py-2.5" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
            <p className="text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: 'var(--text-faint)' }}>
              Qué hay que hacer
            </p>
            <p className="text-xs" style={{ color: 'var(--text)' }}>{accion.descripcion}</p>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Responsable</label>
            <select value={responsable} onChange={e => setResponsable(e.target.value)} className={inp} style={estilo}>
              <option value="">Sin asignar</option>
              {responsables.map(r => (
                <option key={r.id} value={r.id}>{r.nombre}{r.cargo ? ` · ${r.cargo}` : ''}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
              Fecha comprometida
            </label>
            <input type="date" value={compromiso} onChange={e => setCompromiso(e.target.value)}
              className={inp} style={estilo} />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Estado</label>
          <div className="flex gap-1.5 flex-wrap">
            {(Object.keys(ESTADOS) as EstadoAccion[]).map(e => (
              <button key={e} onClick={() => setEstado(e)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={estado === e
                  ? { background: ESTADOS[e].color, color: '#fff' }
                  : { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                {ESTADOS[e].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Gestión: qué se ha hecho
          </label>
          <textarea rows={3} value={gestion} onChange={e => setGestion(e.target.value)}
            placeholder="Sin fotos: lo que se hizo, en palabras."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        <div className="flex items-center gap-2 pt-1">
          {accion.fuente === 'reportal' ? (
            <Link href="/dashboard/gestion-sst/reportal" className="text-[11px] font-bold flex items-center gap-1"
              style={{ color: 'var(--primary)' }}>
              <ExternalLink size={12} /> Ver el reporte
            </Link>
          ) : (
            <button onClick={onBorrar} className="p-2 rounded-lg" title="Borrar" style={{ color: '#EF4444' }}>
              <Trash2 size={14} />
            </button>
          )}
          <div className="flex-1" />
          <button onClick={onCerrar} className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button disabled={guardando}
            onClick={() => {
              setGuardando(true)
              onGuardar({ responsable_id: responsable || null, fecha_compromiso: compromiso || null, estado, gestion })
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60"
            style={{ background: '#6366F1', color: '#fff' }}>
            {guardando && <Loader2 size={13} className="animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </div>
  )
}

/** Registrar una acción que no nació de un reporte. */
function Nueva({ responsables, onCerrar, onListo }: {
  responsables: Responsable[]
  onCerrar: () => void
  onListo: () => void
}) {
  const [f, setF] = useState({
    titulo: '', descripcion: '', origen: 'inspeccion', origen_detalle: '',
    area: '', lugar: '', prioridad: 'media',
    fecha_deteccion: hoyCol(), fecha_compromiso: '', responsable_id: '',
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }))

  async function crear() {
    setGuardando(true); setError(null)
    const r = await fetch('/api/radar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error || 'No se pudo guardar'); return }
    onListo()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-3 max-h-[88vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>Registrar acción de mejora</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Lo que no nació de un reporte: inspecciones, auditorías, COPASST, accidentes o la matriz.
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={15} />
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            ¿Qué hay que hacer? *
          </label>
          <input value={f.titulo} onChange={e => set('titulo', e.target.value)} autoFocus
            placeholder="Ej.: Cambiar la guarda del motor 3 de la bomba de riego"
            className={inp} style={estilo} />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>De dónde salió</label>
            <select value={f.origen} onChange={e => set('origen', e.target.value)} className={inp} style={estilo}>
              {ORIGENES.filter(o => o.id !== 'reportal').map(o => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
              Cuál (opcional)
            </label>
            <input value={f.origen_detalle} onChange={e => set('origen_detalle', e.target.value)}
              placeholder="Ej.: Inspección de orden y aseo del 12/11" className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Área</label>
            <input value={f.area} onChange={e => set('area', e.target.value.toUpperCase())} className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Lugar</label>
            <input value={f.lugar} onChange={e => set('lugar', e.target.value)} className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Prioridad</label>
            <select value={f.prioridad} onChange={e => set('prioridad', e.target.value)} className={inp} style={estilo}>
              {Object.entries(PRIORIDADES).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Responsable</label>
            <select value={f.responsable_id} onChange={e => set('responsable_id', e.target.value)} className={inp} style={estilo}>
              <option value="">Sin asignar</option>
              {responsables.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Se detectó el</label>
            <input type="date" value={f.fecha_deteccion} max={hoyCol()}
              onChange={e => set('fecha_deteccion', e.target.value)} className={inp} style={estilo} />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
              Para cuándo
            </label>
            <input type="date" value={f.fecha_compromiso}
              onChange={e => set('fecha_compromiso', e.target.value)} className={inp} style={estilo} />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Detalle (opcional)
          </label>
          <textarea rows={3} value={f.descripcion} onChange={e => set('descripcion', e.target.value)}
            placeholder="Qué se encontró y qué se acordó hacer. Sin fotos."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        {error && <p className="text-xs" style={{ color: '#EF4444' }}>{error}</p>}

        <div className="flex gap-2 pt-1">
          <button onClick={onCerrar} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button onClick={crear} disabled={guardando || !f.titulo.trim()}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#6366F1', color: '#fff' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Registrar
          </button>
        </div>
      </div>
    </div>
  )
}
