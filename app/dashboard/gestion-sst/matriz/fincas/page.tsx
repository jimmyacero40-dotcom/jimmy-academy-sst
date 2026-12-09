'use client'

import { useState, useEffect, useCallback } from 'react'

type Finca = { id: string; nombre: string; activa: boolean; usos: number; lugares: string[] }

/**
 * Catálogo de fincas de la Matriz de Mejoras.
 *
 * La zona de cada registro se escribe «FINCA - LUGAR». Aquí se mantiene la
 * lista de fincas: agregar una nueva, corregir el nombre (se arrastra a los
 * registros que ya la usan) o desactivar una que ya no opera, sin perder los
 * registros históricos que la nombran.
 */
export default function FincasPage() {
  const [fincas, setFincas] = useState<Finca[]>([])
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [nueva, setNueva] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/matriz/fincas', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setFincas(d.fincas ?? []); setPuedeEditar(!!d.puedeEditar)
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function pedir(metodo: string, cuerpo?: any, query = '') {
    setError(null); setAviso(null)
    const r = await fetch('/api/matriz/fincas' + query, {
      method: metodo,
      headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    })
    const d = await r.json()
    if (!r.ok) { setError(d?.error || 'No se pudo guardar'); return null }
    await cargar()
    return d
  }

  async function agregar() {
    if (!nueva.trim()) return
    const d = await pedir('POST', { nombre: nueva })
    if (d) { setNueva(''); setAviso(`Finca «${d.finca?.nombre}» agregada.`) }
  }

  async function guardarNombre() {
    if (!editando?.nombre.trim()) return
    const d = await pedir('PATCH', { id: editando.id, nombre: editando.nombre })
    if (d) {
      setEditando(null)
      setAviso(d.renombrados
        ? `Nombre cambiado. Se actualizó la zona de ${d.renombrados} registro(s) de la matriz.`
        : 'Nombre cambiado.')
    }
  }

  async function alternar(f: Finca) {
    await pedir('PATCH', { id: f.id, activa: !f.activa })
  }

  async function borrar(f: Finca) {
    if (!window.confirm(`¿Quitar la finca «${f.nombre}» del catálogo?`)) return
    const d = await pedir('DELETE', undefined, `?id=${f.id}`)
    if (d?.desactivada) setAviso(`«${f.nombre}» se usa en ${d.usos} registro(s): no se borró, quedó desactivada.`)
    else if (d?.borrada) setAviso(`«${f.nombre}» se quitó del catálogo.`)
  }

  const campo = 'px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none focus:border-emerald-500'

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-800">Fincas</h1>
        <p className="text-sm text-gray-500 mt-1">
          La zona de cada registro de la Matriz de Mejoras se escribe <strong>FINCA - LUGAR</strong>.
          Esta es la lista de fincas entre las que se escoge.
        </p>
      </div>

      {error && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3">{error}</div>}
      {aviso && <div className="mb-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm p-3">{aviso}</div>}

      {puedeEditar && (
        <div className="mb-4 flex gap-2">
          <input value={nueva} onChange={e => setNueva(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') agregar() }}
            placeholder="Nombre de la finca nueva" className={`${campo} flex-1`} />
          <button onClick={agregar} disabled={!nueva.trim()}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
            Agregar
          </button>
        </div>
      )}

      {cargando ? <p className="text-gray-500 text-sm">Cargando…</p> : (
        <div className="space-y-2">
          {fincas.map(f => (
            <div key={f.id}
              className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${f.activa ? 'border-gray-200 bg-white' : 'border-gray-200 bg-gray-50'}`}>
              <div className="min-w-0 flex-1">
                {editando?.id === f.id ? (
                  <div className="flex gap-2">
                    <input value={editando.nombre} autoFocus
                      onChange={e => setEditando({ id: f.id, nombre: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') guardarNombre() }}
                      className={`${campo} flex-1`} />
                    <button onClick={guardarNombre} className="text-sm font-semibold text-emerald-700">Guardar</button>
                    <button onClick={() => setEditando(null)} className="text-sm text-gray-400">Cancelar</button>
                  </div>
                ) : (
                  <p className={`font-semibold ${f.activa ? 'text-gray-800' : 'text-gray-400 line-through'}`}>
                    {f.nombre}
                  </p>
                )}
                <p className="text-xs text-gray-400 mt-1">
                  {f.usos} registro(s) en la matriz
                  {f.lugares.length ? ` · ${f.lugares.length} lugar(es): ${f.lugares.slice(0, 4).join(', ')}${f.lugares.length > 4 ? '…' : ''}` : ''}
                </p>
              </div>
              {puedeEditar && editando?.id !== f.id && (
                <div className="flex flex-col items-end gap-1 flex-shrink-0 w-[150px]">
                  <button onClick={() => setEditando({ id: f.id, nombre: f.nombre })}
                    className="text-xs text-emerald-700 hover:underline">Cambiar el nombre</button>
                  <button onClick={() => alternar(f)} className="text-xs text-gray-500 hover:underline">
                    {f.activa ? 'Desactivar' : 'Volver a activar'}
                  </button>
                  <button onClick={() => borrar(f)} className="text-xs text-gray-400 hover:text-red-600">Quitar</button>
                </div>
              )}
            </div>
          ))}
          {!fincas.length && <p className="text-gray-500 text-sm py-8 text-center">Todavía no hay fincas en el catálogo.</p>}
        </div>
      )}

      <p className="text-xs text-gray-400 mt-6">
        Al cambiar el nombre de una finca se corrige también la zona de los registros de la matriz
        que la nombran, para que no queden apuntando a una finca que ya no existe. Una finca con
        registros no se borra: queda desactivada y deja de aparecer para escoger.
      </p>
    </div>
  )
}
