'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  ClipboardCheck, Plus, Loader2, Trash2, AlertTriangle, Check,
  FileText, ChevronRight, ChevronDown, Download, Folder, FolderOpen,
} from 'lucide-react'
import { PERIODICIDADES } from '@/lib/recursos'
import MatrizInspecciones from './MatrizInspecciones'
import { exportarInspeccion } from '@/lib/inspeccion-pdf'
import type { Formato, Inspeccion } from '@/lib/inspecciones'
import { CODIGO_OBC, RUTA_OBC, hojaEnBlanco } from '@/lib/obc'
import { exportarOBCPDF } from '@/lib/obc-pdf'

type FormatoCorto = {
  id: string; codigo: string; version: string; nombre: string; tipo_recurso: string
}
type Fila = {
  id: string; formato_id: string; consecutivo: string
  finca_nombre: string | null; sitio_nombre: string | null
  fecha: string; hora: string | null; responsable_nombre: string | null
  periodicidad: string; estado: 'borrador' | 'cerrada'
  elementos: number; nc: number
}
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** «2026-12» → «Diciembre 2026». Sin fecha, las deja al final. */
const nombreMes = (clave: string) => {
  if (!clave) return 'Sin fecha'
  const [anio, mes] = clave.split('-')
  return `${MESES[Number(mes) - 1] ?? mes} ${anio}`
}

type SitioCorto = { id: string; nombre: string; finca_id: string | null; activo: boolean }
type Finca = { id: string; nombre: string }

/**
 * Las inspecciones de seguridad y salud en el trabajo.
 *
 * Abrir una inspección no es llenar un formulario en blanco: es escoger el
 * formato y el sitio, y la plataforma trae del inventario los elementos que
 * hay ahí. El inspector solo marca C, NC o NA, que es lo único que de verdad
 * tiene que mirar con los ojos.
 */
