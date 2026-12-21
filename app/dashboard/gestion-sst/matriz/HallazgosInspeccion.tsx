'use client'

/**
 * Los hallazgos de las inspecciones, antes de entrar a la Matriz de Mejoras.
 *
 * Aquí llegan lo que las inspecciones dejaron mal, sin pasar todavía a la
 * matriz. Se revisa cada uno, se unen los que se parecen (por ejemplo, los
 * extintores que tienen la misma falla) en un solo hallazgo, se descartan los
 * que no aplican y se aprueba lo que sí: solo al aprobar se crea el registro en
 * la matriz.
 *
 * Se cierra con Cancelar o con la X, no al picar el fondo: una revisión a
 * medias no se pierde por un clic afuera.
 */

import { useEffect, useMemo, useState } from 'react'
import { X, Link2, Scissors, Trash2, Send, Loader2, Search, CheckCircle2, AlertCircle } from 'lucide-react'

type Pendiente = {
  id: string
  inspeccion_id: string | null
  inspeccion_item_id: string | null
  criterio_id: string
  formato_codigo: string | null
  consecutivo: string | null
  tarea: string | null
  zona: string | null
  descripcion: string
  responsable: string | null
  fecha: string | null
  grupo: string | null
}

const PRIORIDADES = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA'] as const
const unicos = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])]

/**
 * El texto que se propone para el hallazgo conjunto: si todos dicen lo mismo,
 * se dice una vez y se listan los elementos; si no, cada uno con su lugar.
 */
export function textoPropuesto(filas: Pendiente[]): string {
  if (filas.length === 1) return filas[0].descripcion
  const textos = unicos(filas.map(f => f.descripcion))
  const lugares = unicos(filas.map(f => f.zona)).join(', ')
  if (textos.length === 1) {
    return `${textos[0]} Elementos: ${lugares || 'varios'}.`
  }
  return filas.map(f => `${f.zona ? f.zona + ': ' : ''}${f.descripcion}`).join('\n')
}

