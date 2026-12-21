'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  Package, Plus, Loader2, Pencil, Trash2, Info, Camera, X, ClipboardPaste,
  AlertTriangle, MapPin, Search, Download, FileText,
} from 'lucide-react'
import { comprimirImagen } from '@/lib/comprimir-imagen'
import { descargarPlantillaRecursos } from '@/lib/plantilla-recursos'
import { exportarTarjetasPDF, tarjetasDeInventario } from '@/lib/tarjetas-inspeccion-pdf'
import { ANIOS_MATRIZ, anioEnCurso, periodicidadPorTipo } from '@/lib/matriz-inspecciones'
import {
  TIPOS, PERIODICIDADES, ESTADOS, tipoDe, estadoDe, periodicidadDe,
  vigenciaDe, codigoSiguiente, normaliza, deDe,
  type Recurso, type CampoPropio,
} from '@/lib/recursos'
import { insumosDeBotiquin } from '@/lib/inspecciones'
import { EQUIPO_POR_PUNTO } from '@/lib/recursos'
import { alertasDelBotiquin, dotacionIdeal, listaDeCompras } from '@/lib/botiquin-dotacion'
import Pegado from './Pegado'
import Ayuda from './Ayuda'

/** Lo que debe tener un botiquín, según la hoja de inspección. */
const INSUMOS = insumosDeBotiquin()

/** Cuántos insumos tienen algo anotado, para decirlo sin abrir la lista. */
function insumosPuestos(datos: any): number {
  const lista = datos?.insumos ?? {}
  return Object.values(lista).filter((d: any) =>
    d && (d.cantidad != null || String(d.vence ?? '').trim())).length
}

type SitioCorto = { id: string; nombre: string; finca_id: string | null; activo: boolean }
type Finca = { id: string; nombre: string; activa: boolean }

const VACIO = {
  codigo: '', tipo: 'extintor', sitio_id: '', ubicacion: '', estado: 'activo',
  cantidad: '1', vence_at: '', foto: '', periodicidad: 'mensual',
  observaciones: '', datos: {} as Record<string, any>,
}

/**
 * Inventario de recursos de emergencia.
 *
 * Es el dueño del dato. El extintor, la camilla y el botiquín se registran
 * aquí una sola vez y las inspecciones los consumen: así no hay un extintor
 * registrado en dos lados que un día discrepan.
 *
 * Cada tipo pide lo suyo —libras y agente al extintor, caducidad al
 * botiquín— porque un formulario que le pida «capacidad en libras» a una
 * camilla es un formulario que la gente llena con cualquier cosa.
 */
/** El aviso de un botiquín que no tiene lo ideal de cada insumo. */
function AvisoBotiquin({ datos }: { datos: any }) {
  const { bajos, sinContar } = alertasDelBotiquin(datos)
  if (!bajos.length && !sinContar) return null
  const corto = (titulo: string) => titulo.split(' (')[0]
  return (
    <div className="mt-1.5 space-y-0.5">
      {bajos.length > 0 && (
        <p className="text-[11px] font-bold flex items-start gap-1" style={{ color: '#F87171' }}>
          <AlertTriangle size={11} className="mt-0.5 shrink-0" />
          <span>
            Bajo lo ideal: {bajos.slice(0, 3).map(e => `${corto(e.titulo)} ${e.cantidad} de ${e.ideal}`).join(' · ')}
            {bajos.length > 3 ? ` y ${bajos.length - 3} más` : ''}
          </span>
        </p>
      )}
      {sinContar > 0 && (
        <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
          Sin contar: {sinContar} de {dotacionIdeal().length} insumos
        </p>
      )}
    </div>
  )
}

