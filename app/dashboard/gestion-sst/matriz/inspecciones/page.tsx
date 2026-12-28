'use client'

/**
 * Hallazgos de las inspecciones, antes de entrar a la Matriz de Mejoras.
 *
 * Aquí se revisa cada no conforme. Si ya hay un registro abierto en la matriz
 * que se parece, se puede sumar el hallazgo a ese registro, en vez de crear
 * otro y después combinarlos allá. Los que se parecen entre sí se unen en un
 * solo hallazgo. Lo que no aplica se descarta, y lo que sí se aprueba pasa a
 * la matriz.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link2, Scissors, Trash2, Send, Undo2, RotateCcw, Loader2, CornerDownRight, Layers } from 'lucide-react'
import {
  HallazgosShell, ResumenLinea, BarraFiltros, Boton, Tarjeta, Aviso, encontrarAbiertos, tituloRegistro,
} from '@/components/matriz/HallazgosComun'
import { parecido, pesosDe, type Registro } from '@/lib/matriz'

type Parecido = { numero: string; estado: string; zona: string | null; descripcion: string; etiqueta?: string | null; puntaje: number }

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
  parecidos?: Parecido[]
  legado?: boolean
}

const PRIORIDADES = ['INMEDIATA', 'ALTA', 'MEDIA', 'BAJA'] as const
const unicos = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])]

/** Desde qué parecido dos hallazgos pendientes se consideran lo mismo. */
const UMBRAL_REPETIDO = 0.6
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Los pendientes que dicen lo mismo, aunque vengan de inspecciones distintas
 * (un error interno las repitió semana a semana). Se agrupan por texto igual o
 * muy parecido. Solo se devuelven grupos de dos o más.
 */
function repetidosEntre(pendientes: Hallazgo[]): Hallazgo[][] {
  const n = pendientes.length
  const padre = pendientes.map((_, i) => i)
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])))
  const comoRegistro = (h: Hallazgo) => ({ descripcion: h.descripcion, tarea: h.tarea, zona: h.zona }) as unknown as Registro
  const pesos = pesosDe(pendientes.map(comoRegistro))
  const textos = pendientes.map(h => sinAcentos(h.descripcion))
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const igual = textos[i] === textos[j]
      const cerca = !igual && parecido(comoRegistro(pendientes[i]), comoRegistro(pendientes[j]), pesos) >= UMBRAL_REPETIDO
      if (igual || cerca) padre[raiz(i)] = raiz(j)
    }
  }
  const grupos = new Map<number, Hallazgo[]>()
  pendientes.forEach((h, i) => grupos.set(raiz(i), [...(grupos.get(raiz(i)) ?? []), h]))
  return [...grupos.values()].filter(g => g.length > 1).sort((a, b) => b.length - a.length)
}

