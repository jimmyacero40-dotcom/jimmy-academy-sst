'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { MapPin, Plus, Loader2, Pencil, Trash2, EyeOff, Eye, Info } from 'lucide-react'
import type { Sitio } from '@/lib/recursos'

type Finca = { id: string; nombre: string; activa: boolean }

/**
 * Catálogo de sitios: el nivel intermedio entre la finca y el recurso.
 *
 * Un extintor no vive «en la finca»: vive en la bodega de agroquímicos de la
 * finca. Ese lugar es el sitio, y de él cuelgan todos los recursos de
 * emergencia. Un sitio con recursos no se borra: se desactiva, para no dejar
 * recursos apuntando a un lugar que desapareció.
 */
export default function SitiosPage() {
  const [sitios, setSitios] = useState<Sitio[]>([])
  const [fincas, setFincas] = useState<Finca[]>([])
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  // El formulario de alta y el de edición son el mismo: `editando` dice si
  // es uno nuevo (null) o cuál se está cambiando.
  const [abierto, setAbierto] = useState(false)
  const [editando, setEditando] = useState<Sitio | null>(null)
  const [form, setForm] = useState({ nombre: '', finca_id: '', descripcion: '' })
  const [verInactivos, setVerInactivos] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/emergencias/sitios', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setSitios(d.sitios ?? [])
      setFincas(d.fincas ?? [])
      setPuedeEditar(!!d.puedeEditar)
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  function abrirNuevo() {
    setEditando(null)
    setForm({ nombre: '', finca_id: fincas[0]?.id ?? '', descripcion: '' })
    setAbierto(true)
  }

  function abrirEdicion(s: Sitio) {
    setEditando(s)
    setForm({
      nombre: s.nombre,
      finca_id: s.finca_id ?? '',
      descripcion: s.descripcion ?? '',
    })
    setAbierto(true)
  }

  async function guardar() {
    if (!form.nombre.trim()) return
    setGuardando(true); setError(null); setAviso(null)
    try {
      const cuerpo = {
        ...(editando ? { id: editando.id } : {}),
        nombre: form.nombre.trim(),
        finca_id: form.finca_id || null,
        descripcion: form.descripcion.trim() || null,
      }
      const r = await fetch('/api/emergencias/sitios', {
        method: editando ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo guardar'); return }
      setAbierto(false)
      setAviso(editando ? 'Sitio actualizado.' : `Sitio «${form.nombre.trim()}» agregado.`)
      await cargar()
    } finally { setGuardando(false) }
  }

  async function alternar(s: Sitio) {
    setError(null); setAviso(null)
    const r = await fetch('/api/emergencias/sitios', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: s.id, activo: !s.activo }),
    })
    const d = await r.json()
    if (!r.ok) { setError(d?.error || 'No se pudo cambiar'); return }
    await cargar()
  }

  async function borrar(s: Sitio) {
    if (!window.confirm(`¿Quitar el sitio «${s.nombre}» del catálogo?`)) return
    setError(null); setAviso(null)
    const r = await fetch(`/api/emergencias/sitios?id=${s.id}`, { method: 'DELETE' })
    const d = await r.json()
    if (!r.ok) { setError(d?.error || 'No se pudo borrar'); return }
    if (d?.desactivado) {
      setAviso(`«${s.nombre}» tiene ${d.recursos} recurso(s): no se borró, quedó desactivado.`)
    } else {
      setAviso(`«${s.nombre}» se quitó del catálogo.`)
    }
    await cargar()
  }

  // Agrupados por finca, que es como uno los piensa al caminar el predio.
  const porFinca = useMemo(() => {
    const lista = verInactivos ? sitios : sitios.filter(s => s.activo)
    const grupos = new Map<string, { nombre: string; sitios: Sitio[] }>()
    for (const s of lista) {
      const clave = s.finca_id ?? 'sin'
      if (!grupos.has(clave)) {
        grupos.set(clave, { nombre: s.finca_nombre ?? 'Sin finca asignada', sitios: [] })
      }
      grupos.get(clave)!.sitios.push(s)
    }
    return [...grupos.entries()].sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, 'es'))
  }, [sitios, verInactivos])

  const inactivos = sitios.filter(s => !s.activo).length

  const campo = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
  const estiloCampo = {
    background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)',
  }

  if (cargando) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={26} className="animate-spin mx-auto mb-3" style={{ color: 'var(--primary)' }} />
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Cargando los sitios…</p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Sitios
          </h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: 'var(--text-dim)' }}>
            El lugar físico donde vive cada recurso de emergencia. Un extintor no
            está «en la finca»: está en la bodega de agroquímicos de la finca.
          </p>
        </div>
        {puedeEditar && (
          <button onClick={abrirNuevo}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white flex items-center gap-2 shrink-0"
            style={{ background: 'var(--primary)' }}>
            <Plus size={15} /> Nuevo sitio
          </button>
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

      {!fincas.length && (
        <div className="mb-4 rounded-xl p-3 text-sm flex items-start gap-2"
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#FBBF24' }}>
          <Info size={15} className="mt-0.5 shrink-0" />
          <span>
            Todavía no hay fincas registradas. Puede crear sitios sin finca y
            asignárselas después, pero es más ordenado registrar primero las
            fincas en <strong>Gestión SST › Fincas</strong>.
          </span>
        </div>
      )}

      {inactivos > 0 && (
        <button onClick={() => setVerInactivos(v => !v)}
          className="mb-3 text-xs font-bold flex items-center gap-1.5"
          style={{ color: 'var(--text-dim)' }}>
          {verInactivos ? <EyeOff size={13} /> : <Eye size={13} />}
          {verInactivos ? 'Ocultar' : 'Ver'} los {inactivos} sitio(s) desactivado(s)
        </button>
      )}

      {!porFinca.length ? (
        <div className="rounded-2xl p-10 text-center"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <MapPin size={30} className="mx-auto mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>Todavía no hay sitios</p>
          <p className="text-xs mt-1 max-w-md mx-auto" style={{ color: 'var(--text-dim)' }}>
            Empiece por los lugares donde de verdad hay recursos: bodega, taller,
            casino, oficina. No hace falta mapear la finca entera de una vez.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {porFinca.map(([clave, grupo]) => (
            <div key={clave}>
              <h2 className="text-xs font-black uppercase tracking-wider mb-2 px-1"
                style={{ color: 'var(--text-faint)' }}>
                {grupo.nombre}
                <span className="ml-2 font-mono font-bold">{grupo.sitios.length}</span>
              </h2>
              <div className="space-y-2">
                {grupo.sitios.map(s => (
                  <div key={s.id} className="rounded-xl p-3 flex items-start justify-between gap-3"
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      opacity: s.activo ? 1 : 0.55,
                    }}>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                        {s.nombre}
                        {!s.activo && (
                          <span className="ml-2 text-[10px] font-black uppercase px-1.5 py-0.5 rounded"
                            style={{ background: 'var(--bg)', color: 'var(--text-faint)' }}>
                            desactivado
                          </span>
                        )}
                      </p>
                      {s.descripcion && (
                        <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>{s.descripcion}</p>
                      )}
                      <p className="text-[11px] mt-1 font-mono" style={{ color: 'var(--text-faint)' }}>
                        {s.recursos ? `${s.recursos} recurso(s)` : 'sin recursos todavía'}
                      </p>
                    </div>
                    {puedeEditar && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => abrirEdicion(s)} title="Cambiar el nombre, la finca o la nota"
                          className="w-8 h-8 rounded-lg flex items-center justify-center"
                          style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
                          <Pencil size={14} />
                        </button>
                        <button onClick={() => alternar(s)}
                          title={s.activo
                            ? 'Desactivar: deja de ofrecerse al registrar recursos, pero los que ya tiene se conservan'
                            : 'Volver a activar'}
                          className="w-8 h-8 rounded-lg flex items-center justify-center"
                          style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
                          {s.activo ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button onClick={() => borrar(s)} title="Quitar del catálogo"
                          className="w-8 h-8 rounded-lg flex items-center justify-center"
                          style={{ background: 'var(--bg)', color: '#F87171' }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* El diálogo no se cierra al picar el fondo: solo con Cancelar. */}
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="w-full max-w-md rounded-2xl p-5"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="font-black text-lg mb-4" style={{ color: 'var(--text)' }}>
              {editando ? 'Cambiar el sitio' : 'Nuevo sitio'}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Nombre del sitio
                </label>
                <input value={form.nombre} autoFocus
                  onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') guardar() }}
                  placeholder="Bodega de agroquímicos"
                  className={campo} style={estiloCampo} />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Finca
                </label>
                <select value={form.finca_id}
                  onChange={e => setForm(f => ({ ...f, finca_id: e.target.value }))}
                  className={campo} style={estiloCampo}>
                  <option value="">— Sin finca —</option>
                  {fincas.map(f => (
                    <option key={f.id} value={f.id}>{f.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                  Nota <span className="font-normal" style={{ color: 'var(--text-faint)' }}>(opcional)</span>
                </label>
                <input value={form.descripcion}
                  onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                  placeholder="Contiguo al taller, entrada por el patio"
                  className={campo} style={estiloCampo} />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setAbierto(false)}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                Cancelar
              </button>
              <button onClick={guardar} disabled={!form.nombre.trim() || guardando}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                style={{ background: 'var(--primary)' }}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
