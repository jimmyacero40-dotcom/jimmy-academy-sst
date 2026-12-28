'use client'

import { tienePermiso } from '@/lib/permisos'
import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import { Check, X, Trash2 } from 'lucide-react'
import { HallazgosShell, ResumenLinea, BarraFiltros, Boton, Tarjeta, Aviso, Pill, encontrarAbiertos, tituloRegistro } from '@/components/matriz/HallazgosComun'

type Hallazgo = {
  id: string; external_id: string; empresa: string; company_id?: string | null; contratista_nit: string | null
  inspeccion_id: string | null; inspeccion_fecha: string | null; zona: string | null
  descripcion: string | null; propuesta: string | null; inspector: string | null
  /** El requisito de la lista de chequeo, tal como está escrito. */
  criterio?: string | null
  /** Lo que el inspector vio: el dato de lo que no cumplió. */
  observacion?: string | null
  respuesta?: string | null
  item?: string | null
  estado: string; matriz_numero: string | null; motivo_rechazo: string | null; created_at: string
  /** Registros abiertos de la matriz, de contratistas, que se parecen a este. */
  parecidos?: { id: string; numero: string; estado: string; zona: string | null; descripcion: string; etiqueta?: string | null; puntaje: number }[]
}

const ESTADO_LABEL: Record<string, { texto: string; tono: 'ambar' | 'verde' | 'rojo' }> = {
  pendiente_revision: { texto: 'Pendiente de revisión', tono: 'ambar' },
  aceptado: { texto: 'Aceptado', tono: 'verde' },
  rechazado: { texto: 'Rechazado', tono: 'rojo' },
}