/**
 * El texto que se propone: si todos dicen lo mismo, se dice una vez y se
 * listan los elementos; si no, cada uno con su lugar.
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
  /** Si se va a sumar a un registro abierto, su número. Si no, se crea uno nuevo. */
  const [sumarA, setSumarA] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [responsable, setResponsable] = useState('')
  const [prioridad, setPrioridad] = useState<string>('MEDIA')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  /** Todos los registros abiertos de la matriz, para buscar uno que no salió sugerido. */
  const [abiertosMatriz, setAbiertosMatriz] = useState<{ id: string; numero: string; estado: string; zona: string | null; tarea: string | null; origen: string | null; descripcion: string; etiqueta?: string | null }[]>([])
  const [buscando, setBuscando] = useState<string | null>(null)
  const [busq, setBusq] = useState('')
  /** Búsqueda de un registro abierto dentro del panel de aprobación. */
  const [busqPanel, setBusqPanel] = useState('')
  /** Grupos de repetidos encontrados; null mientras el diálogo está cerrado. */
  const [repetidos, setRepetidos] = useState<Hallazgo[][] | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudieron leer los hallazgos')
      setItems(d.hallazgos ?? [])
      setAbiertosMatriz(d.abiertos ?? [])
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

  // Los registros abiertos que se parecen a alguno de los elegidos.
  const parecidosDeElegidos = useMemo(() => {
    const mapa = new Map<string, Parecido>()
    for (const e of elegidos) for (const p of e.parecidos ?? []) {
      const previo = mapa.get(p.numero)
      if (!previo || p.puntaje > previo.puntaje) mapa.set(p.numero, p)
    }
    return [...mapa.values()].sort((a, b) => b.puntaje - a.puntaje)
  }, [elegidos])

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

  /** Abre la aprobación. Con `sumarAlNumero` se suma a ese registro abierto. */
  /** Con `solo`, la aprobación toma exactamente los ids dados, sin sumar lo que estaba marcado. */
  function abrirAprobacion(sumarAlNumero: string | null = null, extra: string[] = [], solo = false) {
    setError(null); setAviso(null)
    const ids = new Set(solo ? extra : [...seleccion, ...extra])
    if (solo || extra.length) setSeleccion(ids)
    setBusqPanel('')
    const lista = items.filter(i => ids.has(i.id))
    setTexto(textoPropuesto(lista))
    setResponsable(unicos(lista.map(p => p.responsable))[0] ?? '')
    setPrioridad('MEDIA')
    setSumarA(sumarAlNumero)
    setAprobando(true)
  }

  async function aprobar() {
    setPasando(true); setError(null)
    try {
      const r = await fetch('/api/inspecciones/hallazgos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: elegidos.map(p => p.id), descripcion: texto, responsable, prioridad,
          sumar_a: sumarA ?? undefined,
        }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo pasar a la matriz')
      setAprobando(false)
      setSumarA(null)
      setSeleccion(new Set())
      setAviso(d.sumado ? `Sumado al registro ${d.numero}` : `Pasado a la matriz como ${d.numero}`)
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(false)
  }

  function cancelarAprobacion() {
    setAprobando(false)
    setSumarA(null)
  }

  function tarjeta(p: Hallazgo, enGrupo: boolean) {
    const legado = !!p.legado
    const est = ESTADO[p.estado]
    const parecidos = p.estado === 'pendiente' ? (p.parecidos ?? []) : []
    return (
      <Tarjeta key={p.id} enGrupo={enGrupo}
        marcado={seleccion.has(p.id)} onMarcar={() => alternar(p.id)}
        pill={legado ? { texto: 'En la matriz (antes de la revisión)', tono: 'verde' } : { texto: est.texto, tono: est.tono }}
        encabezado={`${p.formato_codigo ?? 'Inspección'} ${p.consecutivo ?? ''}`.trim()}
        texto={p.descripcion}
        detalle={
          <>
            <p>{[
              p.zona,
              p.fecha,
              p.tarea,
              p.responsable ? `responsable: ${p.responsable}` : null,
              p.matriz_numero ? `matriz: ${p.matriz_numero}` : null,
            ].filter(Boolean).join(' · ')}</p>
            {parecidos.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {parecidos.map(q => (
                  <div key={q.numero} className="rounded-lg p-2" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.25)' }}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CornerDownRight size={12} style={{ color: '#6366F1' }} />
                      <span className="font-bold" style={{ color: '#6366F1' }}>Ya abierto en la matriz: {q.numero}</span>
                      {q.etiqueta && <span className="font-bold" style={{ color: 'var(--primary)' }}>{q.etiqueta.toUpperCase()}</span>}
                      <span style={{ color: 'var(--text-dim)' }}>{q.estado.toLowerCase()} · {q.puntaje}%</span>
                      {q.zona && <span style={{ color: 'var(--text-faint)' }}>· {q.zona}</span>}
                      <button onClick={() => abrirAprobacion(q.numero, [p.id])} disabled={pasando}
                        className="px-2 py-0.5 rounded-md font-bold"
                        style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'var(--bg-card)' }}>
                        Sumar a {q.numero}
                      </button>
                    </div>
                    <p className="mt-1 break-words" style={{ color: 'var(--text)' }}>{q.etiqueta ? q.descripcion : tituloRegistro(q).titulo}</p>
                  </div>
                ))}
              </div>
            )}
            {p.estado === 'pendiente' && (
              <div className="mt-2">
                {buscando !== p.id ? (
                  <button onClick={() => { setBuscando(p.id); setBusq('') }} className="text-[11px] underline" style={{ color: 'var(--text-dim)' }}>
                    Buscar otro registro abierto…
                  </button>
                ) : (
                  <div className="rounded-lg p-2 space-y-2" style={{ border: '1px solid var(--border)' }}>
                    <input autoFocus value={busq} onChange={e => setBusq(e.target.value)}
                      placeholder="Número del registro (R-179), o una palabra de la condición o la zona"
                      className="w-full px-3 py-1.5 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                    {encontrarAbiertos(busq, abiertosMatriz).map(m => (
                      <div key={m.id} className="rounded-lg p-2" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold" style={{ color: 'var(--text)' }}>{m.numero}</span>
                          <span style={{ color: 'var(--text-dim)' }}>{m.estado.toLowerCase()}</span>
                          {m.zona && <span style={{ color: 'var(--text-faint)' }}>· {m.zona}</span>}
                          <button onClick={() => { setBuscando(null); abrirAprobacion(m.numero, [p.id]) }} disabled={pasando}
                            className="px-2 py-0.5 rounded-md font-bold"
                            style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'var(--bg-card)' }}>
                            Sumar a {m.numero}
                          </button>
                        </div>
                        <p className="mt-1 break-words font-bold" style={{ color: m.etiqueta ? 'var(--primary)' : 'var(--text)' }}>{tituloRegistro(m).titulo}</p>
                        {tituloRegistro(m).detalle && <p className="mt-0.5 break-words text-[11px]" style={{ color: 'var(--text-dim)' }}>{tituloRegistro(m).detalle}</p>}
                      </div>
                    ))}
                    <button onClick={() => setBuscando(null)} className="text-[11px] underline" style={{ color: 'var(--text-dim)' }}>Cerrar búsqueda</button>
                  </div>
                )}
              </div>
            )}
          </>
        }
      />
    )
  }

  const opciones = [
    { valor: 'pendiente', texto: `Por revisar (${cuentas.pendiente})` },
    { valor: 'aprobado', texto: `En la matriz (${cuentas.aprobado})` },
    { valor: 'descartado', texto: `Descartados (${cuentas.descartado})` },
    { valor: 'todos', texto: 'Todos' },
  ]

  const destinoSumar = sumarA ? parecidosDeElegidos.find(p => p.numero === sumarA) : null

  return (
    <HallazgosShell activa="inspecciones"
      titulo="Hallazgos de inspecciones"
      descripcion="Lo que las inspecciones dejaron mal. Revise aquí antes de que entre a la Matriz de Mejoras: si ya hay un registro abierto que se parece, súmelo; una los que se parecen entre sí; descarte lo que no aplica y pase a la matriz lo que sí.">

      <ResumenLinea cargando={cargando} onActualizar={cargar}
        texto={`${cuentas.pendiente} por revisar · ${cuentas.aprobado} en la matriz · ${cuentas.descartado} descartados`} />

      <div className="flex items-center gap-2 mb-3 -mt-1">
        <Boton onClick={() => setRepetidos(repetidosEntre(items.filter(i => i.estado === 'pendiente' && !i.grupo && !i.legado)))}
          disabled={cargando || cuentas.pendiente < 2}
          title="Encuentra los pendientes que dicen lo mismo, aunque vengan de inspecciones distintas">
          <Layers size={13} /> Buscar repetidos
        </Boton>
      </div>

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
        <Boton tono="primario" onClick={() => abrirAprobacion(null)}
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
          {sumarA ? (
            <>
              <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                Sumar {elegidos.length === 1 ? 'este hallazgo' : `estos ${elegidos.length} hallazgos`} a {sumarA}
              </p>
              {destinoSumar && (
                <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  Hoy {sumarA} dice: <span style={{ color: 'var(--text-dim)' }}>{destinoSumar.descripcion}</span>
                </p>
              )}
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                Lo que escriba abajo se agrega al final de {sumarA} como nuevo hallazgo de inspección. No se crea otro registro.
              </p>
            </>
          ) : (
            <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
              Así quedará en la matriz ({elegidos.length} {elegidos.length === 1 ? 'elemento' : 'elementos'})
            </p>
          )}
          <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4}
            className="w-full px-3 py-2 rounded-lg text-xs outline-none"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
          {!sumarA && parecidosDeElegidos.length > 0 && (
            <div className="rounded-lg p-3 space-y-1.5" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.3)' }}>
              <p className="text-[11px] font-bold" style={{ color: '#6366F1' }}>
                Ya hay registros abiertos que se parecen. Si es lo mismo, súmelo a uno de ellos.
              </p>
              {parecidosDeElegidos.map(q => (
                <div key={q.numero} className="rounded-lg p-2 text-[11px]" style={{ background: 'var(--bg-card)', border: '1px solid rgba(99,102,241,0.25)' }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span style={{ color: 'var(--text)' }}><strong>{q.numero}</strong> · {q.estado.toLowerCase()} · {q.puntaje}%</span>
                    {q.etiqueta && <span className="font-bold" style={{ color: 'var(--primary)' }}>{q.etiqueta.toUpperCase()}</span>}
                    {q.zona && <span style={{ color: 'var(--text-faint)' }}>· {q.zona}</span>}
                    <button onClick={() => setSumarA(q.numero)} disabled={pasando}
                      className="px-2 py-0.5 rounded-md font-bold"
                      style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'var(--bg)' }}>
                      Sumar a {q.numero}
                    </button>
                  </div>
                  <p className="mt-1 break-words" style={{ color: 'var(--text)' }}>{q.etiqueta ? q.descripcion : tituloRegistro(q).titulo}</p>
                </div>
              ))}
            </div>
          )}
          {!sumarA && (
            <div className="rounded-lg p-3 space-y-2" style={{ border: '1px solid var(--border)' }}>
              <p className="text-[11px] font-bold" style={{ color: 'var(--text)' }}>O busque un registro abierto por número o palabra</p>
              <input value={busqPanel} onChange={e => setBusqPanel(e.target.value)}
                placeholder="Número (R-179) o una palabra de la condición o la zona"
                className="w-full px-3 py-1.5 rounded-lg text-xs outline-none"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              {encontrarAbiertos(busqPanel, abiertosMatriz).map(m => (
                <div key={m.id} className="rounded-lg p-2 text-[11px]" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold" style={{ color: 'var(--text)' }}>{m.numero}</span>
                    <span style={{ color: 'var(--text-dim)' }}>{m.estado.toLowerCase()}</span>
                    {m.zona && <span style={{ color: 'var(--text-faint)' }}>· {m.zona}</span>}
                    <button onClick={() => setSumarA(m.numero)} disabled={pasando}
                      className="px-2 py-0.5 rounded-md font-bold"
                      style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'var(--bg)' }}>
                      Sumar a {m.numero}
                    </button>
                  </div>
                  <p className="mt-1 break-words font-bold" style={{ color: m.etiqueta ? 'var(--primary)' : 'var(--text)' }}>{tituloRegistro(m).titulo}</p>
                  {tituloRegistro(m).detalle && <p className="mt-0.5 break-words text-[11px]" style={{ color: 'var(--text-dim)' }}>{tituloRegistro(m).detalle}</p>}
                </div>
              ))}
            </div>
          )}
          {!sumarA && (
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
          )}
          <div className="flex justify-end gap-2">
            <Boton onClick={cancelarAprobacion} disabled={pasando}>Cancelar</Boton>
            <Boton tono="primario" onClick={aprobar} disabled={pasando || !texto.trim()}>
              <Send size={13} /> {sumarA ? `Sumar a ${sumarA}` : 'Pasar a la matriz'}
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
      {repetidos !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-xl p-5 space-y-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>Hallazgos repetidos</p>
                <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  Pendientes que dicen lo mismo, aunque vengan de inspecciones distintas. Escoja qué hacer con cada grupo.
                </p>
              </div>
              <button onClick={() => setRepetidos(null)} className="text-xs font-bold underline flex-shrink-0" style={{ color: 'var(--text-dim)' }}>Cerrar</button>
            </div>
            {repetidos.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No encontré hallazgos repetidos entre los pendientes.</p>
            ) : repetidos.map((g, gi) => (
              <div key={gi} className="rounded-lg p-3 space-y-2" style={{ border: '1px solid rgba(99,102,241,0.35)' }}>
                <p className="text-xs font-bold" style={{ color: '#6366F1' }}>Grupo {gi + 1} · {g.length} hallazgos</p>
                {g.map(p => (
                  <p key={p.id} className="text-[11px]" style={{ color: 'var(--text)' }}>
                    <span style={{ color: 'var(--text-faint)' }}>{[p.formato_codigo, p.consecutivo, p.zona, p.fecha].filter(Boolean).join(' · ')} — </span>
                    {p.descripcion}
                  </p>
                ))}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Boton tono="indigo" disabled={pasando} onClick={async () => { setRepetidos(null); await accion('unir', g.map(p => p.id)) }}>
                    <Link2 size={13} /> Unir en un solo hallazgo
                  </Boton>
                  <Boton tono="primario" disabled={pasando} onClick={() => { setRepetidos(null); abrirAprobacion(null, g.map(p => p.id), true) }}>
                    <Send size={13} /> Pasar a la matriz como un registro
                  </Boton>
                  <Boton disabled={pasando} onClick={() => { setRepetidos(null); abrirAprobacion(null, g.map(p => p.id), true) }}>
                    Sumar a un registro abierto
                  </Boton>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </HallazgosShell>
  )
}
