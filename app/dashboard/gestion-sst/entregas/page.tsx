'use client'

/**
 * Entregas al trabajador.
 *
 * Nació por la bebida hidratante de los que fumigan, pero no se hizo para la
 * bebida: entregar un EPP, la dotación o el protector solar es exactamente lo
 * mismo, y quien entrega define qué entrega.
 *
 * El formato en papel era largo porque el papel no sabe quién es nadie: había
 * que escribir nombre, cédula, cargo y área en cada entrega. Aquí la persona
 * ya existe, así que una entrega son cuatro datos y tres toques.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import {
  Package, Plus, Loader2, Search, Check, X, Trash2, Download,
  Settings2, CalendarDays, PenLine, AlertCircle, FileText, History,
  ChevronDown, ChevronRight, FileSpreadsheet, List, Users,
} from 'lucide-react'
import type { jsPDF } from 'jspdf'
import { tienePermiso } from '@/lib/permisos'
import CatalogoItems from '@/components/entregas/CatalogoItems'

interface Tipo {
  id: string
  nombre: string
  descripcion: string | null
  referencia: string | null
  unidad: string
  periodicidad: 'diaria' | 'semanal' | 'mensual' | 'ninguna'
  activo: boolean
  // La ficha del ítem; la pantalla usa la cantidad sugerida y muestra el resto.
  categoria?: string | null
  especificacion?: string | null
  talla?: string | null
  proveedor?: string | null
  vida_util_dias?: number | null
  instrucciones?: string | null
  cantidad_sugerida?: number | null
  creado_por_nombre?: string | null
  created_at?: string
  actualizado_por_nombre?: string | null
  updated_at?: string | null
  entregas?: number
}

interface Entrega {
  id: string
  user_id: string
  nombre: string
  cedula: string
  cargo: string
  area: string
  cantidad: number
  referencia: string | null
  entregado_at: string
  entregado_por_nombre: string | null
  observacion: string | null
  elemento?: string
  unidad?: string
  tiene_firma: boolean
  confirmado_at: string | null
}

interface Persona {
  id: string
  name: string
  cedula: string | null
  cargo: string | null
  area: string | null
}

const PERIODOS: Record<string, string> = {
  diaria: 'Un día',
  semanal: 'Una semana',
  mensual: 'Un mes',
  ninguna: 'Sin periodicidad',
}

const inp = 'px-3 py-2 rounded-lg text-sm outline-none w-full'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

/** Hoy en Colombia, 'YYYY-MM-DD'. */
function hoyCol(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Hace treinta días, que es la ventana con la que abre la pantalla. */
function haceUnMes(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000 - 30 * 86400000).toISOString().slice(0, 10)
}

/** La hora de ahora en Colombia, 'HH:MM', para proponerla en el registro. */
function horaCol(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(11, 16)
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

function fecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}

/**
 * El mes que cubre el rango, solo si lo cubre entero: del día 1 al último, o
 * del día 1 a hoy cuando es el mes en curso. Si no, el campo queda vacío para
 * no mostrar un mes que no es el periodo que se está viendo.
 */
function mesDelRango(desde: string, hasta: string): string {
  const m = desde.slice(0, 7)
  if (!desde.endsWith('-01') || hasta.slice(0, 7) !== m) return ''
  if (hasta === hoyCol()) return m
  const ultimo = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()
  return hasta.slice(8) === String(ultimo).padStart(2, '0') ? m : ''
}