export default function HallazgosInspeccion({ onCerrar, onAprobado }: {
  onCerrar: () => void
  onAprobado: (numero: string) => void
}) {
  const [pendientes, setPendientes] = useState<Pendiente[]>([])
  const [cargando, setCargando] = useState(true)
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState('')
  const [formato, setFormato] = useState('')
  const [pasando, setPasando] = useState(false)
  const [revisando, setRevisando] = useState<null | 'pasar'>(null)
  const [texto, setTexto] = useState('')
  const [responsable, setResponsable] = useState('')
  const [prioridad, setPrioridad] = useState<string>('MEDIA')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  async function cargar() {
    setCargando(true)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudieron leer los hallazgos')
      setPendientes(d.pendientes ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }

  useEffect(() => { cargar() }, [])

  const formatos = useMemo(() => unicos(pendientes.map(p => p.formato_codigo)).sort(), [pendientes])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return pendientes.filter(p => {
      if (formato && p.formato_codigo !== formato) return false
      if (!q) return true
      return `${p.zona ?? ''} ${p.descripcion} ${p.tarea ?? ''} ${p.responsable ?? ''} ${p.consecutivo ?? ''}`
        .toLowerCase().includes(q)
    })
  }, [pendientes, busca, formato])

  // Los unidos van juntos, cada grupo con su encabezado; lo demás, uno por uno.
  const bloques = useMemo(() => {
    const porGrupo = new Map<string, Pendiente[]>()
    const sueltos: Pendiente[] = []
    for (const p of visibles) {
      if (p.grupo) porGrupo.set(p.grupo, [...(porGrupo.get(p.grupo) ?? []), p])
      else sueltos.push(p)
    }
    return { grupos: [...porGrupo.entries()], sueltos }
  }, [visibles])

  const elegidos = pendientes.filter(p => seleccion.has(p.id))

  function alternar(id: string) {
    setSeleccion(s => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  async function accion(accionNombre: 'unir' | 'separar' | 'descartar', ids: string[]) {
    setError(null); setAviso(null)
    if (accionNombre === 'descartar' && !window.confirm(`¿Descartar ${ids.length} ${ids.length === 1 ? 'hallazgo' : 'hallazgos'}? No pasan a la matriz.`)) return
    setPasando(true)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, accion: accionNombre }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo hacer el cambio')
      setSeleccion(new Set())
      setAviso(accionNombre === 'unir' ? 'Unidos en un solo hallazgo'
        : accionNombre === 'separar' ? 'Separados' : 'Descartados')
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(false)
  }

  function abrirAprobacion() {
    setError(null); setAviso(null)
    setTexto(textoPropuesto(elegidos))
    setResponsable(unicos(elegidos.map(p => p.responsable))[0] ?? '')
    setPrioridad('MEDIA')
    setRevisando('pasar')
  }

  async function aprobar() {
    setPasando(true); setError(null)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: elegidos.map(p => p.id), descripcion: texto, responsable, prioridad }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo pasar a la matriz')
      setRevisando(null)
      setSeleccion(new Set())
      setAviso(`Pasado a la matriz como ${d.numero}`)
      onAprobado(d.numero)
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(false)
  }

  const fila = (p: Pendiente, enGrupo: boolean) => {
    const marcado = seleccion.has(p.id)
    return (
      <label key={p.id} className="flex items-start gap-3 px-3 py-2.5 cursor-pointer"
        style={{ borderTop: enGrupo ? '1px dashed var(--border)' : '1px solid var(--border-subtle)',
          background: marcado ? 'rgba(14,165,233,0.08)' : 'transparent' }}>
        <input type="checkbox" checked={marcado} onChange={() => alternar(p.id)} className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap text-[11px]" style={{ color: 'var(--text-faint)' }}>
            <span className="font-mono font-bold" style={{ color: 'var(--text-dim)' }}>
              {p.formato_codigo ?? 'Inspección'} {p.consecutivo ?? ''}
            </span>
            {p.zona && <span>· {p.zona}</span>}
            {p.fecha && <span>· {p.fecha}</span>}
          </div>
          <p className="text-xs mt-0.5 break-words" style={{ color: 'var(--text)' }}>{p.descripcion}</p>
          {(p.tarea || p.responsable) && (
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
              {p.tarea}{p.responsable ? ` · responsable: ${p.responsable}` : ''}
            </p>
          )}
        </div>
      </label>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-5xl rounded-2xl shadow-2xl flex flex-col max-h-[92vh]"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex-1">
            <h2 className="text-base font-black" style={{ color: 'var(--text)' }}>Hallazgos de inspecciones</h2>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              Lo que las inspecciones dejaron mal. Revise, una los que se parecen y pase a la matriz lo que aplica.
              Todavía no están en la matriz.
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-3 flex flex-wrap items-center gap-2" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="relative flex-1 min-w-[200px]">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por zona, texto o responsable"
              className="w-full pl-8 pr-3 py-2 rounded-lg text-xs outline-none"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
          </div>
          <select value={formato} onChange={e => setFormato(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs outline-none"
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
            <option value="">Todos los formatos</option>
            {formatos.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <button onClick={() => accion('unir', [...seleccion])} disabled={seleccion.size < 2 || pasando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40"
            style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'rgba(99,102,241,0.06)' }}>
            <Link2 size={13} /> Unir ({seleccion.size})
          </button>
          <button onClick={() => accion('separar', elegidos.filter(p => p.grupo).map(p => p.id))}
            disabled={!elegidos.some(p => p.grupo) || pasando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
            <Scissors size={13} /> Separar
          </button>
          <button onClick={() => accion('descartar', [...seleccion])} disabled={!seleccion.size || pasando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40"
            style={{ border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444', background: 'transparent' }}>
            <Trash2 size={13} /> Descartar
          </button>
          <button onClick={abrirAprobacion} disabled={!seleccion.size || pasando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40"
            style={{ background: '#0EA5E9' }}>
            <Send size={13} /> Pasar a la matriz ({seleccion.size})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && (
            <p className="mx-5 mt-3 text-xs flex items-start gap-1.5" style={{ color: '#EF4444' }}>
              <AlertCircle size={12} className="flex-shrink-0 mt-0.5" /> {error}
            </p>
          )}
          {aviso && (
            <p className="mx-5 mt-3 text-xs flex items-start gap-1.5" style={{ color: '#10B981' }}>
              <CheckCircle2 size={12} className="flex-shrink-0 mt-0.5" /> {aviso}
            </p>
          )}

          {revisando === 'pasar' && (
            <div className="mx-5 mt-3 rounded-xl p-4 space-y-3" style={{ background: 'var(--bg)', border: '1px solid rgba(14,165,233,0.3)' }}>
              <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                Así quedará en la matriz ({elegidos.length} {elegidos.length === 1 ? 'elemento' : 'elementos'})
              </p>
              <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4}
                className="w-full px-3 py-2 rounded-lg text-xs outline-none"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              <div className="grid grid-cols-2 gap-3">
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                  Responsable
                  <input value={responsable} onChange={e => setResponsable(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg text-xs outline-none"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </label>
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                  Prioridad
                  <select value={prioridad} onChange={e => setPrioridad(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg text-xs outline-none"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    {PRIORIDADES.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setRevisando(null)} disabled={pasando}
                  className="px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
                  Cancelar
                </button>
                <button onClick={aprobar} disabled={pasando || !texto.trim()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40"
                  style={{ background: '#0EA5E9' }}>
                  {pasando ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  Pasar a la matriz
                </button>
              </div>
            </div>
          )}

          {cargando ? (
            <div className="py-10 text-center"><Loader2 size={18} className="animate-spin mx-auto" style={{ color: '#0EA5E9' }} /></div>
          ) : pendientes.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--text-faint)' }}>
              No hay hallazgos de inspecciones por revisar.
            </p>
          ) : (
            <div className="px-5 py-3 space-y-3">
              {bloques.grupos.map(([id, filas]) => (
                <div key={id} className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(99,102,241,0.4)' }}>
                  <div className="flex items-center justify-between px-3 py-2 text-xs font-bold"
                    style={{ background: 'rgba(99,102,241,0.08)', color: '#6366F1' }}>
                    <span>Unido: un solo hallazgo para {filas.length} elementos</span>
                    <button onClick={() => accion('separar', filas.map(f => f.id))} disabled={pasando}
                      className="text-[11px] underline" style={{ color: 'var(--text-dim)' }}>
                      Separar
                    </button>
                  </div>
                  {filas.map(f => fila(f, true))}
                </div>
              ))}
              {bloques.sueltos.length > 0 && (
                <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                  {bloques.sueltos.map(f => fila(f, false))}
                </div>
              )}
              {bloques.grupos.length === 0 && bloques.sueltos.length === 0 && (
                <p className="py-6 text-center text-xs" style={{ color: 'var(--text-faint)' }}>Nada coincide con la búsqueda.</p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3" style={{ borderTop: '1px solid var(--border)' }}>
          <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
            {pendientes.length} por revisar · se marcan con la casilla de cada uno
          </p>
          <button onClick={onCerrar} className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