export default function InspeccionesPage() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [formatos, setFormatos] = useState<FormatoCorto[]>([])
  /** Los formatos no ocupan la página: se ven cuando se piden. */
  const [verFormatos, setVerFormatos] = useState(false)
  const [sitios, setSitios] = useState<SitioCorto[]>([])
  const [fincas, setFincas] = useState<Finca[]>([])
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [puedeBorrar, setPuedeBorrar] = useState(false)
  const [cargando, setCargando] = useState(true)
  // Los meses que el usuario plegó. Por defecto todos van abiertos.
  const [carpetasCerradas, setCarpetasCerradas] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // Viene de cerrar una inspección: se confirma aquí que quedó cerrada.
  useEffect(() => {
    const cerrada = sessionStorage.getItem('inspeccion-cerrada')
    if (cerrada) {
      setAviso(`La inspección ${cerrada} quedó cerrada. Ya es soporte del SG-SST.`)
      sessionStorage.removeItem('inspeccion-cerrada')
    }
  }, [])

  const [abriendo, setAbriendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Las inspecciones agrupadas por mes, de la más reciente a la más antigua.
  const carpetas = useMemo(() => {
    const mapa = new Map<string, Fila[]>()
    for (const f of filas) {
      const clave = (f.fecha ?? '').slice(0, 7)
      mapa.set(clave, [...(mapa.get(clave) ?? []), f])
    }
    return [...mapa.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([clave, lista]) => ({ clave, nombre: nombreMes(clave), lista }))
  }, [filas])

  const [form, setForm] = useState({
    formato_id: '', sitio_id: '', fecha: new Date().toISOString().slice(0, 10),
    hora: '', responsable_lugar: '', periodicidad: '', lugar: '',
  })
  const [cuantos, setCuantos] = useState<number | null>(null)
  // El membrete, el mismo del PDF de una inspección diligenciada.
  const [empresa, setEmpresa] = useState<{ name: string; logo_url: string | null }>(
    { name: 'AgroVenture Capital', logo_url: null })
  const [bajando, setBajando] = useState('')
  /** Las observaciones de comportamiento (FR32), que viven en su propio módulo. */
  const [observaciones, setObservaciones] = useState<{ fecha: string }[]>([])

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const [r1, r2] = await Promise.all([
        fetch('/api/inspecciones', { cache: 'no-store' }),
        // Siembra el AVC-FR20 la primera vez que alguien entra.
        fetch('/api/inspecciones/formatos', { cache: 'no-store' }),
      ])
      const d1 = await r1.json()
      const d2 = await r2.json()
      if (!r1.ok) { setError(d1?.error || 'No se pudo cargar'); return }
      setFilas(d1.inspecciones ?? [])
      setPuedeEditar(!!d1.puedeEditar)
      setPuedeBorrar(!!d1.puedeBorrar)
      setFormatos(d2.formatos ?? [])

      const r3 = await fetch('/api/emergencias/recursos', { cache: 'no-store' })
      const d3 = await r3.json()
      if (r3.ok) { setSitios(d3.sitios ?? []); setFincas(d3.fincas ?? []) }

      const r4 = await fetch('/api/obc', { cache: 'no-store' })
      if (r4.ok) setObservaciones((await r4.json()).observaciones ?? [])
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // El membrete de la hoja en blanco, el mismo del PDF diligenciado.
  useEffect(() => {
    fetch('/api/company-info', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.name) setEmpresa({ name: d.name, logo_url: d.logo_url ?? null }) })
      .catch(() => { /* sin membrete la hoja sale igual, con el nombre */ })
  }, [])

  const sitiosActivos = useMemo(() => sitios.filter(s => s.activo), [sitios])

  /** Cuántos elementos van a entrar, para decirlo antes de abrir. */
  /**
   * Baja la hoja en blanco de un formato, sin abrir ninguna inspección.
   *
   * Es para ver cómo queda el formato antes de salir a diligenciarlo, o para
   * imprimirlo y llenarlo a mano en campo. Sale con sus renglones vacíos y
   * marcada como borrador, para que nadie la confunda con una hecha.
   */
  const bajarOBCEnBlanco = async () => {
    try { await exportarOBCPDF(hojaEnBlanco()) } catch { setError('No se pudo generar la hoja en blanco') }
  }

  const bajarEnBlanco = async (id: string) => {
    setBajando(id)
    try {
      const r = await fetch('/api/inspecciones/formatos', { cache: 'no-store' })
      const d = await r.json()
      const f: Formato | undefined = (d?.formatos ?? []).find((x: Formato) => x.id === id)
      if (!f) { setError('No se pudo leer el formato'); return }
      const cuantas = Math.max(1, Number(f.filas_elemento) || 1)
      const enBlanco = {
        id: 'en-blanco', company_id: f.company_id, formato_id: f.id, formato: f,
        consecutivo: `${f.codigo}-_____`,
        finca_id: null, finca_nombre: null, sitio_id: null, sitio_nombre: null,
        fecha: new Date().toISOString().slice(0, 10), hora: null,
        responsable_id: null, responsable_nombre: null, responsable_cargo: null,
        responsable_lugar: null, lugar: null,
        periodicidad: f.periodicidad, estado: 'borrador',
        observaciones: null, cerrada_at: null, creado_por: null,
        created_at: new Date().toISOString(),
        items: Array.from({ length: cuantas }, (_, i) => ({
          id: `v${i}`, inspeccion_id: 'en-blanco', recurso_id: null, orden: i,
          respuestas: {}, inventario: {}, notas: {}, plan: {}, grupos_na: [],
          hallazgo: null, foto: null, codigo: null, ubicacion: null,
        })),
      } as unknown as Inspeccion
      await exportarInspeccion(enBlanco, empresa.name, empresa.logo_url)
    } catch {
      setError('No se pudo armar la hoja en blanco')
    } finally { setBajando('') }
  }

  const contarElementos = useCallback(async (formatoId: string, sitioId: string) => {
    const f = formatos.find(x => x.id === formatoId)
    if (!f) { setCuantos(null); return }
    const r = await fetch(`/api/emergencias/recursos?tipo=${f.tipo_recurso}`,
      { cache: 'no-store' })
    const d = await r.json()
    if (!r.ok) { setCuantos(null); return }
    const lista = (d.recursos ?? []).filter((x: any) =>
      x.estado === 'activo' && (!sitioId || x.sitio_id === sitioId))
    setCuantos(lista.length)
  }, [formatos])

  function abrirDialogo() {
    const f = formatos[0]
    setForm({
      formato_id: f?.id ?? '', sitio_id: '',
      fecha: new Date().toISOString().slice(0, 10), hora: '',
      responsable_lugar: '', periodicidad: '', lugar: '',
    })
    setCuantos(null)
    setAbriendo(true)
    if (f) contarElementos(f.id, '')
  }

  async function abrirInspeccion() {
    if (!form.formato_id) return
    setGuardando(true); setError(null); setAviso(null)
    try {
      const r = await fetch('/api/inspecciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formato_id: form.formato_id,
          sitio_id: form.sitio_id || null,
          fecha: form.fecha,
          hora: form.hora || null,
          responsable_lugar: form.responsable_lugar || null,
          lugar: form.lugar || null,
          ...(form.periodicidad ? { periodicidad: form.periodicidad } : {}),
        }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo abrir'); return }
      setAbriendo(false)
      window.location.href = `/dashboard/inspecciones/${d.inspeccion.id}`
    } finally { setGuardando(false) }
  }

  async function borrar(f: Fila) {
    if (!window.confirm(
      `¿Borrar la inspección ${f.consecutivo}?\n\n`
      + 'Se va con todo lo que se marcó en ella. No tiene vuelta atrás.'
    )) return
    setError(null); setAviso(null)
    const r = await fetch(`/api/inspecciones?id=${f.id}`, { method: 'DELETE' })
    const d = await r.json()
    if (!r.ok) { setError(d?.error || 'No se pudo borrar'); return }
    setAviso(`${d.consecutivo} se borró.`)
    await cargar()
  }

  const nombreFormato = (id: string) => {
    const f = formatos.find(x => x.id === id)
    return f ? `${f.codigo} · ${f.nombre}` : ''
  }

  const campo = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
  const estiloCampo = {
    background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)',
  }

  if (cargando) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={26} className="animate-spin mx-auto mb-3" style={{ color: 'var(--primary)' }} />
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Reuniendo las inspecciones…</p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Inspecciones
          </h1>
          <p className="text-sm mt-1 max-w-2xl" style={{ color: 'var(--text-dim)' }}>
            Se escoge el formato y el sitio, y los elementos los trae el inventario.
            En campo solo hay que marcar C, NC o NA.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {formatos.length > 0 && (
            <button onClick={() => setVerFormatos(true)}
              title="Ver los formatos que hay y bajar la hoja en blanco"
              className="px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-2"
              style={{ background: 'var(--bg-card)',
                border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <FileText size={15} /> Formatos
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md"
                style={{ background: 'var(--bg)', color: 'var(--text-faint)' }}>
                {formatos.length + 1}
              </span>
            </button>
          )}
          {puedeEditar && formatos.length > 0 && (
            <button onClick={abrirDialogo}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white flex items-center gap-2"
              style={{ background: 'var(--primary)' }}>
              <Plus size={15} /> Nueva inspección
            </button>
          )}
        </div>
      </div>

      <MatrizInspecciones formatos={formatos} inspecciones={filas} observaciones={observaciones} puedeEditar={puedeEditar} />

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

      {!filas.length ? (
        <div className="rounded-2xl p-10 text-center"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <ClipboardCheck size={30} className="mx-auto mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>Todavía no hay inspecciones</p>
          <p className="text-xs mt-1 max-w-md mx-auto" style={{ color: 'var(--text-dim)' }}>
            Abra una, escoja el sitio, y los extintores que hay ahí entran solos
            desde el inventario.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {carpetas.map(c => {
            const abierta = !carpetasCerradas.has(c.clave)
            return (
            <section key={c.clave || 'sin-fecha'}>
              <button type="button" aria-expanded={abierta}
                onClick={() => setCarpetasCerradas(prev => {
                  const sig = new Set(prev)
                  if (sig.has(c.clave)) sig.delete(c.clave); else sig.add(c.clave)
                  return sig
                })}
                className="w-full flex items-center gap-2.5 mb-2 px-1 text-left">
                {abierta
                  ? <FolderOpen size={16} style={{ color: 'var(--primary)' }} />
                  : <Folder size={16} style={{ color: 'var(--text-faint)' }} />}
                <span className="font-black text-sm" style={{ color: 'var(--text)' }}>{c.nombre}</span>
                <span className="text-[11px] font-bold font-mono px-1.5 py-0.5 rounded-md"
                  style={{ background: 'var(--bg)', color: 'var(--text-faint)' }}>
                  {c.lista.length}
                </span>
                <span className="flex-1 h-px" style={{ background: 'var(--border)' }} />
                <ChevronDown size={15} className={`shrink-0 transition-transform ${abierta ? '' : '-rotate-90'}`}
                  style={{ color: 'var(--text-faint)' }} />
              </button>
              {abierta && <div className="space-y-2">
          {c.lista.map(f => (
            <Link key={f.id} href={`/dashboard/inspecciones/${f.id}`}
              className="block rounded-xl p-3"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black font-mono text-sm" style={{ color: 'var(--text)' }}>
                      {f.consecutivo}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1"
                      style={f.estado === 'cerrada'
                        ? { background: 'rgba(16,185,129,0.2)', color: '#34D399' }
                        : { background: 'rgba(245,158,11,0.2)', color: '#FBBF24' }}>
                      {f.estado === 'cerrada' ? <Check size={10} /> : null}
                      {f.estado === 'cerrada' ? 'Cerrada' : 'Borrador'}
                    </span>
                    {f.nc > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1"
                        style={{ background: 'rgba(239,68,68,0.2)', color: '#F87171' }}>
                        <AlertTriangle size={10} /> {f.nc} NC
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
                    {nombreFormato(f.formato_id)}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                    {[f.finca_nombre, f.sitio_nombre].filter(Boolean).join(' › ') || 'Toda la empresa'}
                    {' · '}{f.fecha}{f.hora ? ` ${f.hora}` : ''}
                    {' · '}{f.elementos} elemento(s)
                    {f.responsable_nombre ? ` · ${f.responsable_nombre}` : ''}
                  </p>
                </div>
                {puedeBorrar && (
                  <button
                    onClick={e => { e.preventDefault(); e.stopPropagation(); borrar(f) }}
                    title="Borrar la inspección"
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: 'var(--bg)', color: '#F87171' }}>
                    <Trash2 size={13} />
                  </button>
                )}
                <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--text-faint)' }} />
              </div>
            </Link>
          ))}
              </div>}
            </section>
            )
          })}
        </div>
      )}

      {/* Los formatos, cuando se piden: no estorban la lista de inspecciones.
          Como los demás, no se cierra al picar el fondo. */}
      {verFormatos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="w-full max-w-2xl rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="font-black text-lg" style={{ color: 'var(--text)' }}>
              Formatos disponibles
            </h3>
            <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-dim)' }}>
              Los formatos del sistema. La flecha baja la hoja en blanco,
              para verla o imprimirla.
            </p>
            <div className="flex gap-2 flex-wrap">
              <div className="rounded-xl px-3 py-2 flex items-center gap-2"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <FileText size={14} style={{ color: 'var(--primary)' }} />
                <div>
                  <p className="text-xs font-bold font-mono" style={{ color: 'var(--text)' }}>
                    {CODIGO_OBC} <span className="font-sans font-normal" style={{ color: 'var(--text-faint)' }}>v1</span>
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>Observación basada en el comportamiento (OBC)</p>
                </div>
                <button onClick={bajarOBCEnBlanco}
                  title="Bajar la hoja en blanco, para verla o imprimirla."
                  className="ml-1 w-7 h-7 rounded-lg grid place-items-center shrink-0"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <Download size={13} style={{ color: 'var(--text-dim)' }} />
                </button>
                <Link href={RUTA_OBC} className="text-[11px] font-bold underline shrink-0" style={{ color: 'var(--primary)' }}>
                  Registrar
                </Link>
              </div>
              {formatos.map(f => (
                <div key={f.id} className="rounded-xl px-3 py-2 flex items-center gap-2"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                  <FileText size={14} style={{ color: 'var(--primary)' }} />
                  <div>
                    <p className="text-xs font-bold font-mono" style={{ color: 'var(--text)' }}>
                      {f.codigo} <span className="font-sans font-normal"
                        style={{ color: 'var(--text-faint)' }}>v{f.version}</span>
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{f.nombre}</p>
                  </div>
                  <button onClick={() => bajarEnBlanco(f.id)} disabled={!!bajando}
                    title="Bajar la hoja en blanco, para verla o imprimirla."
                    className="ml-1 w-7 h-7 rounded-lg grid place-items-center shrink-0 disabled:opacity-40"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                    {bajando === f.id
                      ? <Loader2 size={13} className="animate-spin" style={{ color: 'var(--text-dim)' }} />
                      : <Download size={13} style={{ color: 'var(--text-dim)' }} />}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end mt-5">
              <button onClick={() => setVerFormatos(false)}
                className="px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: 'var(--bg)',
                  border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* El diálogo no se cierra al picar el fondo: solo con Cancelar. */}
      {abriendo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="w-full max-w-md rounded-2xl p-5"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="font-black text-lg mb-4" style={{ color: 'var(--text)' }}>
              Nueva inspección
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Formato
                </label>
                <select value={form.formato_id}
                  onChange={e => {
                    setForm(f => ({ ...f, formato_id: e.target.value }))
                    contarElementos(e.target.value, form.sitio_id)
                  }}
                  className={campo} style={estiloCampo}>
                  {formatos.map(f => (
                    <option key={f.id} value={f.id}>{f.codigo} · {f.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Sitio
                </label>
                <select value={form.sitio_id}
                  onChange={e => {
                    setForm(f => ({ ...f, sitio_id: e.target.value }))
                    contarElementos(form.formato_id, e.target.value)
                  }}
                  className={campo} style={estiloCampo}>
                  <option value="">Todos los sitios de la empresa</option>
                  {sitiosActivos.map(s => {
                    const fi = fincas.find(x => x.id === s.finca_id)
                    return (
                      <option key={s.id} value={s.id}>
                        {fi ? `${fi.nombre} › ` : ''}{s.nombre}
                      </option>
                    )
                  })}
                </select>
                {cuantos !== null && (
                  <p className="text-[11px] mt-1.5"
                    style={{ color: cuantos ? 'var(--text-dim)' : '#FBBF24' }}>
                    {cuantos
                      ? `Entran ${cuantos} elemento(s) del inventario.`
                      : 'No hay elementos de ese tipo en el inventario: la hoja sale '
                        + 'con los renglones en blanco, para diligenciarla en campo.'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Lugar
                  <span className="font-normal" style={{ color: 'var(--text-faint)' }}> (lo que va en la hoja)</span>
                </label>
                <input value={form.lugar}
                  onChange={e => setForm(f => ({ ...f, lugar: e.target.value }))}
                  placeholder={
                    sitiosActivos.find(s => s.id === form.sitio_id)?.nombre
                    || 'Escríbalo si no está en la lista de sitios'}
                  className={campo} style={estiloCampo} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Fecha
                  </label>
                  <input type="date" value={form.fecha}
                    onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))}
                    // La rueda del ratón no cambia la fecha: se corría sola al
                    // bajar por el formulario.
                    onWheel={e => (e.target as HTMLInputElement).blur()}
                    className={campo} style={estiloCampo} />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                    Hora
                  </label>
                  <div className="flex gap-1.5">
                    <input type="time" value={form.hora}
                      onChange={e => setForm(f => ({ ...f, hora: e.target.value }))}
                      // Igual que la fecha: con la rueda encima se corría.
                      onWheel={e => (e.target as HTMLInputElement).blur()}
                      className={campo} style={estiloCampo} />
                    <button type="button"
                      onClick={() => {
                        // La hora de ahora, que es la que casi siempre va.
                        const n = new Date()
                        setForm(f => ({ ...f, hora:
                          String(n.getHours()).padStart(2, '0') + ':'
                          + String(n.getMinutes()).padStart(2, '0') }))
                      }}
                      title="Poner la hora de ahora"
                      className="px-2.5 rounded-lg text-[11px] font-bold shrink-0"
                      style={{ background: 'var(--bg)',
                        border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                      Ahora
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Periodicidad
                </label>
                <select value={form.periodicidad}
                  onChange={e => setForm(f => ({ ...f, periodicidad: e.target.value }))}
                  className={campo} style={estiloCampo}>
                  <option value="">La que trae el formato</option>
                  {PERIODICIDADES.filter(p => p.meses !== null).map(p => (
                    <option key={p.id} value={p.id}>{p.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Responsable del lugar
                  <span className="font-normal" style={{ color: 'var(--text-faint)' }}> (opcional)</span>
                </label>
                <input value={form.responsable_lugar}
                  onChange={e => setForm(f => ({ ...f, responsable_lugar: e.target.value }))}
                  placeholder="Quién responde por el sitio"
                  className={campo} style={estiloCampo} />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setAbriendo(false)}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                Cancelar
              </button>
              <button onClick={abrirInspeccion}
                disabled={!form.formato_id || guardando}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                style={{ background: 'var(--primary)' }}>
                {guardando ? 'Abriendo…' : 'Abrir y diligenciar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