/** Una fecha 'YYYY-MM-DD' escrita en palabras: «1 de diciembre de 2026». */
function fechaLarga(dia: string): string {
  return new Date(`${dia}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function EntregasPage() {
  const { data: session } = useSession()
  const usuario = session?.user as { role?: string; permissions?: string[] | null } | undefined
  const puedeRegistrar = !!usuario?.role
    && tienePermiso(usuario.role, usuario.permissions, 'sst.entregas.registrar')

  /** Cómo se presenta quien entrega, según la cuenta con la que entró. */
  const prefijoDeOficio = usuario?.role === 'almacen' ? 'Almacenista- '
    : usuario?.role === 'analista_sst' || usuario?.role === 'admin' || usuario?.role === 'superadmin'
      ? 'SST- '
      : ''

  const [tipos, setTipos] = useState<Tipo[]>([])
  // Se abre en «todos los entregables»: con 77 referencias en el catálogo,
  // arrancar en la primera de la lista dejaba la pantalla vacía y parecía que
  // no se hubiera entregado nada.
  const [tipoId, setTipoId] = useState('todos')
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [recientes, setRecientes] = useState<Record<string, string>>({})
  const [desde, setDesde] = useState(haceUnMes())
  const [hasta, setHasta] = useState(hoyCol())
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [entregando, setEntregando] = useState(false)
  // Buscar y filtrar sin salir de la pantalla: es la trazabilidad del día a
  // día, la que evita tener que sacar un PDF para saber qué pasó.
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'todas' | 'confirmadas' | 'pendientes'>('todas')
  const [editandoTipos, setEditandoTipos] = useState(false)
  // Cuando se pide registrar sin haber escogido qué se entrega.
  const [pidaTipo, setPidaTipo] = useState(false)
  const selectorTipo = useRef<HTMLSelectElement>(null)
  // Para el encabezado del formato de la empresa.
  const [empresa, setEmpresa] = useState('AgroVenture Capital')
  const [logo, setLogo] = useState<string | null>(null)
  // Cómo se ve la lista: plana, como siempre, o agrupada por persona.
  const [vista, setVista] = useState<'lista' | 'persona'>('lista')
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  // La persona cuyo formato AVC-FR06 se está viendo antes de bajarlo.
  const [visor, setVisor] = useState<{ user_id: string; nombre: string } | null>(null)
  const [bajandoKardex, setBajandoKardex] = useState(false)
  // El diálogo para escoger el periodo del kardex antes de bajarlo.
  const [kardexAbierto, setKardexAbierto] = useState(false)

  useEffect(() => {
    fetch('/api/companies')
      .then(r => (r.ok ? r.json() : []))
      .then((d: any[]) => {
        if (d?.[0]?.name) setEmpresa(d[0].name)
        if (d?.[0]?.logo_url) setLogo(d[0].logo_url)
      })
      .catch(() => {})
  }, [])

  /** Los entregables por categoría, para el selector. */
  const porCategoria = useMemo(() => {
    const m = new Map<string, Tipo[]>()
    for (const t of tipos) {
      const k = t.categoria?.trim() || 'Sin categoría'
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(t)
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'))
  }, [tipos])

  const verTodos = tipoId === 'todos'
  const tipo = useMemo(
    () => (verTodos
      ? { id: 'todos', nombre: 'Todos los entregables', descripcion: null, referencia: null, unidad: '', periodicidad: 'ninguna' as const, activo: true }
      : tipos.find(t => t.id === tipoId) ?? null),
    [tipos, tipoId, verTodos])

  useEffect(() => {
    fetch('/api/entregas/tipos')
      .then(r => (r.ok ? r.json() : []))
      .then((d: Tipo[]) => {
        setTipos(d)
        if (!d.length) setCargando(false)
      })
      .catch(() => setCargando(false))
  }, [])

  const cargar = useCallback(async () => {
    if (!tipoId) return
    setCargando(true); setError(null)
    try {
      const r = await fetch(`/api/entregas?tipo_id=${tipoId}&desde=${desde}&hasta=${hasta}`)
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setEntregas(d.entregas ?? [])
      setRecientes(d.recientes ?? {})
    } catch (e: any) {
      setError(e.message)
    }
    setCargando(false)
  }, [tipoId, desde, hasta])

  useEffect(() => { cargar() }, [cargar])

  /** Un mes completo, de su primer día al último, sin pasar de hoy. */
  function elegirMes(m: string) {
    if (!/^\d{4}-\d{2}$/.test(m)) return
    const [y, mo] = m.split('-').map(Number)
    const ultimo = new Date(Date.UTC(y, mo, 0)).getUTCDate()
    const fin = `${m}-${String(ultimo).padStart(2, '0')}`
    setDesde(`${m}-01`)
    setHasta(fin > hoyCol() ? hoyCol() : fin)
  }

  function alternarAbierta(userId: string) {
    setAbiertas(prev => {
      const s = new Set(prev)
      if (s.has(userId)) s.delete(userId); else s.add(userId)
      return s
    })
  }

  /** El kardex de un periodo en Excel: todos los elementos, solo salidas. Devuelve si salió bien. */
  async function bajarKardex(d: string, h: string): Promise<boolean> {
    setBajandoKardex(true)
    let ok = false
    try {
      const r = await fetch(`/api/entregas/kardex?desde=${d}&hasta=${h}`)
      if (!r.ok) {
        const j = await r.json().catch(() => ({}))
        throw new Error(j.error || 'No se pudo armar el kardex')
      }
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = `KARDEX_ENTREGAS_${d}_a_${h}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      ok = true
    } catch (e: any) {
      alert(e.message)
    }
    setBajandoKardex(false)
    return ok
  }

  async function borrar(e: Entrega) {
    if (!window.confirm(`¿Quitar la entrega a ${e.nombre}? Queda como si no se le hubiera entregado.`)) return
    const r = await fetch(`/api/entregas?id=${e.id}`, { method: 'DELETE' })
    if (r.ok) cargar()
  }

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return entregas.filter(e => {
      if (filtro === 'confirmadas' && !e.confirmado_at) return false
      if (filtro === 'pendientes' && e.confirmado_at) return false
      if (!q) return true
      return `${e.nombre} ${e.cedula} ${e.cargo} ${e.area} ${e.elemento ?? ''} ${e.referencia ?? ''} ${e.entregado_por_nombre ?? ''}`
        .toLowerCase().includes(q)
    })
  }, [entregas, busca, filtro])

  const total = entregas.reduce((s, e) => s + e.cantidad, 0)
  const personas = new Set(entregas.map(e => e.user_id)).size
  const sinFirma = entregas.filter(e => !e.tiene_firma).length
  const sinConfirmar = entregas.filter(e => !e.confirmado_at).length

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      {/* ── Encabezado ── */}
      <div className="flex items-start gap-3 flex-wrap">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(36,60,44,0.10)', border: '1px solid rgba(36,60,44,0.25)' }}>
          <Package size={18} style={{ color: '#243C2C' }} />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Entregas
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Bebida hidratante, EPP, dotación · se registra cuando se entrega
          </p>
        </div>
        {puedeRegistrar && (
          <button onClick={() => setEditandoTipos(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <Settings2 size={13} /> Catálogo de ítems
          </button>
        )}
      </div>

      {tipos.length === 0 && !cargando ? (
        <div className="terra-card p-10 text-center">
          <Package size={30} className="mx-auto mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>Todavía no hay nada definido</p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
            Primero diga qué se entrega: la bebida hidratante, un respirador, la dotación…
          </p>
          {puedeRegistrar && (
            <button onClick={() => setEditandoTipos(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
              style={{ background: '#243C2C', color: '#fff' }}>
              <Plus size={14} /> Definir el primero
            </button>
          )}
        </div>
      ) : (
        <>
          {/* ── Qué y cuándo se está mirando ── */}
          <div className="terra-card p-4 flex items-end gap-3 flex-wrap">
            <div className="flex-1" style={{ minWidth: 200 }}>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Entregable</label>
              <select ref={selectorTipo} value={tipoId}
                onChange={e => { setTipoId(e.target.value); setPidaTipo(false) }}
                className={inp}
                style={pidaTipo ? { ...estilo, border: '1px solid #F59E0B' } : estilo}>
                {/* El formato de la empresa es por trabajador y cruza
                    elementos distintos, así que hay que poder verlo todo. */}
                <option value="todos">Todos los entregables</option>
                {/* Agrupado por categoría: con ochenta referencias —una por
                    talla— una lista plana no se maneja. */}
                {porCategoria.map(([cat, items]) => (
                  <optgroup key={cat} label={cat}>
                    {items.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </optgroup>
                ))}
              </select>
              {pidaTipo && (
                <p className="text-[11px] mt-1 font-semibold" style={{ color: '#B45309' }}>
                  Escoge primero qué vas a entregar.
                </p>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Desde</label>
              <input type="date" value={desde} max={hasta} onChange={e => setDesde(e.target.value)}
                className={inp} style={{ ...estilo, width: 150 }} />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Hasta</label>
              <input type="date" value={hasta} min={desde} max={hoyCol()} onChange={e => setHasta(e.target.value)}
                className={inp} style={{ ...estilo, width: 150 }} />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Mes</label>
              <input type="month" value={mesDelRango(desde, hasta)} onChange={e => elegirMes(e.target.value)}
                className={inp} style={{ ...estilo, width: 150 }} />
            </div>
            <button onClick={() => { setDesde(hoyCol()); setHasta(hoyCol()) }}
              className="text-xs font-semibold px-3 py-2 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
              <CalendarDays size={13} className="inline mr-1" /> Hoy
            </button>
            {/* El kardex sale del periodo que se ve arriba, de todos los elementos. */}
            <button onClick={() => setKardexAbierto(true)} disabled={bajandoKardex}
              title={`Kardex de salidas del ${fechaLarga(desde)} al ${fechaLarga(hasta)}`}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-50"
              style={{ border: '1px solid #243C2C', color: '#243C2C', background: 'var(--bg)' }}>
              {bajandoKardex ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />}
              Kardex en Excel
            </button>
            {puedeRegistrar && (
              // Estando en «todos los entregables» no se sabe qué se entrega,
              // pero el botón no puede desaparecer: se pide escoger el ítem.
              <button onClick={() => {
                setPidaTipo(false); setEntregando(true)
              }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
                style={{ background: '#243C2C', color: '#fff' }}>
                <Plus size={14} /> Registrar entrega
              </button>
            )}
          </div>

          {/* ── Lo del periodo ── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Dato valor={personas} rotulo="Personas" color="#243C2C" />
            <Dato valor={`${total} ${tipo?.unidad ?? ''}`} rotulo="Entregado" color="#10B981" />
            <Dato valor={entregas.length} rotulo="Registros" color="#60A5FA" />
            <Dato valor={sinConfirmar} rotulo="Sin confirmar" color={sinConfirmar ? '#F59E0B' : '#10B981'}
              nota={sinConfirmar ? 'el trabajador no lo ha aceptado' : 'todas aceptadas'} />
          </div>

          {tipo?.referencia && (
            <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
              Referencia por defecto: <strong style={{ color: 'var(--text-dim)' }}>{tipo.referencia}</strong>
            </p>
          )}

          {/* ── Buscar y filtrar: la trazabilidad sin sacar un PDF ── */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex gap-1 p-1 rounded-xl"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {([
                { id: 'lista', label: 'Lista', icono: <List size={12} /> },
                { id: 'persona', label: 'Por trabajador', icono: <Users size={12} /> },
              ] as const).map(v => (
                <button key={v.id} onClick={() => setVista(v.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                  style={vista === v.id
                    ? { background: '#243C2C', color: '#fff' }
                    : { color: 'var(--text-dim)' }}>
                  {v.icono} {v.label}
                </button>
              ))}
            </div>
            <div className="relative flex-1" style={{ minWidth: 220 }}>
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-faint)' }} />
              <input value={busca} onChange={e => setBusca(e.target.value)}
                placeholder="Buscar por trabajador, cédula, ítem, referencia o quién entregó…"
                className={inp + ' pl-9'} style={estilo} />
            </div>
            <div className="flex gap-1 p-1 rounded-xl"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {([
                { id: 'todas', label: 'Todas' },
                { id: 'confirmadas', label: 'Confirmadas' },
                { id: 'pendientes', label: 'Sin confirmar' },
              ] as const).map(f => (
                <button key={f.id} onClick={() => setFiltro(f.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                  style={filtro === f.id
                    ? { background: '#243C2C', color: '#fff' }
                    : { color: 'var(--text-dim)' }}>
                  {f.label}
                </button>
              ))}
            </div>
            {/* Todo lo que se ha entregado alguna vez, no solo lo del día. */}
            <button onClick={() => { setDesde('2020-01-01'); setHasta(hoyCol()) }}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
              <History size={13} /> Todo el histórico
            </button>
          </div>

          {/* ── La tabla ── */}
          <div className="terra-card overflow-hidden">
            {cargando ? (
              <div className="flex justify-center py-14">
                <Loader2 size={20} className="animate-spin" style={{ color: 'var(--primary)' }} />
              </div>
            ) : error ? (
              <p className="text-sm p-6 text-center" style={{ color: '#EF4444' }}>{error}</p>
            ) : visibles.length === 0 ? (
              <div className="py-14 text-center">
                <Package size={28} className="mx-auto mb-2" style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm font-semibold" style={{ color: 'var(--text-dim)' }}>
                  Sin entregas en estas fechas
                </p>
                <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
                  Si ese día no se aplicó, no tiene por qué haberlas.
                </p>
              </div>
            ) : vista === 'persona' ? (
              <PorPersona entregas={visibles} abiertas={abiertas}
                onAlternar={alternarAbierta} onFormato={p => setVisor(p)} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs" style={{ minWidth: 700 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      {['Trabajador', 'Cargo', 'Cantidad', 'Referencia', 'Entregado', 'Quién entregó', 'Confirmó', ''].map(h => (
                        <th key={h} className="text-left px-3 py-2.5 font-bold"
                          style={{ color: 'var(--text-faint)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((e, i) => (
                      <tr key={e.id}
                        style={{ borderBottom: '1px solid var(--border)', background: i % 2 ? 'rgba(255,255,255,0.015)' : 'transparent' }}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold" style={{ color: 'var(--text)' }}>{e.nombre}</p>
                          <p className="text-[10px] font-mono" style={{ color: 'var(--text-faint)' }}>{e.cedula}</p>
                        </td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{e.cargo || '—'}</td>
                        <td className="px-3 py-2.5 font-bold" style={{ color: 'var(--text)' }}>
                          {e.cantidad} {e.unidad || tipo?.unidad}
                          {verTodos && e.elemento && (
                            <span className="block text-[10px] font-normal" style={{ color: 'var(--text-dim)' }}>
                              {e.elemento}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{e.referencia || '—'}</td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>
                          {fecha(e.entregado_at)} · {hora(e.entregado_at)}
                          {!e.tiene_firma && (
                            <span className="ml-1.5 text-[10px] font-bold" style={{ color: '#F59E0B' }}
                              title="Esta persona no tiene firma registrada, así que el soporte sale sin ella">
                              sin firma
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>
                          {e.entregado_por_nombre || '—'}
                        </td>
                        {/* La otra mitad de la trazabilidad: que él diga que
                            lo recibió, no solo que nosotros lo entregamos. */}
                        <td className="px-3 py-2.5">
                          {e.confirmado_at ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
                              style={{ background: 'rgba(16,185,129,0.12)', color: '#10B981' }}
                              title={`Confirmado el ${new Date(e.confirmado_at).toLocaleString('es-CO')}`}>
                              ✓ {fecha(e.confirmado_at)}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
                              style={{ background: 'rgba(245,158,11,0.12)', color: '#B45309' }}
                              title="El trabajador todavía no ha confirmado que lo recibió">
                              sin confirmar
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            {/* El formato de la empresa es por trabajador. Se ve
                                primero, y de ahí se descarga. */}
                            <button onClick={() => setVisor({ user_id: e.user_id, nombre: e.nombre })}
                              title={`Ver el formato AVC-FR06 de ${e.nombre}`}
                              className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
                              <FileText size={13} />
                            </button>
                            {puedeRegistrar && (
                              <button onClick={() => borrar(e)} title="Quitar esta entrega"
                                className="p-1.5 rounded-lg" style={{ color: '#EF4444' }}>
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {visibles.length > 0 && (
            <button onClick={() => descargarSoporte(visibles, tipo!, desde, hasta)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
              <Download size={13} /> Soporte en PDF
            </button>
          )}
        </>
      )}

      {entregando && (
        <DialogoEntrega
          tipo={verTodos ? null : (tipo ?? null)}
          tipos={tipos.filter(t => t.activo)}
          recientes={recientes}
          prefijoDeOficio={prefijoDeOficio}
          onCerrar={() => setEntregando(false)}
          onListo={() => { setEntregando(false); cargar() }}
        />
      )}

      {visor && (
        <VisorFR06 persona={visor} desde={desde} hasta={hasta} empresa={empresa} logo={logo}
          onCerrar={() => setVisor(null)} />
      )}

      {kardexAbierto && (
        <DialogoKardex desdeInicial={desde} hastaInicial={hasta} descargando={bajandoKardex}
          onCerrar={() => setKardexAbierto(false)}
          onDescargar={async (d, h) => { if (await bajarKardex(d, h)) setKardexAbierto(false) }} />
      )}

      {editandoTipos && (
        <CatalogoItems
          items={tipos as any}
          onCerrar={() => setEditandoTipos(false)}
          onCambio={(nuevos: any) => {
            setTipos(nuevos)
            if (tipoId !== 'todos' && !nuevos.some((t: Tipo) => t.id === tipoId)) {
              setTipoId(nuevos[0]?.id ?? 'todos')
            }
          }}
        />
      )}
    </div>
  )
}

function Dato({ valor, rotulo, color, nota }: {
  valor: string | number; rotulo: string; color: string; nota?: string
}) {
  return (
    <div className="terra-card p-3">
      <p className="text-xl font-black" style={{ color, fontVariantNumeric: 'tabular-nums' }}>{valor}</p>
      <p className="text-[11px] font-semibold" style={{ color: 'var(--text-label)' }}>{rotulo}</p>
      {nota && <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{nota}</p>}
    </div>
  )
}

/** Registrar: a quién, cuánto y con qué referencia. */
const TALLAS_SUGERIDAS = ['S', 'M', 'L', 'XL', 'XXL', '6', '7', '8', '9', '10', '11']

/** Lo que se registra: un elemento a varias personas, varios elementos a una persona, o un lote. */
type ModoEntrega = 'elemento' | 'persona' | 'lote'

interface LineaEntrega { key: number; tipo_id: string; talla: string; cantidad: string; referencia: string }

function lineaDe(t: Tipo | null | undefined, key: number): LineaEntrega {
  return {
    key,
    tipo_id: t?.id ?? '',
    talla: t?.talla ?? '',
    cantidad: String(t?.cantidad_sugerida ?? 1),
    referencia: t?.referencia ?? '',
  }
}

function DialogoEntrega({ tipo, tipos, recientes, prefijoDeOficio, onCerrar, onListo }: {
  /** El elemento que está mirando la pantalla; null cuando está en «todos». */
  tipo: Tipo | null
  tipos: Tipo[]
  recientes: Record<string, string>
  /** «Almacenista- », «SST- »… según la cuenta con la que se entrega. */
  prefijoDeOficio: string
  onCerrar: () => void
  onListo: () => void
}) {
  const [modo, setModo] = useState<ModoEntrega>(tipo ? 'elemento' : 'persona')
  const [lineas, setLineas] = useState<LineaEntrega[]>([lineaDe(tipo, 0)])
  const [siguiente, setSiguiente] = useState(1)
  const [personas, setPersonas] = useState<Persona[]>([])
  const [cargando, setCargando] = useState(true)
  const [busca, setBusca] = useState('')
  const [fCargo, setFCargo] = useState('')
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [cuando, setCuando] = useState(hoyCol())
  // La hora de verdad. Arranca en la del reloj y se puede corregir: a veces se
  // registra un rato después, o se anota una entrega de ayer.
  const [hora, setHora] = useState(horaCol())
  const [observacion, setObservacion] = useState('')
  // Se recuerda en el navegador: casi siempre entrega la misma persona, y
  // volver a escribir su nombre en cada entrega es el tipo de trabajo que
  // hacía largo el formato de papel.
  const [quienEntrega, setQuienEntrega] = useState('')
  useEffect(() => {
    let guardado = ''
    try { guardado = localStorage.getItem('agrosafe.quienEntrega') ?? '' } catch { /* sin memoria, se escribe */ }
    // La primera vez se propone el oficio según la cuenta —«Almacenista- »,
    // «SST- »— y la persona completa su nombre. El formato pide nombres y
    // apellidos, y así se ve de quién salió sin tener que adivinarlo.
    setQuienEntrega(guardado || prefijoDeOficio)
  }, [prefijoDeOficio])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/users')
      .then(r => (r.ok ? r.json() : []))
      .then((d: any[]) => {
        setPersonas(d
          .filter(u => u.role === 'worker' && u.active && !u.retired_at)
          .map(u => ({ id: u.id, name: u.name, cedula: u.cedula, cargo: u.cargo, area: u.area })))
        setCargando(false)
      })
      .catch(() => setCargando(false))
  }, [])

  const cargos = useMemo(
    () => [...new Set(personas.map(p => (p.cargo ?? '').trim()).filter(Boolean))].sort(),
    [personas])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return personas.filter(p => {
      if (fCargo && (p.cargo ?? '').trim() !== fCargo) return false
      if (!q) return true
      return `${p.name} ${p.cedula ?? ''}`.toLowerCase().includes(q)
    })
  }, [personas, busca, fCargo])

  function cambiarModo(m: ModoEntrega) {
    setError(null)
    setModo(m)
    if (m === 'elemento' && tipo) {
      // Un solo elemento: el de la pantalla, con la línea que ya tenga.
      setLineas(ls => [{ ...(ls[0] ?? lineaDe(tipo, 0)), tipo_id: tipo.id }])
    }
    if (m === 'persona') {
      // Una sola persona: se conserva la primera que estaba marcada.
      setElegidos(prev => new Set([...prev].slice(0, 1)))
    }
  }

  function alternarPersona(id: string) {
    setElegidos(prev => {
      if (modo === 'persona') return new Set([id])
      const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s
    })
  }

  function cambiarLinea(key: number, cambios: Partial<LineaEntrega>) {
    setLineas(ls => ls.map(l => (l.key === key ? { ...l, ...cambios } : l)))
  }

  function elegirElemento(key: number, tipoId: string) {
    const t = tipos.find(x => x.id === tipoId)
    cambiarLinea(key, { tipo_id: tipoId, talla: t?.talla ?? '', referencia: t?.referencia ?? '', cantidad: String(t?.cantidad_sugerida ?? 1) })
  }

  function agregarLinea() {
    setLineas(ls => [...ls, lineaDe(null, siguiente)])
    setSiguiente(n => n + 1)
  }

  function quitarLinea(key: number) {
    setLineas(ls => (ls.length > 1 ? ls.filter(l => l.key !== key) : ls))
  }

  const lineasEnviables = lineas.every(l => (modo === 'elemento' ? true : Boolean(l.tipo_id))
    && Number(l.cantidad) > 0)
  const listo = elegidos.size > 0 && lineas.length > 0 && lineasEnviables

  async function guardar() {
    setGuardando(true); setError(null)
    if (!listo) {
      setError(elegidos.size === 0 ? 'Marque a quién se entrega.' : 'Escoja el elemento y la cantidad de cada línea.')
      setGuardando(false); return
    }
    try {
      const r = await fetch('/api/entregas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_ids: [...elegidos],
          lineas: lineas.map(l => ({
            tipo_id: modo === 'elemento' && tipo ? tipo.id : l.tipo_id,
            talla: l.talla.trim() || null,
            cantidad: Number(l.cantidad) || 1,
            referencia: l.referencia.trim() || null,
          })),
          fecha: cuando,
          hora,
          entregado_por_nombre: quienEntrega.trim() || null,
          observacion: observacion.trim() || null,
        }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo registrar')
      try { localStorage.setItem('agrosafe.quienEntrega', quienEntrega.trim()) } catch { /* da igual */ }
      onListo()
    } catch (e: any) {
      setError(e.message)
      setGuardando(false)
    }
  }

  const modos: { id: ModoEntrega; texto: string; ayuda: string; disponible: boolean }[] = [
    { id: 'elemento', texto: 'Un elemento a varias personas', ayuda: 'Lo de siempre', disponible: Boolean(tipo) },
    { id: 'persona', texto: 'Varios elementos a una persona', ayuda: 'Una persona, con todo lo que recibe', disponible: true },
    { id: 'lote', texto: 'Lote', ayuda: 'Varios elementos a varias personas', disponible: true },
  ]
  const multiLinea = modo !== 'elemento'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>

        <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex-1">
            <h3 className="text-base font-bold" style={{ color: 'var(--text-strong)' }}>Registrar entrega</h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {modo === 'elemento' && tipo ? tipo.nombre : 'Escoja qué se entrega y a quién'}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Cómo se entrega */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {modos.map(m => {
              const activo = modo === m.id
              return (
                <button key={m.id} type="button" disabled={!m.disponible}
                  onClick={() => cambiarModo(m.id)}
                  className="text-left rounded-lg px-3 py-2 disabled:opacity-40"
                  style={{
                    border: `1px solid ${activo ? '#10B981' : 'var(--border)'}`,
                    background: activo ? 'rgba(16,185,129,0.08)' : 'transparent',
                  }}>
                  <span className="block text-xs font-bold" style={{ color: 'var(--text)' }}>{m.texto}</span>
                  <span className="block text-[10px]" style={{ color: 'var(--text-faint)' }}>{m.ayuda}</span>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Fecha</label>
              <input type="date" value={cuando} max={hoyCol()}
                onChange={e => setCuando(e.target.value)} className={inp} style={estilo} />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-faint)' }}>Hora</label>
              <input type="time" value={hora}
                onChange={e => setHora(e.target.value)} className={inp} style={estilo} />
            </div>
          </div>

          {/* Qué se entrega: una línea por elemento, con su talla y cantidad. */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-faint)' }}>Qué se entrega</label>
            {lineas.map(l => (
              <div key={l.key} className="rounded-lg p-3 space-y-2" style={{ border: '1px solid var(--border)' }}>
                <div className="flex gap-2 items-center">
                  {modo === 'elemento' && tipo ? (
                    <p className="flex-1 text-sm font-semibold" style={{ color: 'var(--text)' }}>{tipo.nombre}</p>
                  ) : (
                    <select value={l.tipo_id} onChange={e => elegirElemento(l.key, e.target.value)}
                      className={inp} style={estilo}>
                      <option value="">Escoja el elemento…</option>
                      {tipos.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                    </select>
                  )}
                  {multiLinea && lineas.length > 1 && (
                    <button type="button" onClick={() => quitarLinea(l.key)} title="Quitar esta línea"
                      className="p-1.5 rounded-lg flex-shrink-0" style={{ color: '#EF4444' }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <input list="tallas-entrega" value={l.talla} placeholder="Talla"
                      onChange={e => cambiarLinea(l.key, { talla: e.target.value })} className={inp} style={estilo} />
                  </div>
                  <div>
                    <input type="number" min={1} step="any" value={l.cantidad} placeholder="Cantidad"
                      onChange={e => cambiarLinea(l.key, { cantidad: e.target.value })} className={inp} style={estilo} />
                  </div>
                  <div>
                    <input value={l.referencia} placeholder="Marca o lote"
                      onChange={e => cambiarLinea(l.key, { referencia: e.target.value })} className={inp} style={estilo} />
                  </div>
                </div>
              </div>
            ))}
            <datalist id="tallas-entrega">
              {TALLAS_SUGERIDAS.map(t => <option key={t} value={t} />)}
            </datalist>
            {multiLinea && (
              <button type="button" onClick={agregarLinea}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg"
                style={{ border: '1px dashed var(--border-strong)', color: 'var(--text-dim)' }}>
                <Plus size={13} /> Agregar otro elemento
              </button>
            )}
          </div>

          {/* El formato pide nombres y apellidos de quien entregó, y la
              cuenta puede ser la del almacén, que es un puesto y no una
              persona. Por eso se escribe aquí. */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-faint)' }}>Quién entrega</label>
            <input value={quienEntrega} onChange={e => setQuienEntrega(e.target.value)}
              placeholder="Nombres y apellidos de quien hace la entrega"
              className={inp} style={estilo} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-faint)' }}>
                {modo === 'persona' ? 'A quién' : 'A quiénes'} · {elegidos.size} {modo === 'persona' ? 'escogida' : 'marcados'}
              </label>
              {elegidos.size > 0 && (
                <button onClick={() => setElegidos(new Set())}
                  className="text-[11px] font-semibold" style={{ color: 'var(--text-faint)' }}>Ninguno</button>
              )}
            </div>

            <div className="flex gap-2 mb-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-faint)' }} />
                <input value={busca} onChange={e => setBusca(e.target.value)}
                  placeholder="Nombre o cédula" className={inp + ' pl-8'} style={estilo} />
              </div>
              <select value={fCargo} onChange={e => setFCargo(e.target.value)}
                className={inp} style={{ ...estilo, width: 170 }}>
                <option value="">Todos los cargos</option>
                {cargos.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>

            <div className="rounded-xl divide-y overflow-y-auto"
              style={{ border: '1px solid var(--border)', borderColor: 'var(--border)', maxHeight: 240 }}>
              {cargando ? (
                <div className="flex justify-center py-8">
                  <Loader2 size={16} className="animate-spin" style={{ color: 'var(--text-faint)' }} />
                </div>
              ) : visibles.length === 0 ? (
                <p className="text-xs py-8 text-center" style={{ color: 'var(--text-faint)' }}>
                  Nadie coincide
                </p>
              ) : visibles.map(p => {
                const act = elegidos.has(p.id)
                const yaRecibio = modo === 'elemento' ? recientes[p.id] : undefined
                return (
                  <button key={p.id} type="button"
                    onClick={() => alternarPersona(p.id)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-left">
                    <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                      style={{
                        border: `1px solid ${act ? '#10B981' : 'var(--border-strong)'}`,
                        background: act ? '#10B981' : 'transparent',
                        borderRadius: modo === 'persona' ? 999 : undefined,
                      }}>
                      {act && <Check size={11} color="#fff" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>{p.name}</p>
                      <p className="text-[10px] truncate" style={{ color: 'var(--text-faint)' }}>
                        {[p.cedula, p.cargo].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {/* Ya recibió dentro del periodo del entregable: no bloquea
                        —puede hacer falta otro— pero que no sea por descuido. */}
                    {yaRecibio && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{ background: 'rgba(16,185,129,0.12)', color: '#10B981' }}
                        title={`Ya recibió el ${new Date(yaRecibio).toLocaleString('es-CO')}`}>
                        ya recibió
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {modo === 'elemento' && tipo && tipo.periodicidad !== 'ninguna' && (
              <p className="text-[10px] mt-1.5 flex items-start gap-1" style={{ color: 'var(--text-faint)' }}>
                <AlertCircle size={10} className="flex-shrink-0 mt-0.5" />
                «Ya recibió» cuenta {PERIODOS[tipo.periodicidad].toLowerCase()} hacia atrás.
                Si hoy no se aplicó, no tiene que entregarle a nadie.
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-faint)' }}>Observación (opcional)</label>
            <input value={observacion} onChange={e => setObservacion(e.target.value)}
              placeholder="Ej.: aplicación en el lote 4" className={inp} style={estilo} />
          </div>

          <p className="text-[11px] flex items-start gap-1.5" style={{ color: 'var(--text-faint)' }}>
            <PenLine size={11} className="flex-shrink-0 mt-0.5" />
            Todo lo que se registra en este envío queda con un mismo número de remisión. El soporte lleva la firma
            que cada uno tiene registrada, copiada tal como está hoy. A quien no la tenga, el soporte le sale sin firma.
          </p>

          {error && <p className="text-xs" style={{ color: '#EF4444' }}>{error}</p>}
        </div>

        <div className="flex gap-2 px-5 py-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCerrar}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
            Cancelar
          </button>
          <button onClick={guardar} disabled={guardando || !listo}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#243C2C', color: '#fff' }}>
            {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Entregar {lineas.length} elemento(s) a {elegidos.size}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Los últimos meses, del más reciente al más antiguo: para bajar el kardex mes a mes. */
function ultimosMeses(n: number): { m: string; etiqueta: string }[] {
  const hoy = hoyCol()
  let y = Number(hoy.slice(0, 4))
  let mo = Number(hoy.slice(5, 7))
  const out: { m: string; etiqueta: string }[] = []
  for (let i = 0; i < n; i++) {
    out.push({
      m: `${y}-${String(mo).padStart(2, '0')}`,
      etiqueta: new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    })
    mo--
    if (mo === 0) { mo = 12; y-- }
  }
  return out
}

/** El rango de un mes completo, sin pasar de hoy si es el mes en curso. */
function rangoDeMes(m: string): { desde: string; hasta: string } {
  const [y, mo] = m.split('-').map(Number)
  const ultimo = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const fin = `${m}-${String(ultimo).padStart(2, '0')}`
  return { desde: `${m}-01`, hasta: fin > hoyCol() ? hoyCol() : fin }
}

/**
 * El kardex se baja por el periodo que se escoja: un mes de los últimos, todo
 * el histórico, o un rango de fechas libre. Se cierra solo con Cancelar o con la X.
 */
function DialogoKardex({ desdeInicial, hastaInicial, descargando, onCerrar, onDescargar }: {
  desdeInicial: string
  hastaInicial: string
  descargando: boolean
  onCerrar: () => void
  onDescargar: (desde: string, hasta: string) => void
}) {
  const [desde, setDesde] = useState(desdeInicial)
  const [hasta, setHasta] = useState(hastaInicial)
  const meses = useMemo(() => ultimosMeses(12), [])
  const valido = desde <= hasta && desde !== '' && hasta !== ''
  const esMes = (m: string) => { const r = rangoDeMes(m); return r.desde === desde && r.hasta === hasta }
  const esHistorico = desde === '2020-01-01' && hasta === hoyCol()

  const chip = (activo: boolean) => ({
    border: `1px solid ${activo ? '#243C2C' : 'var(--border)'}`,
    background: activo ? '#243C2C' : 'var(--bg)',
    color: activo ? '#fff' : 'var(--text-dim)',
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-lg rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex-1">
            <h3 className="text-base font-bold" style={{ color: 'var(--text-strong)' }}>Kardex en Excel</h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Escoja el periodo que quiere bajar. Solo salidas.</p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-faint)' }}>
              Por mes
            </label>
            <div className="grid grid-cols-3 gap-2">
              {meses.map(({ m, etiqueta }) => (
                <button key={m} type="button" onClick={() => { const r = rangoDeMes(m); setDesde(r.desde); setHasta(r.hasta) }}
                  className="px-2 py-1.5 rounded-lg text-xs font-semibold capitalize" style={chip(esMes(m))}>
                  {etiqueta}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { setDesde('2020-01-01'); setHasta(hoyCol()) }}
              className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold" style={chip(esHistorico)}>
              Todo el histórico
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-faint)' }}>
              O un rango de fechas
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[11px] mb-1" style={{ color: 'var(--text-dim)' }}>Desde</span>
                <input type="date" value={desde} max={hasta} onChange={e => setDesde(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm outline-none w-full" style={estilo} />
              </div>
              <div>
                <span className="block text-[11px] mb-1" style={{ color: 'var(--text-dim)' }}>Hasta</span>
                <input type="date" value={hasta} min={desde} max={hoyCol()} onChange={e => setHasta(e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm outline-none w-full" style={estilo} />
              </div>
            </div>
            {!valido && <p className="text-xs mt-2" style={{ color: '#EF4444' }}>La fecha de inicio debe ser anterior a la final.</p>}
          </div>
        </div>

        <div className="flex gap-2 px-5 py-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCerrar}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
            Cancelar
          </button>
          <button onClick={() => onDescargar(desde, hasta)} disabled={!valido || descargando}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#243C2C', color: '#fff' }}>
            {descargando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Descargar Excel
          </button>
        </div>
      </div>
    </div>
  )
}

/** Lo entregado agrupado por persona: quién tiene qué, sin leer fila por fila. */
function PorPersona({ entregas, abiertas, onAlternar, onFormato }: {
  entregas: Entrega[]
  abiertas: Set<string>
  onAlternar: (userId: string) => void
  onFormato: (p: { user_id: string; nombre: string }) => void
}) {
  const grupos = useMemo(() => {
    const m = new Map<string, { user_id: string; nombre: string; cedula: string; cargo: string; items: Entrega[] }>()
    for (const e of entregas) {
      let g = m.get(e.user_id)
      if (!g) {
        g = { user_id: e.user_id, nombre: e.nombre, cedula: e.cedula, cargo: e.cargo, items: [] }
        m.set(e.user_id, g)
      }
      g.items.push(e)
    }
    return [...m.values()]
      .map(g => ({ ...g, items: [...g.items].sort((a, b) => b.entregado_at.localeCompare(a.entregado_at)) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [entregas])

  return (
    <div>
      {grupos.map(g => {
        const abierta = abiertas.has(g.user_id)
        const sinConfirmar = g.items.filter(e => !e.confirmado_at).length
        return (
          <div key={g.user_id} style={{ borderBottom: '1px solid var(--border)' }}>
            <div className="flex items-center gap-3 px-4 py-3">
              <button type="button" onClick={() => onAlternar(g.user_id)}
                className="flex items-center gap-2 flex-1 min-w-0 text-left" style={{ color: 'var(--text)' }}>
                {abierta
                  ? <ChevronDown size={14} className="flex-shrink-0" style={{ color: 'var(--text-faint)' }} />
                  : <ChevronRight size={14} className="flex-shrink-0" style={{ color: 'var(--text-faint)' }} />}
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{g.nombre}</p>
                  <p className="text-[10px] font-mono truncate" style={{ color: 'var(--text-faint)' }}>
                    {[g.cedula, g.cargo].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </button>
              <p className="hidden sm:block text-xs text-right whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>
                {g.items.length} {g.items.length === 1 ? 'registro' : 'registros'}
                <br />
                <span style={{ color: 'var(--text-faint)' }}>última el {fecha(g.items[0].entregado_at)}</span>
              </p>
              {sinConfirmar > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
                  style={{ background: 'rgba(245,158,11,0.12)', color: '#B45309' }}>
                  {sinConfirmar} sin confirmar
                </span>
              )}
              <button type="button" onClick={() => onFormato({ user_id: g.user_id, nombre: g.nombre })}
                title={`Ver y descargar el formato AVC-FR06 de ${g.nombre}`}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0"
                style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
                <FileText size={13} /> Formato
              </button>
            </div>
            {abierta && (
              <div className="px-4 pb-3 pl-10 overflow-x-auto">
                <table className="w-full text-xs" style={{ minWidth: 560 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      {['Entregado', 'Elemento', 'Cantidad', 'Referencia', 'Quién entregó', 'Confirmó'].map(h => (
                        <th key={h} className="text-left px-2 py-2 font-bold" style={{ color: 'var(--text-faint)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map(e => (
                      <tr key={e.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td className="px-2 py-2 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>
                          {fecha(e.entregado_at)} · {hora(e.entregado_at)}
                        </td>
                        <td className="px-2 py-2 font-semibold" style={{ color: 'var(--text)' }}>{e.elemento || '—'}</td>
                        <td className="px-2 py-2 font-bold whitespace-nowrap" style={{ color: 'var(--text)' }}>
                          {e.cantidad} {e.unidad || ''}
                        </td>
                        <td className="px-2 py-2" style={{ color: 'var(--text-dim)' }}>{e.referencia || '—'}</td>
                        <td className="px-2 py-2" style={{ color: 'var(--text-dim)' }}>{e.entregado_por_nombre || '—'}</td>
                        <td className="px-2 py-2 whitespace-nowrap">
                          {e.confirmado_at
                            ? <span className="font-bold" style={{ color: '#10B981' }}>✓ {fecha(e.confirmado_at)}</span>
                            : <span className="font-bold" style={{ color: '#B45309' }}>sin confirmar</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * El formato AVC-FR06 de una persona en el periodo, para verlo antes de bajarlo.
 * Es el mismo PDF que se descarga: se arma una vez y se muestra y se guarda de él.
 */
function VisorFR06({ persona, desde, hasta, empresa, logo, onCerrar }: {
  persona: { user_id: string; nombre: string }
  desde: string
  hasta: string
  empresa: string
  logo: string | null
  onCerrar: () => void
}) {
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pdf, setPdf] = useState<{ doc: jsPDF; nombreArchivo: string; url: string; registros: number } | null>(null)

  useEffect(() => {
    let vivo = true
    let url: string | null = null
    setCargando(true); setError(null); setPdf(null)
    ;(async () => {
      try {
        const r = await fetch(`/api/entregas/trabajador?user_id=${persona.user_id}&desde=${desde}&hasta=${hasta}`)
        const d = await r.json()
        if (!r.ok) throw new Error(d.error || 'No se pudo armar el formato')
        const { construirFR06 } = await import('./export-fr06')
        const { doc, nombreArchivo } = await construirFR06(d.trabajador, d.entregas, empresa, logo)
        if (!vivo) return
        url = URL.createObjectURL(doc.output('blob'))
        setPdf({ doc, nombreArchivo, url, registros: d.entregas.length })
      } catch (e: any) {
        if (vivo) setError(e.message)
      } finally {
        if (vivo) setCargando(false)
      }
    })()
    return () => { vivo = false; if (url) URL.revokeObjectURL(url) }
  }, [persona.user_id, desde, hasta, empresa, logo])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)' }}>
      <div className="w-full max-w-[min(96vw,1400px)] rounded-2xl shadow-2xl flex flex-col"
        style={{ height: '92vh', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold truncate" style={{ color: 'var(--text-strong)' }}>
              Formato AVC-FR06 · {persona.nombre}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              Del {fechaLarga(desde)} al {fechaLarga(hasta)}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={16} />
          </button>
        </div>

        {pdf && (
          <p className="px-5 pt-3 text-[11px]" style={{ color: 'var(--text-faint)' }}>
            {pdf.registros === 0
              ? 'Esta persona no tiene entregas en el periodo: el formato sale en blanco.'
              : `${pdf.registros} ${pdf.registros === 1 ? 'registro' : 'registros'} en el periodo. Así sale el formato al descargarlo.`}
          </p>
        )}

        <div className="flex-1 min-h-0 px-5 py-3">
          {cargando ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 size={20} className="animate-spin" style={{ color: 'var(--primary)' }} />
            </div>
          ) : error ? (
            <p className="text-sm text-center py-10" style={{ color: '#EF4444' }}>{error}</p>
          ) : pdf ? (
            <iframe src={`${pdf.url}#zoom=page-width`} title={`Formato AVC-FR06 de ${persona.nombre}`}
              className="w-full h-full rounded-lg" style={{ border: '1px solid var(--border)' }} />
          ) : null}
        </div>

        <div className="flex gap-2 px-5 py-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCerrar}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
            Cancelar
          </button>
          <button onClick={() => pdf?.doc.save(pdf.nombreArchivo)} disabled={!pdf}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#243C2C', color: '#fff' }}>
            <Download size={14} /> Descargar PDF
          </button>
        </div>
      </div>
    </div>
  )
}

async function descargarSoporte(entregas: Entrega[], tipo: Tipo, desde: string, hasta: string) {
  const { exportarEntregasPDF } = await import('./export-pdf')
  await exportarEntregasPDF(entregas, tipo, desde, hasta)
}