export default function HallazgosContratistasPage() {
  const [items, setItems] = useState<Hallazgo[]>([])
  const [cargando, setCargando] = useState(true)
  const [procesando, setProcesando] = useState<string | null>(null)
  /** Registros abiertos de contratistas, por empresa, para buscar uno que no salió sugerido. */
  const [abiertosPorEmpresa, setAbiertosPorEmpresa] = useState<Record<string, { id: string; numero: string; estado: string; zona: string | null; tarea?: string | null; origen?: string | null; descripcion: string; etiqueta?: string | null }[]>>({})
  const [buscando, setBuscando] = useState<string | null>(null)
  const [busq, setBusq] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aceptando, setAceptando] = useState<Hallazgo | null>(null)
  const [busca, setBusca] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('pendiente_revision')
  const { data: session } = useSession()
  const esSuperadmin = tienePermiso((session?.user as any)?.role ?? '', (session?.user as any)?.permissions ?? null, 'contratistas.eliminar')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/integracion/bandeja', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setItems(d.hallazgos ?? [])
      setAbiertosPorEmpresa(d.abiertosPorEmpresa ?? {})
    } finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  /*
   * Aceptar abre el formulario de la matriz.
   *
   * La inspección trae la condición y la propuesta, pero no la zona, el
   * responsable ni la fecha de compromiso, que es lo que vuelve gestionable
   * un hallazgo. Aceptarlo sin eso dejaba registros sin responsable y sin
   * fecha, de los que después no se puede hacer seguimiento.
   */
  async function decidir(h: Hallazgo, accion: 'aceptar' | 'rechazar', extra: any = {}) {
    let motivo = ''
    if (accion === 'rechazar') {
      motivo = window.prompt('Motivo del rechazo:') || ''
      if (!motivo.trim()) return
    }
    setProcesando(h.id); setError(null)
    try {
      const r = await fetch(`/api/integracion/bandeja/${h.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion, motivo, ...extra }),
      })
      const d = await r.json()

      /*
       * La misma condición ya está abierta en la matriz. No se decide aquí:
       * se le pregunta a SST si esto es la continuación de lo que ya está
       * abierto (se le suma) o un hallazgo distinto que merece su consecutivo.
       */
      if (!r.ok && d?.ya_existe) {
        const y = d.ya_existe
        const sumar = window.confirm(
          `Esa misma condición ya está ABIERTA en la matriz:\n\n`
          + `${y.numero} · ${y.zona ?? 'sin zona'} · ${y.estado}\n`
          + `Abierta el ${String(y.fecha ?? '').slice(0, 10)}`
          + `${y.fecha_compromiso ? ` · compromiso ${String(y.fecha_compromiso).slice(0, 10)}` : ''}\n\n`
          + `Aceptar: sumar esta inspección a ${y.numero} (no se crea otro registro).\n`
          + `Cancelar: crear un registro nuevo aparte.`)
        return await decidir(h, 'aceptar', sumar ? { ...extra, sumar_a: y.id } : { ...extra, duplicar: true })
      }

      if (!r.ok) { setError(d?.error || 'No se pudo procesar'); return }
      setAceptando(null)
      if (d?.sumado) setError(null)
      await cargar()
    } finally { setProcesando(null) }
  }

  /*
   * Borrar un hallazgo de la bandeja. Solo el superadministrador.
   *
   * Si ya pasó a la matriz, se avisa qué registro se llevaría por delante
   * antes de borrarlo: ese registro ya es parte de la Matriz de Mejoras.
   */
  /** Suma este hallazgo a un registro abierto: no se crea otro. */
  async function sumarA(h: Hallazgo, p: { id: string; numero: string }) {
    if (!window.confirm(`¿Sumar este hallazgo a ${p.numero}?\n\nSe agrega como nota en las observaciones de ${p.numero}. No se crea otro registro.`)) return
    await decidir(h, 'aceptar', { sumar_a: p.id })
  }

  async function borrar(h: Hallazgo) {
    if (!window.confirm(`¿Borrar este hallazgo de la bandeja?\n\n${h.descripcion ?? ''}`)) return
    setProcesando(h.id); setError(null)
    try {
      let r = await fetch(`/api/integracion/bandeja/${h.id}`, { method: 'DELETE' })
      let d = await r.json()
      if (!r.ok && d?.necesita_confirmacion) {
        const sigue = window.confirm(
          `Ese hallazgo ya está en la Matriz de Mejoras como ${d.matriz_numero}.\n\n`
          + `¿Borrar también el registro ${d.matriz_numero} de la matriz?`)
        if (!sigue) return
        r = await fetch(`/api/integracion/bandeja/${h.id}?con_registro=1`, { method: 'DELETE' })
        d = await r.json()
      }
      if (!r.ok) { setError(d?.error || 'No se pudo borrar'); return }
      await cargar()
    } finally { setProcesando(null) }
  }

  const pendientes = items.filter(i => i.estado === 'pendiente_revision')
  const aceptados = items.filter(i => i.estado === 'aceptado').length
  const rechazados = items.filter(i => i.estado === 'rechazado').length

  const visibles = items.filter(i => {
    if (estadoFiltro !== 'todos' && i.estado !== estadoFiltro) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return `${i.empresa} ${i.contratista_nit ?? ''} ${i.zona ?? ''} ${i.descripcion ?? ''} ${i.propuesta ?? ''} ${i.inspector ?? ''} ${i.matriz_numero ?? ''}`
      .toLowerCase().includes(q)
  })

  return (
    <HallazgosShell activa="contratistas"
      titulo="Hallazgos de contratistas"
      descripcion="Hallazgos NO CUMPLE que llegan de las inspecciones de Gestión de Contratistas. Al aceptar, se crean en la Matriz de Mejoras con su consecutivo; al rechazar, se devuelve el motivo.">

      <ResumenLinea cargando={cargando} onActualizar={cargar}
        texto={`${pendientes.length} pendiente(s) · ${aceptados} aceptados · ${rechazados} rechazados`} />

      {error && <Aviso tipo="error" texto={error} />}

      <BarraFiltros busca={busca} onBusca={setBusca}
        estado={estadoFiltro} onEstado={setEstadoFiltro}
        placeholder="Buscar por empresa, NIT, zona, texto o responsable"
        opciones={[
          { valor: 'pendiente_revision', texto: `Pendientes de revisión (${pendientes.length})` },
          { valor: 'aceptado', texto: `Aceptados (${aceptados})` },
          { valor: 'rechazado', texto: `Rechazados (${rechazados})` },
          { valor: 'todos', texto: 'Todos' },
        ]} />

      {cargando ? null : items.length === 0 ? (
        <p className="py-10 text-center text-xs" style={{ color: 'var(--text-faint)' }}>No hay hallazgos de contratistas todavía.</p>
      ) : visibles.length === 0 ? (
        <p className="py-10 text-center text-xs" style={{ color: 'var(--text-faint)' }}>Nada coincide con el filtro.</p>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
          {visibles.map(h => {
            const est = ESTADO_LABEL[h.estado] ?? { texto: h.estado, tono: 'ambar' as const }
            return (
              <Tarjeta key={h.id}
                pill={{ texto: est.texto, tono: est.tono }}
                encabezado={`${h.empresa}${h.contratista_nit ? ' · NIT ' + h.contratista_nit : ''}`}
                texto={h.descripcion ?? ''}
                detalle={
                  <>
                    {h.propuesta && <p><strong>Propuesta:</strong> {h.propuesta}</p>}
                    <p>
                      {[h.zona, h.inspeccion_fecha ? `Inspección ${String(h.inspeccion_fecha).slice(0, 10)}` : null, h.inspector ? `Inspector: ${h.inspector}` : null]
                        .filter(Boolean).join(' · ')}
                    </p>
                    {h.matriz_numero && <p className="font-mono font-bold" style={{ color: '#10B981' }}>Matriz: {h.matriz_numero}</p>}
                    {h.motivo_rechazo && <p style={{ color: '#EF4444' }}>Rechazado: {h.motivo_rechazo}</p>}
                    {h.estado === 'pendiente_revision' && (h.parecidos ?? []).length > 0 && (
                      <div className="mt-2 space-y-2">
                        {(h.parecidos ?? []).map(p => (
                          <div key={p.id} className="rounded-lg p-2" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.25)' }}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold" style={{ color: '#6366F1' }}>Ya abierto en la matriz: {p.numero}</span>
                              {p.etiqueta && <span className="font-bold" style={{ color: 'var(--primary)' }}>{p.etiqueta.toUpperCase()}</span>}
                              <span style={{ color: 'var(--text-dim)' }}>{p.estado.toLowerCase()} · {p.puntaje}%</span>
                              {p.zona && <span style={{ color: 'var(--text-faint)' }}>· {p.zona}</span>}
                              <Boton tono="indigo" disabled={procesando === h.id} onClick={() => sumarA(h, p)}>
                                Sumar a {p.numero}
                              </Boton>
                            </div>
                            <p className="mt-1 break-words" style={{ color: 'var(--text)' }}>{p.etiqueta ? p.descripcion : tituloRegistro(p).titulo}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {h.estado === 'pendiente_revision' && (
                      <div className="mt-2">
                        {buscando !== h.id ? (
                          <button onClick={() => { setBuscando(h.id); setBusq('') }} className="text-[11px] underline" style={{ color: 'var(--text-dim)' }}>
                            Buscar otro registro abierto…
                          </button>
                        ) : (
                          <div className="rounded-lg p-2 space-y-2" style={{ border: '1px solid var(--border)' }}>
                            <input autoFocus value={busq} onChange={e => setBusq(e.target.value)}
                              placeholder="Número del registro (R-179), o una palabra de la condición o la zona"
                              className="w-full px-3 py-1.5 rounded-lg text-xs outline-none"
                              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                            {encontrarAbiertos(busq, abiertosPorEmpresa[h.company_id ?? ''] ?? []).map(m => (
                              <div key={m.id} className="rounded-lg p-2" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold" style={{ color: 'var(--text)' }}>{m.numero}</span>
                                  <span style={{ color: 'var(--text-dim)' }}>{m.estado.toLowerCase()}</span>
                                  {m.zona && <span style={{ color: 'var(--text-faint)' }}>· {m.zona}</span>}
                                  <Boton tono="indigo" disabled={procesando === h.id} onClick={() => { setBuscando(null); sumarA(h, m) }}>
                                    Sumar a {m.numero}
                                  </Boton>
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
                acciones={
                  <>
                    {h.estado === 'pendiente_revision' && (
                      <div className="flex gap-2">
                        <Boton tono="exito" disabled={procesando === h.id} onClick={() => setAceptando(h)}>
                          <Check size={13} /> Aceptar
                        </Boton>
                        <Boton tono="peligro" disabled={procesando === h.id} onClick={() => decidir(h, 'rechazar')}>
                          <X size={13} /> Rechazar
                        </Boton>
                      </div>
                    )}
                    {/* Para limpiar pruebas. El servidor solo se lo permite al
                        superadministrador, decida lo que decida esta pantalla. */}
                    {esSuperadmin && (
                      <button disabled={procesando === h.id} onClick={() => borrar(h)}
                        className="text-[11px] flex items-center gap-1 disabled:opacity-50" style={{ color: 'var(--text-faint)' }}>
                        <Trash2 size={11} /> Borrar
                      </button>
                    )}
                  </>
                } />
            )
          })}
        </div>
      )}

      {aceptando && (
        <FormularioMatriz hallazgo={aceptando} procesando={procesando === aceptando.id}
          onCancelar={() => setAceptando(null)}
          onAceptar={datos => decidir(aceptando, 'aceptar', datos)} />
      )}
    </HallazgosShell>
  )
}

/** Los campos que la Matriz de Mejoras necesita y la inspección no trae. */
function FormularioMatriz({ hallazgo, procesando, onCancelar, onAceptar }: {
  hallazgo: Hallazgo
  procesando: boolean
  onCancelar: () => void
  onAceptar: (datos: any) => void
}) {
  const contratista = hallazgo.empresa && hallazgo.empresa !== '—' ? hallazgo.empresa : ''

  // La zona se guarda como «FINCA - LUGAR». Si la inspección mandó algo, se
  // parte en sus dos pedazos; si no mandó nada, la finca se escoge aquí.
  const zonaCruda = (hallazgo.zona ?? '').trim().toUpperCase()
  const corte = zonaCruda.indexOf(' - ')
  const [finca, setFinca] = useState(corte > 0 ? zonaCruda.slice(0, corte).trim() : '')
  const [fincas, setFincas] = useState<{ nombre: string; activa: boolean; lugares: string[] }[]>([])
  const [f, setF] = useState({
    descripcion: hallazgo.descripcion ?? '',
    propuesta: hallazgo.propuesta ?? '',
    zona: corte > 0 ? zonaCruda.slice(corte + 3).trim() : zonaCruda, // aquí solo el lugar
    tarea: '',
    origen: 'INSPECCIÓN A CONTRATISTAS',
    tipo_accion: 'CORRECTIVA',
    prioridad: 'MEDIA',
    // El contratista responde por lo suyo, salvo que SST decida otra cosa.
    responsable: contratista.toUpperCase(),
    fecha_compromiso: '',
    observaciones: '',
  })
  const campo = 'w-full px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none focus:border-emerald-500'
  const set = (k: string, v: string) => setF(x => ({ ...x, [k]: v }))

  useEffect(() => {
    // Sin finca por defecto: proponer una hacía que todo cayera en la misma
    // finca sin que nadie lo hubiera decidido. Hay que escogerla.
    fetch('/api/matriz/fincas').then(r => r.json())
      .then(d => setFincas(d?.fincas ?? [])).catch(() => {})
  }, [])

  const lugaresDeLaFinca = fincas.find(x => x.nombre === finca)?.lugares ?? []

  // Lo que se guarda en la matriz: «FINCA - LUGAR», o solo uno si falta el otro.
  const zonaFinal = [finca.trim(), f.zona.trim()].filter(Boolean).join(' - ')

  return (
    // El fondo NO cierra el formulario: un clic por fuera borraba todo lo escrito.
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-3 shadow-2xl">
        <div>
          <h3 className="text-lg font-bold text-gray-800">Pasar el hallazgo a la Matriz de Mejoras</h3>
          <p className="text-xs text-gray-500">
            Entra a la matriz con el consecutivo que sigue. Complete lo que la inspección no trae:
            sin responsable y sin fecha de compromiso el hallazgo no se puede hacer seguir.
          </p>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-gray-600">Descripción de la condición</span>
          <span className="block text-[11px] text-gray-400">Qué fue lo que no cumplió</span>
          <textarea rows={3} value={f.descripcion} onChange={e => set('descripcion', e.target.value)} className={campo} />
        </label>

        {/* De dónde salió. El requisito dice contra qué se midió y la
            observación dice qué vio el inspector: tenerlos a la vista evita
            que la descripción termine repitiendo el requisito en positivo,
            que es lo que pasaba. */}
        {(hallazgo.criterio || hallazgo.observacion) && (
          <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 space-y-1">
            {hallazgo.criterio && (
              <p className="text-[11px] text-gray-600">
                <strong>Requisito evaluado:</strong> {hallazgo.criterio}
                {hallazgo.item ? ' (ítem ' + hallazgo.item + ')' : ''}
                {hallazgo.respuesta ? ' · ' + hallazgo.respuesta : ''}
              </p>
            )}
            {hallazgo.observacion && (
              <p className="text-[11px] text-gray-600">
                <strong>Lo que vio el inspector:</strong> {hallazgo.observacion}
              </p>
            )}
          </div>
        )}

        <label className="block">
          <span className="text-xs font-semibold text-gray-600">Acción propuesta</span>
          <span className="block text-[11px] text-gray-400">Qué se propone para mejorar</span>
          <textarea rows={2} value={f.propuesta} onChange={e => set('propuesta', e.target.value)} className={campo} />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Finca</span>
            <select value={finca} onChange={e => setFinca(e.target.value)}
              className={`${campo} ${finca ? '' : 'text-gray-400'}`}>
              <option value="">— Escoja la finca —</option>
              {fincas.filter(x => x.activa || x.nombre === finca)
                .map(x => <option key={x.nombre} value={x.nombre}>{x.nombre}</option>)}
              {finca && !fincas.some(x => x.nombre === finca) && <option value={finca}>{finca}</option>}
            </select>
            <span className="text-[11px] text-gray-400">
              {corte > 0 ? 'Vino de la inspección; se puede corregir. ' : ''}
              <a href="/dashboard/gestion-sst/matriz/fincas" target="_blank"
                className="text-emerald-700 hover:underline">Administrar fincas</a>
            </span>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Lugar dentro de la finca</span>
            <input value={f.zona} onChange={e => set('zona', e.target.value)}
              onBlur={e => set('zona', e.target.value.toUpperCase())}
              list="lugares-finca" placeholder="BLOQUE 8, CARTELERAS, TALLER…" className={campo} />
            <datalist id="lugares-finca">
              {lugaresDeLaFinca.map(l => <option key={l} value={l} />)}
            </datalist>
            <span className="text-[11px] text-gray-400">Queda como «{zonaFinal || '—'}»</span>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Tarea o labor</span>
            <input value={f.tarea} onChange={e => set('tarea', e.target.value)}
              onBlur={e => set('tarea', e.target.value.toUpperCase())} className={campo} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Responsable</span>
            <input value={f.responsable} onChange={e => set('responsable', e.target.value)}
              onBlur={e => set('responsable', e.target.value.toUpperCase())} className={campo} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Fecha de compromiso</span>
            <input type="date" value={f.fecha_compromiso}
              onChange={e => set('fecha_compromiso', e.target.value)} className={campo} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Prioridad</span>
            <select value={f.prioridad} onChange={e => set('prioridad', e.target.value)} className={campo}>
              {['ALTA', 'MEDIA', 'BAJA'].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Tipo de acción</span>
            <select value={f.tipo_accion} onChange={e => set('tipo_accion', e.target.value)} className={campo}>
              {['CORRECTIVA', 'PREVENTIVA', 'MEJORA'].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-gray-600">Observaciones</span>
          <textarea rows={2} value={f.observaciones} onChange={e => set('observaciones', e.target.value)}
            placeholder="Se suman a la nota de la inspección." className={campo} />
        </label>

        {!f.responsable.trim() || !f.fecha_compromiso ? (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Sin responsable o sin fecha de compromiso el hallazgo entra, pero queda marcado como
            atrasado en el tablero hasta que se le asigne.
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onCancelar} className="px-3 py-2 text-sm font-semibold text-gray-500">Cancelar</button>
          <button disabled={procesando || !f.descripcion.trim() || !finca}
            onClick={() => onAceptar({ ...f, zona: zonaFinal })}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
            {procesando ? 'Creando…' : 'Aceptar y crear en la matriz'}
          </button>
        </div>
      </div>
    </div>
  )
}