/** La lista de compras de todos los botiquines activos: lo que falta para terminar de dotar. */
function ListaComprasBotiquines({ botiquines }: { botiquines: { datos: any }[] }) {
  const { renglones, botiquinesSinContar } = listaDeCompras(botiquines)
  if (!botiquines.length) return null
  return (
    <section className="rounded-2xl p-4 mb-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <h2 className="font-black text-sm" style={{ color: 'var(--text)' }}>Lista de compras de botiquines</h2>
      <p className="text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
        Lo que falta para dejar todos los botiquines en su ideal. Se actualiza sola cuando baja un insumo.
      </p>
      {renglones.length === 0 ? (
        <p className="text-xs font-semibold" style={{ color: '#34D399' }}>
          {botiquinesSinContar === 0
            ? 'Todos los botiquines están completos.'
            : 'Lo contado está completo. Falta contar los botiquines que aparecen abajo.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl" style={{ border: '1px solid var(--border-subtle)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                <th className="px-3 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Insumo</th>
                <th className="px-3 py-2 text-right font-bold" style={{ color: 'var(--text-faint)' }}>Comprar</th>
                <th className="px-3 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Unidad</th>
                <th className="px-3 py-2 text-right font-bold" style={{ color: 'var(--text-faint)' }}>En botiquines</th>
              </tr>
            </thead>
            <tbody>
              {renglones.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <td className="px-3 py-2 font-semibold" style={{ color: 'var(--text)' }}>{r.titulo.split(' (')[0]}</td>
                  <td className="px-3 py-2 text-right font-mono font-black" style={{ color: '#F87171' }}>{r.comprar}</td>
                  <td className="px-3 py-2" style={{ color: 'var(--text-dim)' }}>{r.unidad}</td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: 'var(--text-dim)' }}>{r.botiquines}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {botiquinesSinContar > 0 && (
        <p className="text-[11px] mt-2.5" style={{ color: 'var(--text-faint)' }}>
          {botiquinesSinContar} botiquín{botiquinesSinContar === 1 ? '' : 'es'} con insumos sin contar: esos insumos no entran a la lista
          hasta que se anote cuánto hay. Lo contado sí cuenta.
        </p>
      )}
    </section>
  )
}

export default function RecursosPage() {
  const [recursos, setRecursos] = useState<Recurso[]>([])
  const [sitios, setSitios] = useState<SitioCorto[]>([])
  const [fincas, setFincas] = useState<Finca[]>([])
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [puedeBorrar, setPuedeBorrar] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [anioTarjetas, setAnioTarjetas] = useState<number>(2027)

  /** Las tarjetas de todos los recursos activos, con la matriz guardada del año escogido. */
  async function bajarTarjetas() {
    try {
      const r = await fetch(`/api/inspecciones/matriz?anio=${anioTarjetas}`, { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo leer la matriz'); return }
      const lista = tarjetasDeInventario(recursos.map(x => ({
        codigo: x.codigo, tipo: x.tipo, ubicacion: x.ubicacion, estado: x.estado,
        sitio_nombre: sitios.find(s => s.id === x.sitio_id)?.nombre ?? null,
      })), anioTarjetas, d.filas)
      if (!lista.length) { setError('No hay recursos activos para hacer tarjetas'); return }
      await exportarTarjetasPDF(lista, anioTarjetas)
    } catch {
      setError('No se pudieron armar las tarjetas')
    }
  }
  const [aviso, setAviso] = useState<string | null>(null)

  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroFinca, setFiltroFinca] = useState('')
  const [busqueda, setBusqueda] = useState('')

  const [abierto, setAbierto] = useState(false)
  const [editando, setEditando] = useState<Recurso | null>(null)
  const [form, setForm] = useState({ ...VACIO })
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const archivoRef = useRef<HTMLInputElement>(null)

  const [pegando, setPegando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/emergencias/recursos', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setRecursos(d.recursos ?? [])
      setSitios(d.sitios ?? [])
      setFincas(d.fincas ?? [])
      setPuedeEditar(!!d.puedeEditar)
      setPuedeBorrar(!!d.puedeBorrar)
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // La periodicidad que se muestra en el formulario es la de la matriz del año en curso,
  // igual que la que guarda el servidor. Así el formulario y el inventario dicen lo mismo.
  const [perTipo, setPerTipo] = useState<Record<string, string>>({})
  useEffect(() => {
    fetch(`/api/inspecciones/matriz?anio=${anioEnCurso()}`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.filas) setPerTipo(periodicidadPorTipo(d.filas)) })
      .catch(() => { /* sin matriz se muestra la sugerida del tipo */ })
  }, [])

  const sitiosActivos = useMemo(() => sitios.filter(s => s.activo), [sitios])

  function abrirNuevo() {
    setEditando(null)
    const tipo = filtroTipo || 'extintor'
    setForm({
      ...VACIO,
      tipo,
      periodicidad: tipoDe(tipo).periodicidadSugerida,
      codigo: codigoSiguiente(tipo, recursos.map(r => r.codigo)),
      sitio_id: sitiosActivos[0]?.id ?? '',
    })
    setAbierto(true)
  }

  function abrirEdicion(r: Recurso) {
    setEditando(r)
    setForm({
      codigo: r.codigo, tipo: r.tipo, sitio_id: r.sitio_id ?? '',
      ubicacion: r.ubicacion ?? '', estado: r.estado,
      cantidad: String(r.cantidad ?? 1), vence_at: r.vence_at ?? '',
      foto: r.foto ?? '', periodicidad: r.periodicidad,
      observaciones: r.observaciones ?? '', datos: { ...(r.datos ?? {}) },
    })
    setAbierto(true)
  }

  /** Al cambiar el tipo, sus campos propios ya no significan nada: se limpian. */
  function cambiarTipo(tipo: string) {
    setForm(f => ({
      ...f, tipo, datos: {},
      periodicidad: tipoDe(tipo).periodicidadSugerida,
      codigo: editando ? f.codigo : codigoSiguiente(tipo, recursos.map(r => r.codigo)),
    }))
  }

  async function subirFoto(archivo: File) {
    setSubiendo(true); setError(null)
    try {
      const liviana = await comprimirImagen(archivo, 1200, 0.8)
      const fd = new FormData()
      fd.append('archivo', liviana)
      const r = await fetch('/api/emergencias/foto', { method: 'POST', body: fd })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo subir la foto'); return }
      setForm(f => ({ ...f, foto: d.foto }))
    } finally { setSubiendo(false) }
  }

  async function guardar() {
    setGuardando(true); setError(null); setAviso(null)
    try {
      const cuerpo: any = {
        ...(editando ? { id: editando.id } : {}),
        codigo: form.codigo.trim(),
        tipo: form.tipo,
        sitio_id: form.sitio_id || null,
        ubicacion: form.ubicacion.trim() || null,
        estado: form.estado,
        cantidad: form.cantidad,
        vence_at: form.vence_at || null,
        foto: form.foto || null,
        periodicidad: form.periodicidad,
        observaciones: form.observaciones.trim() || null,
        datos: form.datos,
      }
      const r = await fetch('/api/emergencias/recursos', {
        method: editando ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      })
      const d = await r.json()
      if (!r.ok) {
        setError(d?.error || d?.problemas?.[0]?.error || 'No se pudo guardar')
        return
      }
      setAbierto(false)
      setAviso(editando
        ? `${form.codigo} actualizado.`
        : `${tipoDe(form.tipo).nombre} ${form.codigo} registrado.`)
      await cargar()
    } finally { setGuardando(false) }
  }

  async function borrar(r: Recurso) {
    if (!window.confirm(
      `¿Borrar ${r.codigo} del inventario?\n\n`
      + 'Lo normal no es borrar: es ponerlo en «Dado de baja», que lo saca de '
      + 'los conteos pero conserva el histórico. Borrar no tiene vuelta atrás.'
    )) return
    setError(null); setAviso(null)
    const resp = await fetch(`/api/emergencias/recursos?id=${r.id}`, { method: 'DELETE' })
    const d = await resp.json()
    if (!resp.ok) { setError(d?.error || 'No se pudo borrar'); return }
    setAviso(`${r.codigo} se borró del inventario.`)
    await cargar()
  }

  // ─── Lo que se ve ──────────────────────────────────────────────────────
  const visibles = useMemo(() => {
    const b = normaliza(busqueda)
    return recursos.filter(r => {
      if (filtroTipo && r.tipo !== filtroTipo) return false
      if (filtroFinca && r.finca_id !== filtroFinca) return false
      if (!b) return true
      return normaliza([r.codigo, r.sitio_nombre, r.ubicacion, r.finca_nombre]
        .filter(Boolean).join(' ')).includes(b)
    })
  }, [recursos, filtroTipo, filtroFinca, busqueda])

  /** Los conteos de arriba, sobre lo filtrado: es lo que la persona está mirando. */
  const resumen = useMemo(() => {
    const vivos = visibles.filter(r => r.estado !== 'baja')
    return {
      total: vivos.reduce((s, r) => s + (r.cantidad ?? 1), 0),
      vencidos: vivos.filter(r => vigenciaDe(r.vence_at) === 'vencido').length,
      porVencer: vivos.filter(r => vigenciaDe(r.vence_at) === 'por_vencer').length,
      fuera: vivos.filter(r => r.estado === 'fuera_servicio').length,
    }
  }, [visibles])

  const porSitio = useMemo(() => {
    const grupos = new Map<string, { nombre: string; finca: string; items: Recurso[] }>()
    for (const r of visibles) {
      const clave = r.sitio_id ?? 'sin'
      if (!grupos.has(clave)) {
        grupos.set(clave, {
          nombre: r.sitio_nombre ?? 'Sin sitio asignado',
          finca: r.finca_nombre ?? '',
          items: [],
        })
      }
      grupos.get(clave)!.items.push(r)
    }
    return [...grupos.values()].sort((a, b) =>
      (a.finca + a.nombre).localeCompare(b.finca + b.nombre, 'es'))
  }, [visibles])

  const campo = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
  const estiloCampo = {
    background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)',
  }
  const def = tipoDe(form.tipo)

  if (cargando) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={26} className="animate-spin mx-auto mb-3" style={{ color: 'var(--primary)' }} />
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Reuniendo el inventario…</p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Recursos de emergencia
          </h1>
          <p className="text-sm mt-1 max-w-2xl" style={{ color: 'var(--text-dim)' }}>
            Extintores, botiquines, camillas y todo lo que hay para atender una
            emergencia. Se registra aquí una sola vez y las inspecciones lo toman
            de aquí.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select value={anioTarjetas} onChange={e => setAnioTarjetas(Number(e.target.value))}
            title="Año de las tarjetas: la periodicidad sale de la matriz de ese año"
            className="px-2 py-2 rounded-xl text-sm font-bold"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            {ANIOS_MATRIZ.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <button onClick={bajarTarjetas} disabled={!recursos.length}
            title="Baja un PDF listo para imprimir: una tarjeta de inspección por recurso, cuatro por hoja carta"
            className="px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-2 disabled:opacity-40"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            <FileText size={15} /> Tarjetas PDF
          </button>
        </div>
        {puedeEditar && (
          <div className="flex gap-2 shrink-0">
            <button onClick={() => descargarPlantillaRecursos(sitios, fincas)}
              title="Baja un Excel con una hoja por cada clase de recurso, las listas ya puestas y la instrucción de cada columna"
              className="px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-2"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <Download size={15} /> Plantilla
            </button>
            <button onClick={() => setPegando(true)}
              className="px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-2"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <ClipboardPaste size={15} /> Pegar desde Excel
            </button>
            <button onClick={abrirNuevo}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white flex items-center gap-2"
              style={{ background: 'var(--primary)' }}>
              <Plus size={15} /> Nuevo recurso
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-xl p-3 text-sm"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171' }}>
          {error}
        </div>
      )}
      {aviso && (
        <div className="mb-3 rounded-xl p-3 text-sm"
          style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', color: '#34D399' }}>
          {aviso}
        </div>
      )}

      {!sitiosActivos.length && (
        <div className="mb-4 rounded-xl p-3 text-sm flex items-start gap-2"
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#FBBF24' }}>
          <MapPin size={15} className="mt-0.5 shrink-0" />
          <span>
            No hay sitios registrados. Un recurso sin sitio no se puede ubicar
            después: registre primero los lugares en <strong>Emergencias › Sitios</strong>.
          </span>
        </div>
      )}

      {/* Los cuatro números que importan */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {[
          { n: resumen.total, t: 'en inventario', c: 'var(--text)' },
          { n: resumen.vencidos, t: 'vencidos', c: '#EF4444' },
          { n: resumen.porVencer, t: 'por vencer', c: '#F59E0B' },
          { n: resumen.fuera, t: 'fuera de servicio', c: '#F87171' },
        ].map((x, i) => (
          <div key={i} className="rounded-xl p-3"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <p className="text-2xl font-black font-mono" style={{ color: x.n ? x.c : 'var(--text-faint)' }}>
              {x.n}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
              {x.t}
            </p>
          </div>
        ))}
      </div>

      {(filtroTipo === '' || filtroTipo === 'botiquin') && (
        <ListaComprasBotiquines botiquines={recursos.filter(r => r.tipo === 'botiquin' && r.estado !== 'baja')} />
      )}

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap mb-4">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por código, sitio o ubicación"
            className="w-full pl-8 pr-3 py-2 rounded-lg text-sm outline-none" style={estiloCampo} />
        </div>
        <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm outline-none" style={estiloCampo}>
          <option value="">Todos los tipos</option>
          {TIPOS.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <select value={filtroFinca} onChange={e => setFiltroFinca(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm outline-none" style={estiloCampo}>
          <option value="">Todas las fincas</option>
          {fincas.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}
        </select>
      </div>

      {!porSitio.length ? (
        <div className="rounded-2xl p-10 text-center"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <Package size={30} className="mx-auto mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>
            {recursos.length ? 'Nada con esos filtros' : 'El inventario está vacío'}
          </p>
          <p className="text-xs mt-1 max-w-md mx-auto" style={{ color: 'var(--text-dim)' }}>
            {recursos.length
              ? 'Pruebe quitando un filtro.'
              : 'No hace falta una jornada de digitación: regístrelos a medida que '
                + 'camine la finca, o pegue la lista si ya la tiene en Excel.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {porSitio.map((g, i) => (
            <div key={i}>
              <h2 className="text-xs font-black uppercase tracking-wider mb-2 px-1"
                style={{ color: 'var(--text-faint)' }}>
                {g.finca && <span>{g.finca} › </span>}{g.nombre}
                <span className="ml-2 font-mono">{g.items.length}</span>
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {g.items.map(r => {
                  const t = tipoDe(r.tipo)
                  const e = estadoDe(r.estado)
                  const vig = vigenciaDe(r.vence_at)
                  return (
                    <div key={r.id} className="rounded-xl p-3"
                      style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        opacity: r.estado === 'baja' ? 0.5 : 1,
                      }}>
                      <div className="flex items-start gap-2.5">
                        {r.foto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.foto} alt={r.codigo}
                            className="w-11 h-11 rounded-lg object-cover shrink-0"
                            style={{ border: '1px solid var(--border)' }} />
                        ) : (
                          <div className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                            style={{ background: t.color + '18', border: `1px solid ${t.color}44` }}>
                            <Package size={16} style={{ color: t.color }} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black font-mono text-sm" style={{ color: 'var(--text)' }}>
                              {r.codigo}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{ background: t.color + '20', color: t.color }}>
                              {t.nombre}
                            </span>
                          </div>
                          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-dim)' }}>
                            {r.ubicacion || 'sin ubicación exacta'}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{ background: e.color + '20', color: e.color }}>
                              {e.nombre}
                            </span>
                            <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                              {periodicidadDe(r.periodicidad).nombre}
                            </span>
                            {r.cantidad > 1 && (
                              <span className="text-[10px] font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
                                ×{r.cantidad}
                              </span>
                            )}
                          </div>
                          {r.vence_at && vig !== 'al_dia' && (
                            <p className="text-[11px] mt-1.5 flex items-center gap-1 font-bold"
                              style={{ color: vig === 'vencido' ? '#EF4444' : '#F59E0B' }}>
                              <AlertTriangle size={11} />
                              {vig === 'vencido' ? 'Venció el ' : 'Vence el '}{r.vence_at}
                            </p>
                          )}
                          {r.tipo === 'botiquin' && <AvisoBotiquin datos={r.datos} />}
                        </div>
                        {puedeEditar && (
                          <div className="flex flex-col gap-1 shrink-0">
                            <button onClick={() => abrirEdicion(r)} title="Cambiar este recurso"
                              className="w-7 h-7 rounded-lg flex items-center justify-center"
                              style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
                              <Pencil size={12} />
                            </button>
                            {puedeBorrar && (
                              <button onClick={() => borrar(r)} title="Borrar del inventario"
                                className="w-7 h-7 rounded-lg flex items-center justify-center"
                                style={{ background: 'var(--bg)', color: '#F87171' }}>
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── Alta y edición ──────────────────────────────────────────── */}
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
          style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="w-full max-w-lg rounded-2xl p-5 my-6"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="font-black text-lg mb-4" style={{ color: 'var(--text)' }}>
              {editando ? `Cambiar ${editando.codigo}` : 'Nuevo recurso'}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Tipo de recurso
                  {editando && <Ayuda texto="Si cambia el tipo, los datos propios del tipo viejo se borran: no significan nada en el nuevo." />}
                </label>
                <select value={form.tipo} onChange={e => cambiarTipo(e.target.value)}
                  className={campo} style={estiloCampo}>
                  {TIPOS.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Código
                    <Ayuda texto="La placa del recurso. La plataforma propone el que sigue, pero si ya tienen placas puestas escriba la que dice el equipo." />
                  </label>
                  <input value={form.codigo}
                    onChange={e => setForm(f => ({ ...f, codigo: e.target.value.toUpperCase() }))}
                    className={`${campo} font-mono`} style={estiloCampo} />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Cantidad
                    <Ayuda texto="Para lo que se cuenta junto y se inspecciona junto, como diez señales iguales de una ruta. Un extintor va de a uno: cada uno tiene su propia placa." />
                  </label>
                  <input type="number" min={1} value={form.cantidad}
                    onChange={e => setForm(f => ({ ...f, cantidad: e.target.value }))}
                    className={`${campo} font-mono`} style={estiloCampo} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Sitio</label>
                <select value={form.sitio_id}
                  onChange={e => setForm(f => ({ ...f, sitio_id: e.target.value }))}
                  className={campo} style={estiloCampo}>
                  <option value="">— Sin sitio —</option>
                  {sitiosActivos.map(s => {
                    const fi = fincas.find(x => x.id === s.finca_id)
                    return (
                      <option key={s.id} value={s.id}>
                        {fi ? `${fi.nombre} › ` : ''}{s.nombre}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Ubicación exacta
                  <Ayuda texto="Lo que le diría a alguien para que lo encuentre sin preguntar: «pared norte, junto a la puerta»." />
                </label>
                <input value={form.ubicacion}
                  onChange={e => setForm(f => ({ ...f, ubicacion: e.target.value }))}
                  placeholder="Pared norte, junto a la puerta"
                  className={campo} style={estiloCampo} />
              </div>

              {/* Lo propio de este tipo */}
              {def.campos.length > 0 && (
                <div className="rounded-xl p-3 pb-1.5"
                  style={{ background: 'var(--bg-card-hover)', border: '1px solid var(--border)' }}>
                  <div className="space-y-3">
                    {def.campos.map((c: CampoPropio) => (
                      <div key={c.clave}>
                        <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                          {c.etiqueta}
                          {c.unidad && <span className="font-normal" style={{ color: 'var(--text-faint)' }}>({c.unidad})</span>}
                          {c.ayuda && <Ayuda texto={c.ayuda} />}
                        </label>
                        {c.tipo === 'opcion' ? (
                          <select value={form.datos[c.clave] ?? ''}
                            onChange={e => setForm(f => ({ ...f, datos: { ...f.datos, [c.clave]: e.target.value } }))}
                            className={campo} style={estiloCampo}>
                            <option value="">— Sin definir —</option>
                            {(c.opciones ?? []).map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                        ) : (
                          <input
                            type={c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : 'text'}
                            value={form.datos[c.clave] ?? ''}
                            onChange={e => setForm(f => ({ ...f, datos: { ...f.datos, [c.clave]: e.target.value } }))}
                            className={campo} style={estiloCampo} />
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 pt-1.5 text-[10.5px] font-bold uppercase tracking-wider text-center"
                    style={{ color: 'var(--text-faint)', borderTop: '1px solid var(--border)' }}>
                    Lo propio {deDe(def)}
                  </p>
                </div>
              )}

              {/* Los puntos de emergencia del reservorio y lo que lleva cada uno. */}
              {form.tipo === 'reservorio' && (() => {
                const pts = Number(form.datos.puntos_emergencia) || 0
                const eq = form.datos.equipo_por_punto ?? {}
                const poner = (cambio: Record<string, any>) => setForm(f => ({
                  ...f, datos: { ...f.datos, ...cambio },
                }))
                return (
                  <div className="rounded-xl p-3"
                    style={{ background: 'var(--bg-card-hover)', border: '1px solid var(--border)' }}>
                    <p className="text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                      Puntos de emergencia
                    </p>
                    <p className="text-[11px] mb-2.5" style={{ color: 'var(--text-faint)' }}>
                      Cuántos puntos de emergencia tiene el reservorio y qué lleva cada uno.
                    </p>
                    <label className="block text-[11px] font-semibold mb-2" style={{ color: 'var(--text-dim)' }}>
                      Número de puntos
                      <input type="number" min="0" inputMode="numeric"
                        value={form.datos.puntos_emergencia ?? ''}
                        onChange={e => poner({ puntos_emergencia: e.target.value })}
                        className={campo} style={estiloCampo} />
                    </label>
                    <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-dim)' }}>
                      Por cada punto
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {EQUIPO_POR_PUNTO.map(e => (
                        <label key={e.id} className="block text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                          {e.titulo}
                          <input type="number" min="0" inputMode="numeric"
                            value={eq[e.id] ?? ''}
                            onChange={ev => poner({ equipo_por_punto: { ...eq, [e.id]: ev.target.value } })}
                            className={campo} style={estiloCampo} />
                        </label>
                      ))}
                    </div>
                    {pts > 0 && (
                      <p className="text-[11px] mt-2.5" style={{ color: 'var(--text-faint)' }}>
                        En total: {EQUIPO_POR_PUNTO.map(e => `${pts * (Number(eq[e.id]) || 0)} ${e.titulo.toLowerCase()}`).join(' · ')}
                      </p>
                    )}
                  </div>
                )
              })()}

              {/* El contenido del botiquín, con su vencimiento.
                  Se anota una vez aquí y la inspección lo trae solo: en
                  campo no hay que volver a escribir quince fechas. Lo que se
                  corrija allá vuelve aquí, así que esto siempre refleja lo
                  último que se vio. */}
              {form.tipo === 'botiquin' && (
                <div className="rounded-xl p-3"
                  style={{ background: 'var(--bg-card-hover)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>
                      Contenido y vencimientos
                    </p>
                    <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      {insumosPuestos(form.datos)} de {INSUMOS.length}
                    </span>
                  </div>
                  <p className="text-[11px] mb-2.5" style={{ color: 'var(--text-faint)' }}>
                    Lo que haya ahora y hasta cuándo sirve. Lo que se deje en blanco
                    se llena en la inspección.
                  </p>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {INSUMOS.map(ins => {
                      const d = (form.datos.insumos ?? {})[ins.id] ?? {}
                      const poner = (cambio: any) => setForm(f => ({
                        ...f,
                        datos: {
                          ...f.datos,
                          insumos: {
                            ...(f.datos.insumos ?? {}),
                            [ins.id]: { ...d, ...cambio },
                          },
                        },
                      }))
                      const vencido = d.vence
                        && d.vence < new Date().toISOString().slice(0, 10)
                      return (
                        <div key={ins.id} className="flex items-center gap-1.5 rounded-lg px-1 py-0.5"
                          style={{ background: vencido ? 'rgba(239,68,68,0.07)' : 'transparent' }}>
                          <span className="text-[11px] flex-1 min-w-0 truncate"
                            title={ins.titulo} style={{ color: 'var(--text)' }}>
                            {ins.titulo}
                          </span>
                          {vencido && (
                            <span className="text-[9px] font-black px-1 rounded shrink-0"
                              style={{ background: 'rgba(239,68,68,0.2)', color: '#F87171' }}>
                              VENCIDO
                            </span>
                          )}
                          <input type="number" min="0" placeholder="cant."
                            value={d.cantidad ?? ''}
                            onWheel={e => (e.target as HTMLInputElement).blur()}
                            onChange={e => poner({ cantidad: e.target.value === ''
                              ? undefined : Number(e.target.value) })}
                            className="w-14 shrink-0 rounded-lg px-1.5 py-1 text-[11px] text-center"
                            style={estiloCampo} />
                          <input type="date" value={d.vence ?? ''}
                            onWheel={e => (e.target as HTMLInputElement).blur()}
                            onChange={e => poner({ vence: e.target.value || undefined })}
                            className="w-[8.5rem] shrink-0 rounded-lg px-1.5 py-1 text-[11px]"
                            style={estiloCampo} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Estado
                    <Ayuda texto={estadoDe(form.estado).ayuda} />
                  </label>
                  <select value={form.estado}
                    onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}
                    className={campo} style={estiloCampo}>
                    {ESTADOS.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Periodicidad
                    <Ayuda texto="La pone la matriz de inspecciones: si cambia allá, cambia aquí." />
                  </label>
                  <div className={campo} style={{ ...estiloCampo, opacity: 0.85 }}>
                    {periodicidadDe(perTipo[form.tipo] ?? tipoDe(form.tipo).periodicidadSugerida).nombre}
                    <span className="text-[11px] ml-2" style={{ color: 'var(--text-faint)' }}>según la matriz {anioEnCurso()}</span>
                  </div>
                </div>
              </div>

              {def.vencimiento && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    {def.vencimiento}
                    <Ayuda texto="La plataforma avisa 30 días antes de esta fecha, y sigue avisando mientras siga vencida." />
                  </label>
                  <input type="date" value={form.vence_at}
                    onChange={e => setForm(f => ({ ...f, vence_at: e.target.value }))}
                    className={campo} style={estiloCampo} />
                </div>
              )}

              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Foto
                  <Ayuda texto="Para que quien inspeccione confirme que es ese y no el de al lado. En una bodega con cuatro extintores iguales, la placa es lo único que los distingue y las placas se borran." />
                </label>
                <div className="flex items-center gap-2">
                  {form.foto && (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={form.foto} alt="foto del recurso"
                        className="w-16 h-16 rounded-lg object-cover"
                        style={{ border: '1px solid var(--border)' }} />
                      <button onClick={() => setForm(f => ({ ...f, foto: '' }))}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-white"
                        style={{ background: '#EF4444' }}>
                        <X size={11} />
                      </button>
                    </div>
                  )}
                  <button onClick={() => archivoRef.current?.click()} disabled={subiendo}
                    className="px-3 py-2 rounded-lg text-sm font-bold flex items-center gap-2 disabled:opacity-50"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                    {subiendo ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                    {subiendo ? 'Subiendo…' : form.foto ? 'Cambiar' : 'Tomar o subir'}
                  </button>
                  <input ref={archivoRef} type="file" accept="image/*" capture="environment" className="hidden"
                    onChange={e => {
                      const a = e.target.files?.[0]
                      if (a) subirFoto(a)
                      e.target.value = ''
                    }} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Observaciones <span className="font-normal" style={{ color: 'var(--text-faint)' }}>(opcional)</span>
                </label>
                <textarea value={form.observaciones} rows={2}
                  onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))}
                  className={campo} style={estiloCampo} />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setAbierto(false)}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                Cancelar
              </button>
              <button onClick={guardar} disabled={!form.codigo.trim() || guardando}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                style={{ background: 'var(--primary)' }}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pegando && (
        <Pegado tipoInicial={filtroTipo || 'extintor'} sitios={sitiosActivos} fincas={fincas}
          codigosUsados={recursos.map(r => r.codigo)}
          cerrar={() => setPegando(false)}
          listo={(n: number) => {
            setPegando(false)
            setAviso(`Se registraron ${n} recurso(s).`)
            cargar()
          }} />
      )}
    </div>
  )
}
