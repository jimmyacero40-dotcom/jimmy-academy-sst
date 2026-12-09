'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useSession } from 'next-auth/react'
import {
  FileText, Loader2, Search, Download, X, Save, History,
  Inbox, Eye, Wrench, CheckCircle, Layers, Pencil, Trash2, AlertTriangle,
} from 'lucide-react'
import { tienePermiso } from '@/lib/permisos'
import { ACCIONES_INMEDIATAS } from '@/lib/reportes-hse'
import { TarjetaHSE } from '@/components/TarjetaHSE'
import {
  ESTADOS, ESTADOS_GESTION, TIPOS_REPORTE,
  type ReporteHSE, type EstadoReporte,
} from '@/lib/reportes-hse'
import { exportarTarjetaFR54 } from '@/lib/tarjeta-hse-pdf'

const sel = 'bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--primary)]'
const inp = 'w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]'
const COLOR_TIPO = Object.fromEntries(TIPOS_REPORTE.map(t => [t.id, t.color]))

interface Evento { id: string; user_name: string | null; accion: string; detalle: any; created_at: string }
interface Responsable { id: string; nombre: string; cargo: string | null }

const soloFecha = (s?: string | null) => (s ? s.slice(0, 10) : '')

export default function BandejaReportalPage() {
  const [reportes, setReportes] = useState<ReporteHSE[]>([])
  const [responsables, setResponsables] = useState<Responsable[]>([])
  const [empresa, setEmpresa] = useState('Empresa')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [abierto, setAbierto] = useState<ReporteHSE | null>(null)
  const [bitacora, setBitacora] = useState<Evento[]>([])
  const [borrador, setBorrador] = useState<Record<string, any>>({})
  const [guardando, setGuardando] = useState(false)
  const [pasando, setPasando] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const [errorGestion, setErrorGestion] = useState<string | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [porBorrar, setPorBorrar] = useState<ReporteHSE | null>(null)
  const [borrando, setBorrando] = useState(false)

  const { data: session } = useSession()
  const yo = session?.user as { role?: string; permissions?: string[] | null } | undefined
  const puede = (p: string) => !!yo?.role && tienePermiso(yo.role, yo.permissions, p)
  const puedeCorregir = puede('sst.reportes.corregir')
  const puedeEliminar = puede('sst.reportes.eliminar')

  const [busqueda, setBusqueda] = useState('')
  const [fEstado, setFEstado] = useState('')
  const [fTipo, setFTipo] = useState('')
  const [fArea, setFArea] = useState('')
  const [fCentro, setFCentro] = useState('')
  const [fResp, setFResp] = useState('')
  const [fDesde, setFDesde] = useState('')
  const [fHasta, setFHasta] = useState('')

  const cargar = useCallback(() => {
    setCargando(true); setError(null)
    fetch('/api/reportes-hse?alcance=empresa')
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Error'); return r.json() })
      .then(d => setReportes(d.reportes ?? []))
      .catch(e => setError(e.message))
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => {
    fetch('/api/reportes-hse/responsables').then(r => r.ok ? r.json() : null)
      .then(d => setResponsables(d?.responsables ?? [])).catch(() => {})
    fetch('/api/company-info').then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.name) setEmpresa(d.name) }).catch(() => {})
  }, [])

  const abrir = async (r: ReporteHSE) => {
    setAbierto(r); setBitacora([]); setGuardado(false); setErrorGestion(null); setCorrigiendo(false)
    setBorrador({
      // La tarjeta solo viaja al servidor si se activa la corrección.
      fecha_reporte: soloFecha(r.fecha_reporte),
      lugar: r.lugar ?? '',
      tipos: r.tipos ?? [],
      descripcion: r.descripcion ?? '',
      acciones_inmediatas: r.acciones_inmediatas ?? [],
      otra_accion: r.otra_accion ?? '',
      sugerencia_mejora: r.sugerencia_mejora ?? '',
      estado: r.estado ?? 'nuevo',
      responsable_id: r.responsable_id ?? '',
      fecha_asignacion: soloFecha(r.fecha_asignacion),
      observaciones_sst: r.observaciones_sst ?? '',
      fecha_compromiso: soloFecha(r.fecha_compromiso),
      accion_intervencion: r.accion_intervencion ?? '',
      fecha_gestion: soloFecha(r.fecha_gestion),
      fecha_cierre: soloFecha(r.fecha_cierre),
      observaciones_cierre: r.observaciones_cierre ?? '',
      recibe_nombre: r.recibe_nombre ?? '',
      matriz_mejoras_num: r.matriz_mejoras_num ?? '',
      motivo_devolucion: r.motivo_devolucion ?? '',
    })
    const res = await fetch(`/api/reportes-hse/${r.id}`)
    if (res.ok) { const d = await res.json(); setAbierto(d.reporte); setBitacora(d.bitacora ?? []) }
  }

  const guardarGestion = async () => {
    if (!abierto) return
    setGuardando(true); setErrorGestion(null); setGuardado(false)
    try {
      const { fecha_reporte, lugar, tipos, descripcion, acciones_inmediatas, otra_accion, sugerencia_mejora, ...gestion } = borrador
      const cuerpo = corrigiendo
        ? borrador
        : gestion   // sin corregir no se toca nada de lo que escribió el trabajador
      const res = await fetch(`/api/reportes-hse/${abierto.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorGestion(body.error ?? 'No fue posible guardar'); return }
      setAbierto(body.reporte)
      setReportes(rs => rs.map(x => (x.id === body.reporte.id ? body.reporte : x)))
      const bit = await fetch(`/api/reportes-hse/${abierto.id}`)
      if (bit.ok) setBitacora((await bit.json()).bitacora ?? [])
      setGuardado(true)
      setTimeout(() => setGuardado(false), 2500)
    } finally { setGuardando(false) }
  }

  /**
   * Pasar el reporte abierto a la Matriz de Mejoras.
   *
   * Le toca el siguiente número libre y se trae lo que escribió el
   * trabajador. De ahí en adelante el estado de este reporte sale del
   * hallazgo, no de un desplegable: una sola verdad, la de la matriz.
   */
  const pasarALaMatriz = async () => {
    if (!abierto) return
    setPasando(true); setErrorGestion(null)
    try {
      const lista = await fetch('/api/radar/registros')
      if (!lista.ok) throw new Error('No se pudo consultar la matriz')
      const { siguiente } = await lista.json()

      const res = await fetch('/api/radar/registros', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: siguiente,
          reporte_id: abierto.id,
          fecha: abierto.fecha_reporte,
          zona: (abierto.lugar || abierto.area || '').toUpperCase() || null,
          tarea: (abierto.tipos ?? []).join(', ').toUpperCase() || null,
          descripcion: abierto.descripcion,
          origen: 'REPORTE DE CONDICIÓN INSEGURA',
          tipo_accion: 'CORRECTIVA',
          propuesta: abierto.sugerencia_mejora,
          foto_antes: `Reporte ${abierto.codigo ?? ''} en RePortal`.trim(),
          estado: 'ABIERTA',
          fecha_solicitud: abierto.fecha_reporte,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error ?? 'No se pudo pasar a la matriz')
      await cargar()
      setAbierto(null)
      window.alert(`${abierto.codigo ?? 'El reporte'} entró a la matriz como ${d.numero}.`
        + ' Complete allá prioridad, responsable y fecha compromiso.')
    } catch (e: any) { setErrorGestion(e.message) }
    finally { setPasando(false) }
  }

  const eliminar = async (r: ReporteHSE) => {
    setBorrando(true)
    try {
      const res = await fetch(`/api/reportes-hse/${r.id}`, { method: 'DELETE' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorGestion(body.error ?? 'No fue posible eliminar'); return }
      setReportes(rs => rs.filter(x => x.id !== r.id))
      setPorBorrar(null); setAbierto(null)
    } finally { setBorrando(false) }
  }

  const alternar = (campo: 'tipos' | 'acciones_inmediatas', valor: string) => {
    const actual: string[] = borrador[campo] ?? []
    setBorrador(b => ({ ...b, [campo]: actual.includes(valor) ? actual.filter(x => x !== valor) : [...actual, valor] }))
  }

  const opciones = (campo: keyof ReporteHSE) =>
    [...new Set(reportes.map(r => (r[campo] as string | null)?.trim()).filter(Boolean) as string[])].sort()

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return reportes.filter(r => {
      if (q && !`${r.codigo ?? ''} ${r.reporta_nombre ?? ''} ${r.reporta_cedula ?? ''} ${r.descripcion ?? ''} ${r.lugar ?? ''}`
        .toLowerCase().includes(q)) return false
      if (fEstado && r.estado !== fEstado) return false
      if (fTipo && !(r.tipos ?? []).includes(fTipo)) return false
      if (fArea && (r.area?.trim() || 'Sin asignar') !== fArea) return false
      if (fCentro && (r.centro_trabajo?.trim() || 'Sin asignar') !== fCentro) return false
      if (fResp && (r.responsable_id ?? 'sin') !== fResp) return false
      if (fDesde && soloFecha(r.fecha_reporte) < fDesde) return false
      if (fHasta && soloFecha(r.fecha_reporte) > fHasta) return false
      return true
    })
  }, [reportes, busqueda, fEstado, fTipo, fArea, fCentro, fResp, fDesde, fHasta])

  const cuenta = (e: EstadoReporte) => visibles.filter(r => r.estado === e).length
  const hayFiltro = !!(busqueda || fEstado || fTipo || fArea || fCentro || fResp || fDesde || fHasta)

  if (cargando) return (
    <div className="flex flex-col items-center justify-center py-32 gap-3">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Cargando reportes…</p>
    </div>
  )
  if (error) return (
    <div className="max-w-xl mx-auto p-4"><div className="terra-card p-8 text-center">
      <p className="text-sm font-bold" style={{ color: '#EF4444' }}>{error}</p>
    </div></div>
  )

  return (
    <div className="p-4 pb-24 max-w-[1500px] mx-auto">

      <div className="flex items-start gap-3 mb-5">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(6,182,212,0.12)', color: '#06B6D4' }}>
          <FileText size={21} />
        </div>
        <div>
          <h1 className="text-xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            RePortal
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Tarjetas de reporte HSE enviadas por los trabajadores
          </p>
          {/* Dos maneras de cambiar el estado, y cuál manda en cada caso. */}
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)', maxWidth: 640 }}>
            El estado se cambia en <strong>Ver y gestionar</strong>. Si el reporte ya pasó a la
            Matriz de Mejoras, no se escribe aquí: sale del hallazgo —asignado, en proceso o
            cerrado— y se actualiza solo.
          </p>
        </div>
      </div>

      {/* ── Indicadores ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        {([
          ['Nuevos', cuenta('nuevo'), ESTADOS.nuevo.color, Inbox],
          ['En revisión', cuenta('en_revision'), ESTADOS.en_revision.color, Eye],
          ['En gestión', cuenta('en_gestion'), ESTADOS.en_gestion.color, Wrench],
          ['Cerrados', cuenta('cerrado'), ESTADOS.cerrado.color, CheckCircle],
          ['Total de reportes', visibles.length, 'var(--primary)', Layers],
        ] as [string, number, string, any][]).map(([label, valor, color, Icono]) => (
          <div key={label} className="terra-card p-4">
            <div className="flex items-center gap-2 mb-1">
              <Icono size={14} style={{ color }} />
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{label}</p>
            </div>
            <p className="text-2xl font-black" style={{ color, fontVariantNumeric: 'tabular-nums' }}>{valor}</p>
          </div>
        ))}
      </div>

      {/* ── Filtros ── */}
      <div className="terra-card p-3 mb-4">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar por n.º, trabajador, cédula o texto del reporte"
              className={`${sel} w-full`} style={{ paddingLeft: 30 }} />
          </div>
          <select value={fEstado} onChange={e => setFEstado(e.target.value)} className={sel}>
            <option value="">Todos los estados</option>
            {ESTADOS_GESTION.map(e => <option key={e} value={e}>{ESTADOS[e].label}</option>)}
          </select>
          <select value={fTipo} onChange={e => setFTipo(e.target.value)} className={sel}>
            <option value="">Todos los tipos</option>
            {TIPOS_REPORTE.map(t => <option key={t.id} value={t.id}>{t.titulo}</option>)}
          </select>
          <select value={fArea} onChange={e => setFArea(e.target.value)} className={sel}>
            <option value="">Todas las áreas</option>
            {opciones('area').map(o => <option key={o}>{o}</option>)}
          </select>
          <select value={fCentro} onChange={e => setFCentro(e.target.value)} className={sel}>
            <option value="">Todas las fincas</option>
            {opciones('centro_trabajo').map(o => <option key={o}>{o}</option>)}
          </select>
          <select value={fResp} onChange={e => setFResp(e.target.value)} className={sel}>
            <option value="">Todos los responsables</option>
            <option value="sin">Sin asignar</option>
            {responsables.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
          <input type="date" value={fDesde} onChange={e => setFDesde(e.target.value)} className={sel} title="Desde" />
          <input type="date" value={fHasta} onChange={e => setFHasta(e.target.value)} className={sel} title="Hasta" />
          {hayFiltro && (
            <button onClick={() => { setBusqueda(''); setFEstado(''); setFTipo(''); setFArea(''); setFCentro(''); setFResp(''); setFDesde(''); setFHasta('') }}
              className="text-xs font-bold px-3 py-2 rounded-lg"
              style={{ color: 'var(--primary)', border: '1px solid var(--border)' }}>Limpiar</button>
          )}
        </div>
      </div>

      {/* ── Bandeja ── */}
      <div className="terra-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ minWidth: 1150 }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>
                {['N.º', 'Fecha', 'Trabajador', 'Cédula', 'Área', 'Cargo', 'Finca / centro', 'Tipo', 'Descripción', 'Estado', 'Responsable', 'Acciones'].map(h => (
                  <th key={h} className="text-left px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
                    style={{ color: 'var(--text-faint)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.map(r => {
                const est = ESTADOS[(r.estado ?? 'nuevo') as EstadoReporte]
                return (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold whitespace-nowrap" style={{ color: 'var(--primary)' }}>{r.codigo}</td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>
                      {r.fecha_reporte ? new Date(r.fecha_reporte + 'T12:00:00').toLocaleDateString('es-CO') : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-semibold" style={{ color: 'var(--text)' }}>{r.reporta_nombre ?? '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-xs" style={{ color: 'var(--text-dim)' }}>{r.reporta_cedula ?? '—'}</td>
                    <td className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-dim)' }}>{r.area ?? '—'}</td>
                    <td className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-dim)' }}>{r.cargo ?? '—'}</td>
                    <td className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-dim)' }}>{r.centro_trabajo ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1" style={{ maxWidth: 180 }}>
                        {(r.tipos ?? []).map(t => (
                          <span key={t} className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                            style={{ background: `${COLOR_TIPO[t] ?? '#64748B'}18`, color: COLOR_TIPO[t] ?? '#64748B' }}>{t}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-dim)', maxWidth: 260 }}>
                      <span className="line-clamp-2">{r.descripcion}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-[11px] font-bold px-2 py-1 rounded-lg whitespace-nowrap"
                        style={{ background: `${est.color}1F`, color: est.color }}>{est.label}</span>
                      {/* Si está en la matriz, el estado no se escribe aquí: se
                          deduce del hallazgo. Decirlo evita que alguien lo
                          busque en un desplegable que ya no existe. */}
                      {(r as any).matriz_numero && (
                        <span className="block text-[10px] font-bold mt-1 whitespace-nowrap"
                          style={{ color: '#6366F1' }}>
                          según {(r as any).matriz_numero}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap"
                      style={{ color: r.responsable_nombre ? 'var(--text)' : 'var(--text-faint)' }}>
                      {r.responsable_nombre ?? 'Sin asignar'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        <button onClick={() => abrir(r)}
                          className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 whitespace-nowrap"
                          style={{ border: '1px solid var(--border)', color: 'var(--primary)' }}>
                          <Eye size={11} /> Ver y gestionar
                        </button>
                        <button onClick={() => exportarTarjetaFR54(r)}
                          className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1"
                          style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          <Download size={11} /> PDF
                        </button>
                        {puedeEliminar && (
                          <button onClick={() => setPorBorrar(r)} title="Eliminar este reporte"
                            className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1"
                            style={{ border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!visibles.length && (
                <tr><td colSpan={12} className="px-3 py-12 text-center text-sm" style={{ color: 'var(--text-faint)' }}>
                  {reportes.length ? 'Ningún reporte coincide con los filtros.' : 'Todavía no hay reportes de los trabajadores.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Confirmación de borrado ── */}
      {porBorrar && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.65)' }} >
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
            onClick={e => e.stopPropagation()} className="terra-card w-full max-w-md p-5">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}>
                <AlertTriangle size={19} />
              </div>
              <div>
                <p className="text-base font-black" style={{ color: 'var(--text)' }}>
                  Eliminar el reporte {porBorrar.codigo}
                </p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-dim)' }}>
                  Se borra la tarjeta de {porBorrar.reporta_nombre} y toda su trazabilidad.
                  No hay papelera: esto no se puede deshacer. El trabajador dejará de verlo en RePortal.
                </p>
                {/* El registro de la matriz salió de este reporte: se va con él,
                    si no quedaría un hallazgo sin de dónde salió. */}
                {(porBorrar as any).matriz_numero && (
                  <p className="text-xs font-bold mt-2" style={{ color: '#EF4444' }}>
                    También se borrará {(porBorrar as any).matriz_numero} de la Matriz de Mejoras,
                    con todo su seguimiento.
                  </p>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl mb-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
              <p className="text-xs line-clamp-3" style={{ color: 'var(--text)' }}>{porBorrar.descripcion}</p>
            </div>

            {errorGestion && <p className="text-xs font-bold mb-3" style={{ color: '#EF4444' }}>{errorGestion}</p>}

            <div className="flex gap-2 justify-end">
              <button onClick={() => setPorBorrar(null)} disabled={borrando}
                className="text-xs font-bold px-4 py-2.5 rounded-xl"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cancelar
              </button>
              <button onClick={() => eliminar(porBorrar)} disabled={borrando}
                className="text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5"
                style={{ background: '#EF4444', color: '#fff' }}>
                {borrando ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                {borrando ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ── Detalle y trámite ── */}
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
          style={{ background: 'rgba(0,0,0,0.6)' }} >
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            onClick={e => e.stopPropagation()} className="terra-card w-full max-w-4xl my-8 p-5">

            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-base font-black font-mono" style={{ color: 'var(--text)' }}>{abierto.codigo}</p>
                <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
                  Tarjeta de reporte HSE · {abierto.reporta_nombre}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <button onClick={() => exportarTarjetaFR54(abierto)}
                  className="terra-btn-outline flex items-center gap-1.5" style={{ padding: '7px 12px', fontSize: 12 }}>
                  <Download size={12} /> Descargar reporte
                </button>
                {puedeCorregir && (
                  <button onClick={() => setCorrigiendo(v => !v)}
                    className="flex items-center gap-1.5 rounded-lg font-bold"
                    style={{ padding: '7px 12px', fontSize: 12,
                      border: `1px solid ${corrigiendo ? '#F59E0B' : 'var(--border)'}`,
                      background: corrigiendo ? 'rgba(245,158,11,0.12)' : 'transparent',
                      color: corrigiendo ? '#F59E0B' : 'var(--text-dim)' }}>
                    <Pencil size={12} /> {corrigiendo ? 'Dejar de corregir' : 'Corregir tarjeta'}
                  </button>
                )}
                {puedeEliminar && (
                  <button onClick={() => setPorBorrar(abierto)}
                    className="flex items-center gap-1.5 rounded-lg font-bold"
                    style={{ padding: '7px 12px', fontSize: 12, border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
                    <Trash2 size={12} /> Eliminar
                  </button>
                )}
                <button onClick={() => setAbierto(null)} style={{ color: 'var(--text-faint)' }}><X size={18} /></button>
              </div>
            </div>

            {/* Lo que envió el trabajador. Normalmente es de solo lectura; quien
                pueda corregir lo enmienda cuando quedó mal diligenciado. */}
            <p className="text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ color: corrigiendo ? '#F59E0B' : 'var(--text-faint)' }}>
              {corrigiendo
                ? 'Corrigiendo la tarjeta · cada cambio queda en la trazabilidad'
                : 'Lo que reportó el trabajador · no se modifica'}
            </p>

            {corrigiendo ? (
              <div className="p-4 rounded-xl space-y-3"
                style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.35)' }}>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>Fecha del reporte</p>
                    <input type="date" className={inp} value={borrador.fecha_reporte ?? ''}
                      onChange={e => setBorrador(b => ({ ...b, fecha_reporte: e.target.value }))} />
                  </div>
                  <div>
                    <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>Lugar</p>
                    <input className={inp} value={borrador.lugar ?? ''}
                      onChange={e => setBorrador(b => ({ ...b, lugar: e.target.value }))} />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>1. Tipo de reporte</p>
                  <div className="flex flex-wrap gap-1.5">
                    {TIPOS_REPORTE.map(tp => {
                      const activo = (borrador.tipos ?? []).includes(tp.id)
                      return (
                        <button key={tp.id} onClick={() => alternar('tipos', tp.id)}
                          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                          style={activo
                            ? { background: `${tp.color}1F`, color: tp.color, border: `1.5px solid ${tp.color}` }
                            : { background: 'var(--bg-surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                          {activo && '✓ '}{tp.id}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>2. ¿Qué sucedió?</p>
                  <textarea rows={4} className={`${inp} resize-none`} value={borrador.descripcion ?? ''}
                    onChange={e => setBorrador(b => ({ ...b, descripcion: e.target.value }))} />
                </div>

                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>3. Acción inmediata</p>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {ACCIONES_INMEDIATAS.map(ac => {
                      const activo = (borrador.acciones_inmediatas ?? []).includes(ac)
                      return (
                        <button key={ac} onClick={() => alternar('acciones_inmediatas', ac)}
                          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                          style={activo
                            ? { background: 'rgba(16,185,129,0.12)', color: '#10B981', border: '1.5px solid #10B981' }
                            : { background: 'var(--bg-surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                          {activo && '✓ '}{ac}
                        </button>
                      )
                    })}
                  </div>
                  <textarea rows={2} className={`${inp} resize-none`} placeholder="¿Otra acción o sugerencia?"
                    value={borrador.otra_accion ?? ''}
                    onChange={e => setBorrador(b => ({ ...b, otra_accion: e.target.value }))} />
                </div>

                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>4. Sugerencia de mejora o intervención</p>
                  <textarea rows={3} className={`${inp} resize-none`} value={borrador.sugerencia_mejora ?? ''}
                    onChange={e => setBorrador(b => ({ ...b, sugerencia_mejora: e.target.value }))} />
                </div>

                <p className="text-[11px]" style={{ color: '#F59E0B' }}>
                  Los cambios se guardan con el botón <strong>Guardar gestión</strong>, al final.
                </p>
              </div>
            ) : (
              <TarjetaHSE r={abierto} />
            )}

            {/* Lo que respondió el responsable de la acción.

                Va en solo lectura y antes de la gestión de SST: es la
                declaración de quien ejecutó, y quien verifica no la reescribe.
                Si algo quedó mal dicho, se le pide a él que lo corrija. */}
            {abierto.ejecucion_at && (
              <div className="mt-6 p-4 rounded-xl"
                style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.3)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <Wrench size={15} style={{ color: '#6366F1' }} />
                  <p className="text-sm font-black" style={{ color: 'var(--text)' }}>Lo que hizo el responsable</p>
                </div>
                <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--text)' }}>
                  {abierto.ejecucion_descripcion}
                </p>
                <p className="text-[11px] mt-2" style={{ color: 'var(--text-dim)' }}>
                  {abierto.ejecutado_por_nombre ?? 'Sin nombre'} ·{' '}
                  {new Date(abierto.ejecucion_at).toLocaleDateString('es-CO', {
                    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
                  })}
                </p>
              </div>
            )}

            {/* Cuando ya entró a la matriz, allá se gestiona.

                Tener los mismos campos en dos pantallas es doble trabajo y, lo
                peor, dos versiones de la verdad. La matriz es la que manda: el
                estado que ve el trabajador se deriva del hallazgo. */}
            {(abierto as any).matriz_numero ? (
              <div className="mt-6 p-4 rounded-xl"
                style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.35)' }}>
                <div className="flex items-center gap-2 mb-1">
                  <Wrench size={15} style={{ color: '#6366F1' }} />
                  <p className="text-sm font-black" style={{ color: 'var(--text)' }}>
                    Se gestiona en la Matriz de Mejoras como {(abierto as any).matriz_numero}
                  </p>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
                  El responsable, la fecha comprometida y el cierre se ponen allá, en el hallazgo.
                  Lo que pase en la matriz es lo que ve quien reportó.
                  {abierto.responsable_nombre ? ` Hoy está a cargo de ${abierto.responsable_nombre}.` : ''}
                </p>
                {(abierto as any).hallazgo_estado && (
                  <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
                    El hallazgo está <strong>{String((abierto as any).hallazgo_estado).toLowerCase()}</strong>
                    {abierto.fecha_compromiso
                      ? `, comprometido para el ${new Date(String(abierto.fecha_compromiso).slice(0,10) + 'T12:00:00').toLocaleDateString('es-CO')}.`
                      : '.'}
                  </p>
                )}
                <a href={`/dashboard/gestion-sst/matriz?q=${(abierto as any).matriz_numero}`}
                  className="inline-flex items-center gap-1.5 mt-3 px-3 py-2 rounded-lg text-xs font-bold"
                  style={{ background: '#6366F1', color: '#fff' }}>
                  Abrir {(abierto as any).matriz_numero} en la Matriz
                </a>
              </div>
            ) : (
            /* Lo que agrega SST */
            <div className="mt-6 p-4 rounded-xl" style={{ background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.3)' }}>
              <div className="flex items-center gap-2 mb-3">
                <Wrench size={15} style={{ color: '#06B6D4' }} />
                <p className="text-sm font-black" style={{ color: 'var(--text)' }}>Gestión de SST</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>Estado</p>
                  <select className={inp} value={borrador.estado ?? 'nuevo'}
                    onChange={e => setBorrador(b => ({ ...b, estado: e.target.value }))}>
                    {ESTADOS_GESTION.map(e => <option key={e} value={e}>{ESTADOS[e].label}</option>)}
                  </select>
                </div>
                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>Responsable de la gestión</p>
                  <select className={inp} value={borrador.responsable_id ?? ''}
                    onChange={e => setBorrador(b => ({ ...b, responsable_id: e.target.value }))}>
                    <option value="">Sin asignar</option>
                    {responsables.map(r => <option key={r.id} value={r.id}>{r.nombre}{r.cargo ? ` · ${r.cargo}` : ''}</option>)}
                  </select>
                </div>
                {([
                  ['fecha_asignacion', 'Fecha de asignación'],
                  ['fecha_compromiso', 'Fecha comprometida (para cuándo)'],
                  ['fecha_gestion', 'Fecha de gestión'],
                  ['fecha_cierre', 'Fecha de cierre'],
                  ['recibe_nombre', 'Nombre de quien recibe la solicitud'],
                  ['matriz_mejoras_num', 'N.º de seguimiento en Matriz de Mejoras'],
                ] as [string, string][]).map(([campo, label]) => (
                  <div key={campo}>
                    <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>{label}</p>
                    <input type={campo.startsWith('fecha') ? 'date' : 'text'} className={inp}
                      value={borrador[campo] ?? ''}
                      onChange={e => setBorrador(b => ({ ...b, [campo]: e.target.value }))} />
                  </div>
                ))}
                {/* Devolver no es rechazar: es pedir el dato que falta.

                    Un «puentes» a secas no se puede gestionar, y dejarlo
                    quieto en la bandeja es peor que preguntar. */}
                {borrador.estado === 'devuelto' && (
                  <div className="sm:col-span-2 p-3 rounded-xl"
                    style={{ background: 'rgba(236,72,153,0.07)', border: '1px solid rgba(236,72,153,0.35)' }}>
                    <p className="text-xs font-bold mb-1.5" style={{ color: '#EC4899' }}>
                      ¿Qué falta para poder gestionarlo?
                    </p>
                    <textarea rows={2} className={`${inp} resize-none`}
                      placeholder="Ej.: ¿Cuáles puentes? ¿En qué lote? ¿Están rotos o no existen?"
                      value={borrador.motivo_devolucion ?? ''}
                      onChange={e => setBorrador(b => ({ ...b, motivo_devolucion: e.target.value }))} />
                    <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-dim)' }}>
                      Esto le aparece a quien reportó, en su pantalla de RePortal, para que responda.
                      Al responder, el reporte vuelve solo a esta bandeja.
                    </p>
                  </div>
                )}

                {/* Lo que respondió, si ya respondió. */}
                {abierto.ampliacion && (
                  <div className="sm:col-span-2 p-3 rounded-xl"
                    style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.3)' }}>
                    <p className="text-xs font-bold mb-1" style={{ color: '#10B981' }}>
                      Lo que aclaró {abierto.reporta_nombre}
                    </p>
                    <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--text)' }}>
                      {abierto.ampliacion}
                    </p>
                  </div>
                )}

                {([
                  ['observaciones_sst', 'Observaciones de SST'],
                  ['accion_intervencion', 'Acción o intervención realizada'],
                  ['observaciones_cierre', 'Observaciones de cierre'],
                ] as [string, string][]).map(([campo, label]) => (
                  <div key={campo} className="sm:col-span-2">
                    <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text)' }}>{label}</p>
                    <textarea rows={3} className={`${inp} resize-none`} value={borrador[campo] ?? ''}
                      onChange={e => setBorrador(b => ({ ...b, [campo]: e.target.value }))} />
                  </div>
                ))}
              </div>

              {/* Pasarlo a la matriz sin salir de aquí.

                  Antes había que irse a la Matriz de Mejoras, buscarlo en el
                  panel de pendientes y pasarlo allá. Teniéndolo abierto, que
                  toque dar un rodeo es la razón por la que las cosas se
                  quedan sin pasar. */}
              <div className="mt-4 p-3 rounded-xl"
                style={{ background: 'rgba(99,102,241,0.06)', border: '1px dashed rgba(99,102,241,0.4)' }}>
                <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                  ¿Esto es una mejora que hay que ejecutar?
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                  Pásela a la Matriz de Mejoras y desde allá se gestiona: el estado de este
                  reporte pasa a salir del hallazgo y quien reportó ve el avance.
                </p>
                <button onClick={pasarALaMatriz} disabled={pasando}
                  className="mt-2 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-60"
                  style={{ background: '#6366F1', color: '#fff' }}>
                  {pasando ? 'Pasando…' : 'Pasar a la Matriz de Mejoras'}
                </button>
              </div>

              <div className="flex items-center gap-2 mt-3">
                {errorGestion && <p className="text-xs font-bold" style={{ color: '#EF4444' }}>{errorGestion}</p>}
                {guardado && (
                  <p className="text-xs font-bold flex items-center gap-1" style={{ color: '#10B981' }}>
                    <CheckCircle size={12} /> Guardado
                  </p>
                )}
                <div className="flex-1" />
                <button onClick={guardarGestion} disabled={guardando}
                  className="terra-btn flex items-center gap-1.5 font-bold" style={{ padding: '10px 18px', fontSize: 13 }}>
                  {guardando ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {guardando ? 'Guardando…' : 'Guardar gestión'}
                </button>
              </div>
            </div>
            )}

            {/* Trazabilidad */}
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5" style={{ color: 'var(--text-faint)' }}>
                <History size={12} /> Trazabilidad
              </p>
              {!bitacora.length && (
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
                  Todavía no hay movimientos administrativos sobre este reporte.
                </p>
              )}
              <div className="space-y-1.5">
                {bitacora.map(ev => (
                  <div key={ev.id} className="p-2.5 rounded-lg text-xs"
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                    <p style={{ color: 'var(--text)' }}>
                      <strong>{ev.user_name ?? 'Alguien'}</strong> · {ev.accion}
                      <span style={{ color: 'var(--text-faint)' }}> · {new Date(ev.created_at).toLocaleString('es-CO')}</span>
                    </p>
                    {!!ev.detalle?.cambios?.length && (
                      <ul className="mt-1 space-y-0.5">
                        {ev.detalle.cambios.map((c: any, i: number) => (
                          <li key={i} style={{ color: 'var(--text-dim)' }}>
                            {c.campo}: <span style={{ color: 'var(--text-faint)' }}>{String(c.antes ?? '—')}</span> → <strong style={{ color: 'var(--text)' }}>{String(c.ahora ?? '—')}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
