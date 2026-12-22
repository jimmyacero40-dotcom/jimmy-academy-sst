'use client'

/**
 * Hallazgos de las inspecciones, antes de entrar a la Matriz de Mejoras.
 *
 * Aquí se revisa cada no conforme: se unen los que se parecen (por ejemplo, los
 * extintores con la misma falla) en un solo hallazgo, se descartan los que no
 * aplican, y se aprueban los que sí, que es lo que crea el registro en la matriz.
 * Lo que ya está en la matriz se puede devolver a revisión desde aquí.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link2, Scissors, Trash2, Send, Undo2, RotateCcw, Loader2 } from 'lucide-react'
import {
  HallazgosShell, ResumenLinea, BarraFiltros, Boton, Tarjeta, Aviso,
} from '@/components/matriz/HallazgosComun'

type Hallazgo = {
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
  estado: 'pendiente' | 'aprobado' | 'descartado'
  matriz_numero: string | null
  matriz_registro_id: string | null
  legado?: boolean
}

const PRIORIDADES = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA'] as const
const unicos = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])]

/**
 * El texto que se propone para el hallazgo: si todos dicen lo mismo, se dice una
 * vez y se listan los elementos; si no, cada uno con su lugar.
 */
function textoPropuesto(filas: Hallazgo[]): string {
  if (filas.length === 1) return filas[0].descripcion
  const textos = unicos(filas.map(f => f.descripcion))
  const lugares = unicos(filas.map(f => f.zona)).join(', ')
  if (textos.length === 1) return `${textos[0]} Elementos: ${lugares || 'varios'}.`
  return filas.map(f => `${f.zona ? f.zona + ': ' : ''}${f.descripcion}`).join('\n')
}

const ESTADO = {
  pendiente: { texto: 'Por revisar', tono: 'ambar' as const },
  aprobado: { texto: 'En la matriz', tono: 'verde' as const },
  descartado: { texto: 'Descartado', tono: 'rojo' as const },
}

