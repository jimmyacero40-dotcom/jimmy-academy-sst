'use client'

/**
 * Documentos SST: administración. Aquí se decide qué ve el trabajador en el
 * portal: si está publicado, cómo se llama, el resumen de inicio y las fechas.
 * El texto íntegro y la firma son el documento controlado y no se editan aquí.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BookOpen, ChevronDown, ChevronUp, Loader2, Save } from 'lucide-react'

interface Doc {
  id: string
  codigo: string
  titulo: string
  tipo: string
  area: string | null
  version: string
  fecha_elaboracion: string | null
  fecha_documento: string | null
  firma_fecha: string | null
  resumen: string[]
  activo: boolean
  orden: number
}

interface Borrador {
  titulo: string
  version: string
  fecha_elaboracion: string
  fecha_documento: string
  resumenTexto: string
  activo: boolean
  orden: string
}

const aBorrador = (d: Doc): Borrador => ({
  titulo: d.titulo,
  version: d.version,
  fecha_elaboracion: d.fecha_elaboracion ?? '',
  fecha_documento: d.fecha_documento ?? '',
  resumenTexto: d.resumen.join('\n'),
  activo: d.activo,
  orden: String(d.orden),
})

const campo = { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }

export default function DocumentosAdminPage() {
  const [lista, setLista] = useState<Doc[] | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ id: string; texto: string; ok: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = () =>
    fetch('/api/documentos-admin')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('No se pudieron cargar los documentos'))))
      .then((d: Doc[]) => {
        setLista(d)
        setBorradores(Object.fromEntries(d.map(x => [x.id, aBorrador(x)])))
      })
      .catch(e => setError(e.message))

  useEffect(() => { cargar() }, [])

  const cambiar = (id: string, cambios: Partial<Borrador>) =>
    setBorradores(b => ({ ...b, [id]: { ...b[id], ...cambios } }))

  const guardar = async (d: Doc) => {
    const b = borradores[d.id]
    if (!b) return
    setGuardando(d.id)
    setMensaje(null)
    const r = await fetch('/api/documentos-admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: d.id,
        titulo: b.titulo,
        version: b.version,
        fecha_elaboracion: b.fecha_elaboracion || null,
        fecha_documento: b.fecha_documento || null,
        resumen: b.resumenTexto.split('\n'),
        activo: b.activo,
        orden: Number(b.orden) || 0,
      }),
    })
    const json = await r.json().catch(() => ({}))
    setGuardando(null)
    if (!r.ok) {
      setMensaje({ id: d.id, texto: json.error ?? 'No se pudo guardar', ok: false })
      return
    }
    setMensaje({ id: d.id, texto: 'Guardado', ok: true })
    cargar()
  }

  if (error) return <div className="p-6 text-sm" style={{ color: '#EF4444' }}>{error}</div>
  if (!lista) {
    return (
      <div className="p-6 flex items-center gap-2 text-sm" style={{ color: 'var(--text-dim)' }}>
        <Loader2 size={14} className="animate-spin" /> Cargando documentos…
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <BookOpen size={18} /> Documentos SST
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
          Lo que el trabajador ve en su portal. Un documento inactivo deja de mostrarse, pero no se borra.
          El texto íntegro y la firma son el documento controlado y no se editan aquí.
        </p>
        <Link href="/dashboard/documentos-sst" className="text-xs font-semibold underline underline-offset-2"
          style={{ color: 'var(--primary)' }}>
          Ver la pantalla del trabajador
        </Link>
      </div>

      {lista.length === 0 && (
        <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No hay documentos cargados para esta empresa.</p>
      )}

      {lista.map(d => {
        const b = borradores[d.id] ?? aBorrador(d)
        const esAbierto = abierto === d.id
        return (
          <div key={d.id} className="terra-card overflow-hidden">
            <button onClick={() => setAbierto(esAbierto ? null : d.id)}
              className="w-full p-4 flex items-center gap-3 text-left">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{d.titulo}</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                  {d.codigo} · Versión {d.version}{d.area ? ` · ${d.area}` : ''}
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded"
                style={d.activo
                  ? { background: '#10B98120', color: '#10B981' }
                  : { background: '#EF444420', color: '#EF4444' }}>
                {d.activo ? 'Publicado' : 'Oculto'}
              </span>
              {esAbierto ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {esAbierto && (
              <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="grid gap-3 md:grid-cols-2 pt-3">
                  <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                    Título
                    <input value={b.titulo} onChange={e => cambiar(d.id, { titulo: e.target.value })}
                      className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>
                  <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                    Versión
                    <input value={b.version} onChange={e => cambiar(d.id, { version: e.target.value })}
                      className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>
                  <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                    Fecha de elaboración (como aparece en el documento)
                    <input value={b.fecha_elaboracion} onChange={e => cambiar(d.id, { fecha_elaboracion: e.target.value })}
                      className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>
                  <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                    Fecha del documento (como aparece en el texto)
                    <input value={b.fecha_documento} onChange={e => cambiar(d.id, { fecha_documento: e.target.value })}
                      className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>
                  <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                    Orden en la lista
                    <input type="number" value={b.orden} onChange={e => cambiar(d.id, { orden: e.target.value })}
                      className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>
                  <label className="text-xs flex items-center gap-2 self-end pb-2" style={{ color: 'var(--text)' }}>
                    <input type="checkbox" checked={b.activo} onChange={e => cambiar(d.id, { activo: e.target.checked })} />
                    Publicado (el trabajador lo ve)
                  </label>
                </div>

                <label className="text-xs space-y-1 block" style={{ color: 'var(--text-dim)' }}>
                  Resumen de inicio: una idea por línea. Si una idea tiene dos puntos, lo que va antes queda en negrita.
                  <textarea value={b.resumenTexto} onChange={e => cambiar(d.id, { resumenTexto: e.target.value })}
                    rows={6} className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                </label>

                <div className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  Firma: {d.firma_fecha ? `sello del ${d.firma_fecha}` : 'sin sello'}
                </div>

                <div className="flex items-center gap-3">
                  <button onClick={() => guardar(d)} disabled={guardando === d.id}
                    className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold disabled:opacity-60"
                    style={{ background: '#243C2C', color: '#fff' }}>
                    {guardando === d.id ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                    Guardar cambios
                  </button>
                  {mensaje?.id === d.id && (
                    <span className="text-xs" style={{ color: mensaje.ok ? '#10B981' : '#EF4444' }}>{mensaje.texto}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