export default function HallazgosInspeccionesPage() {
  const [items, setItems] = useState<Hallazgo[]>([])
  const [cargando, setCargando] = useState(true)
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<'pendiente' | 'aprobado' | 'descartado' | 'todos'>('pendiente')
  const [formato, setFormato] = useState('')
  const [pasando, setPasando] = useState(false)
  const [aprobando, setAprobando] = useState(false)
  const [texto, setTexto] = useState('')
  const [responsable, setResponsable] = useState('')
  const [prioridad, setPrioridad] = useState<string>('MEDIA')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudieron leer los hallazgos')
      setItems(d.hallazgos ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const cuentas = useMemo(() => ({
    pendiente: items.filter(i => i.estado === 'pendiente').length,
    aprobado: items.filter(i => i.estado === 'aprobado').length,
    descartado: items.filter(i => i.estado === 'descartado').length,
  }), [items])

  const formatos = useMemo(() => unicos(items.map(i => i.formato_codigo)).sort(), [items])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return items.filter(i => {
      if (estadoFiltro !== 'todos' && i.estado !== estadoFiltro) return false
      if (formato && i.formato_codigo !== formato) return false
      if (!q) return true
      return `${i.zona ?? ''} ${i.descripcion} ${i.tarea ?? ''} ${i.responsable ?? ''} ${i.consecutivo ?? ''} ${i.matriz_numero ?? ''}`
        .toLowerCase().includes(q)
    })
  }, [items, busca, estadoFiltro, formato])

  // Los unidos van juntos, con su encabezado; lo demás, uno por uno.
  const bloques = useMemo(() => {
    const porGrupo = new Map<string, Hallazgo[]>()
    const sueltos: Hallazgo[] = []
    for (const p of visibles) {
      if (p.grupo) porGrupo.set(p.grupo, [...(porGrupo.get(p.grupo) ?? []), p])
      else sueltos.push(p)
    }
    return { grupos: [...porGrupo.entries()], sueltos }
  }, [visibles])

  const elegidos = items.filter(i => seleccion.has(i.id))
  const todos = (estado: Hallazgo['estado']) => elegidos.length > 0 && elegidos.every(e => e.estado === estado)

  function alternar(id: string) {
    setSeleccion(s => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  async function accion(nombre: 'unir' | 'separar' | 'descartar' | 'restaurar' | 'devolver', ids: string[]) {
    setError(null); setAviso(null)
    if (nombre === 'descartar' && !window.confirm(`¿Descartar ${ids.length} ${ids.length === 1 ? 'hallazgo' : 'hallazgos'}? No pasan a la matriz.`)) return
    if (nombre === 'devolver' && !window.confirm(
      `¿Devolver ${ids.length} ${ids.length === 1 ? 'hallazgo' : 'hallazgos'} a revisión?\n\n`
      + `Se borra ${ids.length === 1 ? 'su registro' : 'sus registros'} de la Matriz de Mejoras y el número se quita de la inspección. Podrá aprobarlo de nuevo cuando lo revise.`)) return
    setPasando(true)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, accion: nombre }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo hacer el cambio')
      setSeleccion(new Set())
      setAviso({
        unir: 'Unidos en un solo hallazgo',
        separar: 'Separados',
        descartar: 'Descartados',
        restaurar: 'Devueltos a por revisar',
        devolver: `Devueltos a revisión${d.devueltos?.length ? ': ' + d.devueltos.join(', ') : ''}`,
      }[nombre])
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(false)
  }

  function abrirAprobacion() {
    setError(null); setAviso(null)
    setTexto(textoPropuesto(elegidos))
    setResponsable(unicos(elegidos.map(p => p.responsable))[0] ?? '')
    setPrioridad('MEDIA')
    setAprobando(true)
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
      setAprobando(false)
      setSeleccion(new Set())
      setAviso(`Pasado a la matriz como ${d.numero}`)
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(false)
  }

  function tarjeta(p: Hallazgo, enGrupo: boolean) {
    const legado = !!p.legado
    const est = ESTADO[p.estado]
    return (
      <Tarjeta key={p.id} enGrupo={enGrupo}
        marcado={seleccion.has(p.id)} onMarcar={() => alternar(p.id)}
        pill={legado ? { texto: 'En la matriz (antes de la revisión)', tono: 'verde' } : { texto: est.texto, tono: est.tono }}
        encabezado={`${p.formato_codigo ?? 'Inspección'} ${p.consecutivo ?? ''}`.trim()}
        texto={p.descripcion}
        detalle={[
          p.zona,
          p.fecha,
          p.tarea,
          p.responsable ? `responsable: ${p.responsable}` : null,
          p.matriz_numero ? `matriz: ${p.matriz_numero}` : null,
        ].filter(Boolean).join(' · ')}
      />
    )
  }

  const opciones = [
    { valor: 'pendiente', texto: `Por revisar (${cuentas.pendiente})` },
    { valor: 'aprobado', texto: `En la matriz (${cuentas.aprobado})` },
    { valor: 'descartado', texto: `Descartados (${cuentas.descartado})` },
    { valor: 'todos', texto: 'Todos' },
  ]

  return (
    <HallazgosShell activa="inspecciones"
      titulo="Hallazgos de inspecciones"
      descripcion="Lo que las inspecciones dejaron mal. Revise aquí antes de que entre a la Matriz de Mejoras: una los que se parecen, descarte lo que no aplica y pase a la matriz lo que sí.">

      <ResumenLinea cargando={cargando} onActualizar={cargar}
        texto={`${cuentas.pendiente} por revisar · ${cuentas.aprobado} en la matriz · ${cuentas.descartado} descartados`} />

      {error && <Aviso tipo="error" texto={error} />}
      {aviso && <Aviso tipo="ok" texto={aviso} />}

      <BarraFiltros busca={busca} onBusca={setBusca}
        estado={estadoFiltro} onEstado={v => setEstadoFiltro(v as any)} opciones={opciones}
        placeholder="Buscar por zona, texto, responsable o número de matriz"
        extra={
          <select value={formato} onChange={e => setFormato(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs outline-none"
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
            <option value="">Todos los formatos</option>
            {formatos.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        } />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Boton tono="indigo" onClick={() => accion('unir', [...seleccion])}
          disabled={seleccion.size < 2 || !todos('pendiente') || pasando}
          title="Une los marcados, que deben estar por revisar, en un solo hallazgo">
          <Link2 size={13} /> Unir ({seleccion.size})
        </Boton>
        <Boton onClick={() => accion('separar', elegidos.filter(p => p.grupo && p.estado === 'pendiente').map(p => p.id))}
          disabled={!elegidos.some(p => p.grupo && p.estado === 'pendiente') || pasando}>
          <Scissors size={13} /> Separar
        </Boton>
        <Boton tono="peligro" onClick={() => accion('descartar', [...seleccion])}
          disabled={!todos('pendiente') || pasando}>
          <Trash2 size={13} /> Descartar
        </Boton>
        <Boton tono="primario" onClick={abrirAprobacion}
          disabled={!todos('pendiente') || pasando}>
          <Send size={13} /> Pasar a la matriz ({seleccion.size})
        </Boton>
        <Boton onClick={() => accion('devolver', [...seleccion])}
          disabled={!todos('aprobado') || pasando}
          title="Borra el registro de la matriz y lo devuelve a por revisar">
          <Undo2 size={13} /> Devolver a revisión
        </Boton>
        <Boton onClick={() => accion('restaurar', [...seleccion])}
          disabled={!todos('descartado') || pasando}>
          <RotateCcw size={13} /> Restaurar
        </Boton>
        {pasando && <Loader2 size={14} className="animate-spin" style={{ color: '#0EA5E9' }} />}
      </div>

      {aprobando && (
        <div className="rounded-xl p-4 mb-3 space-y-3" style={{ background: 'var(--bg)', border: '1px solid rgba(14,165,233,0.3)' }}>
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
            <Boton onClick={() => setAprobando(false)} disabled={pasando}>Cancelar</Boton>
            <Boton tono="primario" onClick={aprobar} disabled={pasando || !texto.trim()}>
              <Send size={13} /> Pasar a la matriz
            </Boton>
          </div>
        </div>
      )}

      {cargando ? null : items.length === 0 ? (
        <p className="py-10 text-center text-xs" style={{ color: 'var(--text-faint)' }}>
          No hay hallazgos de inspecciones todavía.
        </p>
      ) : visibles.length === 0 ? (
        <p className="py-10 text-center text-xs" style={{ color: 'var(--text-faint)' }}>
          Nada coincide con el filtro.
        </p>
      ) : (
        <div className="space-y-3">
          {bloques.grupos.map(([id, filas]) => (
            <div key={id} className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(99,102,241,0.4)' }}>
              <div className="flex items-center justify-between px-4 py-2 text-xs font-bold"
                style={{ background: 'rgba(99,102,241,0.08)', color: '#6366F1' }}>
                <span>Unido: un solo hallazgo para {filas.length} elementos</span>
                {filas.some(f => f.estado === 'pendiente') && (
                  <button onClick={() => accion('separar', filas.filter(f => f.estado === 'pendiente').map(f => f.id))}
                    disabled={pasando} className="text-[11px] underline" style={{ color: 'var(--text-dim)' }}>
                    Separar
                  </button>
                )}
              </div>
              {filas.map(f => tarjeta(f, true))}
            </div>
          ))}
          {bloques.sueltos.length > 0 && (
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
              {bloques.sueltos.map(f => tarjeta(f, false))}
            </div>
          )}
        </div>
      )}
    </HallazgosShell>
  )
}
