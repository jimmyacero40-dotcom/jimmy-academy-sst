'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Eye, FileText, Loader2, Plus, Check, AlertCircle, ArrowLeft, Trash2 } from 'lucide-react'
import SignaturePad from '@/components/SignaturePad'
import {
  CATEGORIAS, TIPOS_ACTIVIDAD, INTERVENCIONES, PUNTAJE_MAXIMO, nivelDe, totalDe,
  type ObservacionOBC,
} from '@/lib/obc'
import { exportarOBCPDF } from '@/lib/obc-pdf'

/**
 * Observación basada en el comportamiento (AVC-FR32).
 *
 * Es el requisito 4.2.2 de los estándares mínimos: verificar que los trabajadores
 * apliquen las medidas de prevención y control. La hoja se llena en campo, con la
 * persona delante: se califica cada categoría con 0, 1 o 2, se anota lo visto y
 * se firma como observador. El trabajador firma después desde su Enfoque seguro.
 * El consecutivo lo pone la plataforma y la hoja se baja en PDF.
 */

type Trabajador = { id: string; nombre: string; cargo: string; area: string; tiene_firma: boolean }
type Fila = {
  id: string; consecutivo: string; fecha: string; hora: string | null
  observado_nombre: string; observado_cargo: string | null; observador_nombre: string
  total: number; nivel: string; firma_observador: boolean; firma_observado: boolean
}
type Modo = 'registrada' | 'dibujada' | 'ninguna'

const hoyLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const COLOR_PUNTAJE = ['#EF4444', '#F59E0B', '#10B981']
const COLOR_NIVEL: Record<string, string> = { adecuado: '#10B981', oportunidad: '#F59E0B', intervencion: '#EF4444' }

export default function ObservacionComportamientoPage() {
  const { data: session } = useSession()
  const [vista, setVista] = useState<'lista' | 'nueva'>('lista')
  const [filas, setFilas] = useState<Fila[]>([])
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState<string | null>(null)
  const [puedeBorrar, setPuedeBorrar] = useState(false)
  const [descargando, setDescargando] = useState<string | null>(null)
  const [guardado, setGuardado] = useState<{ id: string; consecutivo: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [firmaObservadorDisponible, setFirmaObservadorDisponible] = useState(false)

  // Formulario: los mismos campos que la hoja, en el mismo orden.
  const [tipo, setTipo] = useState<string | null>(null)
  const [otraActividad, setOtraActividad] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [observadoId, setObservadoId] = useState('')
  const [fecha, setFecha] = useState(hoyLocal())
  const [hora, setHora] = useState('')
  const [area, setArea] = useState('')
  const [lugar, setLugar] = useState('')
  const [observador, setObservador] = useState('')
  const [observadorCargo, setObservadorCargo] = useState('')
  const [puntajes, setPuntajes] = useState<(number | null)[]>(CATEGORIAS.map(() => null))
  const [observaciones, setObservaciones] = useState<string[]>(CATEGORIAS.map(() => ''))
  const [intervenciones, setIntervenciones] = useState<string[]>([])
  const [mensaje, setMensaje] = useState('')
  const [respuesta, setRespuesta] = useState('')
  const [modoObservador, setModoObservador] = useState<Modo>('ninguna')
  const [firmaObservadorDibujada, setFirmaObservadorDibujada] = useState<string | null>(null)

  const observadoSel = trabajadores.find(t => t.id === observadoId) ?? null
  const total = useMemo(() => totalDe(puntajes), [puntajes])
  const nivel = total === null ? null : nivelDe(total)

  const cargar = useCallback(async () => {
    setCargando(true)
    const r = await fetch('/api/obc')
    const d = await r.json().catch(() => ({}))
    if (!r.ok) setAviso(d.error ?? 'No se pudo cargar')
    else {
      setFilas(d.observaciones ?? [])
      setTrabajadores(d.trabajadores ?? [])
      setPuedeBorrar(!!d.puedeBorrar)
    }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    if (vista !== 'nueva') return
    fetch('/api/obc/firma').then(r => r.json()).then(d => setFirmaObservadorDisponible(!!d.firma)).catch(() => {})
  }, [vista])

  useEffect(() => {
    if (!observador && session?.user?.name) setObservador(session.user.name)
  }, [session, observador])

  function abrirNueva() {
    setTipo(null); setOtraActividad(''); setDescripcion(''); setObservadoId(''); setFecha(hoyLocal())
    setHora(''); setArea(''); setLugar(''); setObservadorCargo('')
    setPuntajes(CATEGORIAS.map(() => null)); setObservaciones(CATEGORIAS.map(() => ''))
    setIntervenciones([]); setMensaje(''); setRespuesta('')
    setModoObservador('ninguna'); setFirmaObservadorDibujada(null)
    setGuardado(null); setAviso(null)
    setVista('nueva')
  }

  function alternarIntervencion(id: string) {
    setIntervenciones(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  async function guardar() {
    setAviso(null)
    const cuerpo = {
      tipo_actividad: tipo, otra_actividad: otraActividad, descripcion_actividad: descripcion,
      observado_user_id: observadoId, observado_nombre: observadoSel?.nombre ?? '', observado_cargo: observadoSel?.cargo ?? '',
      fecha, hora, area_proceso: area, lugar_exacto: lugar,
      observador_nombre: observador, observador_cargo: observadorCargo,
      puntajes, observaciones, intervenciones, mensaje_clave: mensaje, respuesta_compromiso: respuesta,
      firma_observador_registrada: modoObservador === 'registrada',
      firma_observador: modoObservador === 'dibujada' ? firmaObservadorDibujada : null,
    }
    setGuardando(true)
    const r = await fetch('/api/obc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setAviso(d.error ?? 'No se pudo guardar la observación'); return }
    setGuardado({ id: d.id, consecutivo: d.consecutivo })
    cargar()
  }

  async function borrar(f: Fila) {
    if (!window.confirm(
      `¿Borrar la observación ${f.consecutivo}?\n\n`
      + 'Se va con todo lo que se registró en ella. No tiene vuelta atrás.'
    )) return
    setAviso(null)
    const r = await fetch(`/api/obc/${f.id}`, { method: 'DELETE' })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setAviso(d.error ?? 'No se pudo borrar'); return }
    setAviso(`${d.consecutivo} se borró.`)
    cargar()
  }

  async function descargarPDF(id: string) {
    setDescargando(id)
    setAviso(null)
    try {
      const r = await fetch(`/api/obc/${id}`)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setAviso(d.error ?? 'No se pudo leer la observación'); return }
      await exportarOBCPDF(d as ObservacionOBC)
    } finally {
      setDescargando(null)
    }
  }

  const puedeGuardar = !!descripcion.trim() && !!observadoId && !!fecha && !!observador.trim()
    && puntajes.every(p => p !== null)

  if (vista === 'nueva') {
    return (
      <div className="flex flex-col gap-4 max-w-5xl">
        <button type="button" onClick={() => setVista('lista')}
          className="flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--text-faint)' }}>
          <ArrowLeft size={14} /> Volver a las observaciones
        </button>

        <div>
          <h1 className="text-xl font-black" style={{ color: 'var(--text)' }}>Nueva observación de comportamiento</h1>
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
            AVC-FR32 · Estándar 4.2.2: aplicación de medidas de prevención y control por parte de los trabajadores.
            La observación no tiene carácter sancionatorio.
          </p>
        </div>

        {guardado && (
          <div className="rounded-xl px-4 py-3 flex flex-wrap items-center gap-3"
            style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid #10B981' }}>
            <Check size={16} style={{ color: '#10B981' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
              Quedó registrada con el consecutivo {guardado.consecutivo}. Falta la firma del trabajador: la firma desde su Enfoque seguro.
            </span>
            <button type="button" onClick={() => descargarPDF(guardado.id)} disabled={descargando === guardado.id}
              className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-white"
              style={{ background: 'var(--primary)' }}>
              {descargando === guardado.id ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
              Descargar PDF
            </button>
          </div>
        )}

        {aviso && (
          <div className="rounded-xl px-4 py-3 flex items-center gap-2 text-sm"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid #EF4444', color: 'var(--text)' }}>
            <AlertCircle size={15} style={{ color: '#EF4444' }} /> {aviso}
          </div>
        )}

        {/* 1. Información de la actividad */}
        <Bloque titulo="1. Información de la actividad">
          <div className="flex flex-col gap-3">
            <div>
              <Etiqueta>Tipo de actividad</Etiqueta>
              <div className="flex flex-wrap gap-2">
                {TIPOS_ACTIVIDAD.map(t => (
                  <button key={t.id} type="button" onClick={() => setTipo(tipo === t.id ? null : t.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{
                      background: tipo === t.id ? 'var(--primary)' : 'var(--bg-surface)',
                      color: tipo === t.id ? '#fff' : 'var(--text)',
                      border: '1px solid var(--border)',
                    }}>
                    {t.nombre.replace(':', '')}
                  </button>
                ))}
              </div>
              {tipo === 'otra' && (
                <input value={otraActividad} onChange={e => setOtraActividad(e.target.value)}
                  placeholder="¿Cuál?" className="terra-input text-xs mt-2 w-full max-w-sm" />
              )}
            </div>
            <div>
              <Etiqueta>Descripción de la actividad realizada</Etiqueta>
              <textarea value={descripcion} onChange={e => setDescripcion(e.target.value)} rows={2}
                className="terra-input text-xs w-full" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Etiqueta>Observado</Etiqueta>
                <select value={observadoId} onChange={e => setObservadoId(e.target.value)} className="terra-input text-xs w-full">
                  <option value="">Escoja al trabajador…</option>
                  {trabajadores.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
              </div>
              <div>
                <Etiqueta>Cargo del observado</Etiqueta>
                <input value={observadoSel?.cargo ?? ''} readOnly className="terra-input text-xs w-full opacity-80" />
              </div>
            </div>
          </div>
        </Bloque>

        {/* 2. Información básica */}
        <Bloque titulo="2. Información básica">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo etiqueta="Fecha"><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="terra-input text-xs w-full" /></Campo>
            <Campo etiqueta="Hora"><input type="time" value={hora} onChange={e => setHora(e.target.value)} className="terra-input text-xs w-full" /></Campo>
            <Campo etiqueta="Área / proceso"><input value={area} onChange={e => setArea(e.target.value)} className="terra-input text-xs w-full" /></Campo>
            <Campo etiqueta="Lugar exacto"><input value={lugar} onChange={e => setLugar(e.target.value)} className="terra-input text-xs w-full" /></Campo>
            <Campo etiqueta="Observador"><input value={observador} onChange={e => setObservador(e.target.value)} className="terra-input text-xs w-full" /></Campo>
            <Campo etiqueta="Cargo del observador"><input value={observadorCargo} onChange={e => setObservadorCargo(e.target.value)} className="terra-input text-xs w-full" /></Campo>
          </div>
        </Bloque>

        {/* 3. Evaluación de aspectos */}
        <Bloque titulo="3. Evaluación de aspectos">
          <p className="text-xs mb-3" style={{ color: 'var(--text-faint)' }}>
            Evalúe las seis categorías de comportamiento seguro observadas durante la ejecución de la tarea.
            2 = cumple (comportamiento seguro), 1 = parcial (desviaciones menores), 0 = no cumple (comportamiento inseguro).
          </p>
          <div className="flex flex-col gap-3">
            {CATEGORIAS.map((cat, i) => (
              <div key={cat.nombre} className="rounded-xl p-3" style={{ border: '1px solid var(--border)' }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{cat.nombre}</div>
                    <ul className="text-[11px] mt-1 list-disc pl-4" style={{ color: 'var(--text-faint)' }}>
                      {cat.aspectos.map(a => <li key={a}>{a}</li>)}
                    </ul>
                  </div>
                  <div className="flex gap-1">
                    {[0, 1, 2].map(p => (
                      <button key={p} type="button"
                        onClick={() => setPuntajes(prev => prev.map((x, j) => j === i ? p : x))}
                        className="w-10 h-10 rounded-lg text-sm font-black"
                        style={{
                          background: puntajes[i] === p ? COLOR_PUNTAJE[p] : 'var(--bg-surface)',
                          color: puntajes[i] === p ? '#fff' : 'var(--text)',
                          border: `2px solid ${COLOR_PUNTAJE[p]}`,
                        }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea value={observaciones[i]} rows={2} placeholder="Observaciones"
                  onChange={e => setObservaciones(prev => prev.map((x, j) => j === i ? e.target.value : x))}
                  className="terra-input text-xs w-full mt-2" />
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text)' }}>4. Resultados obtenidos</div>
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>Total</span>
            <span className="text-lg font-black" style={{ color: 'var(--text)' }}>
              {total === null ? `— de ${PUNTAJE_MAXIMO}` : `${total} de ${PUNTAJE_MAXIMO}`}
            </span>
            {nivel && (
              <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: COLOR_NIVEL[nivel.id] }}>
                {nivel.nombre}
              </span>
            )}
          </div>
        </Bloque>

        {/* 5. Intervención realizada */}
        <Bloque titulo="5. Intervención realizada">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {INTERVENCIONES.map(it => {
                const marcada = intervenciones.includes(it.id)
                return (
                  <button key={it.id} type="button" onClick={() => alternarIntervencion(it.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{
                      background: marcada ? 'var(--primary)' : 'var(--bg-surface)',
                      color: marcada ? '#fff' : 'var(--text)',
                      border: '1px solid var(--border)',
                    }}>
                    {marcada ? '✕ ' : ''}{it.nombre}
                  </button>
                )
              })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Campo etiqueta="Mensaje clave entregado al trabajador">
                <textarea value={mensaje} onChange={e => setMensaje(e.target.value)} rows={3} className="terra-input text-xs w-full" />
              </Campo>
              <Campo etiqueta="Respuesta y compromiso del trabajador">
                <textarea value={respuesta} onChange={e => setRespuesta(e.target.value)} rows={3} className="terra-input text-xs w-full" />
              </Campo>
            </div>
          </div>
        </Bloque>

        {/* 6 y 7. Firmas */}
        <Bloque titulo="6 y 7. Firmas">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FirmaBloque
              titulo="6. Firma del observador" modo={modoObservador} setModo={setModoObservador}
              registradaLista={firmaObservadorDisponible}
              dibujada={firmaObservadorDibujada} setDibujada={setFirmaObservadorDibujada}
            />
            <div className="flex flex-col gap-2">
              <Etiqueta>7. Firma del observado</Etiqueta>
              <p className="text-xs" style={{ color: 'var(--text)' }}>
                La firma la pone el trabajador desde su Enfoque seguro, después de leer lo observado. Mientras no firme, la hoja queda pendiente.
              </p>
            </div>
          </div>
        </Bloque>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={guardar} disabled={!puedeGuardar || guardando}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            style={{ background: 'var(--primary)' }}>
            {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Registrar observación
          </button>
          {!puedeGuardar && (
            <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
              Faltan: {[
                !descripcion.trim() && 'la actividad',
                !observadoId && 'el observado',
                !observador.trim() && 'el observador',
                puntajes.some(p => p === null) && 'calificar las seis categorías',
              ].filter(Boolean).join(', ')}.
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black flex items-center gap-2" style={{ color: 'var(--text)' }}>
            <Eye size={18} /> Observación de comportamiento (OBC)
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
            AVC-FR32 · Estándar 4.2.2: aplicación de medidas de prevención y control por parte de los trabajadores.
          </p>
        </div>
        <button type="button" onClick={abrirNueva}
          className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white"
          style={{ background: 'var(--primary)' }}>
          <Plus size={14} /> Nueva observación
        </button>
      </div>

      {aviso && (
        <div className="rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid #EF4444', color: 'var(--text)' }}>
          {aviso}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-faint)' }}>
          <Loader2 size={14} className="animate-spin" /> Cargando…
        </div>
      ) : filas.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
          Todavía no hay observaciones registradas. Use «Nueva observación» para registrar la primera.
        </p>
      ) : (
        <div className="overflow-auto rounded-xl" style={{ border: '1px solid var(--border)' }}>
          <table className="text-xs w-full border-collapse">
            <thead>
              <tr style={{ background: 'var(--bg-card)' }}>
                {['Consecutivo', 'Fecha', 'Observado', 'Cargo', 'Observador', 'Total', 'Nivel', 'Firmas', ''].map(h => (
                  <th key={h} className="text-left px-3 py-2 font-bold" style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map(f => (
                <tr key={f.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-3 py-2 font-mono font-bold" style={{ color: 'var(--text)' }}>{f.consecutivo}</td>
                  <td className="px-3 py-2" style={{ color: 'var(--text)' }}>{f.fecha}</td>
                  <td className="px-3 py-2" style={{ color: 'var(--text)' }}>{f.observado_nombre}</td>
                  <td className="px-3 py-2" style={{ color: 'var(--text-faint)' }}>{f.observado_cargo ?? ''}</td>
                  <td className="px-3 py-2" style={{ color: 'var(--text)' }}>{f.observador_nombre}</td>
                  <td className="px-3 py-2 font-bold" style={{ color: 'var(--text)' }}>{f.total} de {PUNTAJE_MAXIMO}</td>
                  <td className="px-3 py-2">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: COLOR_NIVEL[f.nivel] ?? '#6B7280' }}>
                      {nivelDe(f.total).nombre}
                    </span>
                  </td>
                  <td className="px-3 py-2" style={{ color: 'var(--text-faint)' }}>
                    {f.firma_observador ? 'Observador ✓' : 'Observador —'} · {f.firma_observado ? 'Observado firmó ✓' : 'Observado pendiente'}
                  </td>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => descargarPDF(f.id)} disabled={descargando === f.id}
                      className="flex items-center gap-1 rounded-md px-2 py-1 font-semibold"
                      style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                      {descargando === f.id ? <Loader2 size={11} className="animate-spin" /> : <FileText size={11} />} PDF
                    </button>
                    {puedeBorrar && (
                      <button type="button" onClick={() => borrar(f)} title="Borrar la observación"
                        className="ml-1 w-7 h-7 rounded-md inline-flex items-center justify-center"
                        style={{ background: 'var(--bg)', color: '#F87171', border: '1px solid var(--border)' }}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <h2 className="text-xs font-black uppercase tracking-wider mb-3" style={{ color: 'var(--text)' }}>{titulo}</h2>
      {children}
    </section>
  )
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-faint)' }}>{children}</div>
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return <label className="flex flex-col"><Etiqueta>{etiqueta}</Etiqueta>{children}</label>
}

function FirmaBloque({ titulo, modo, setModo, registradaLista, dibujada, setDibujada, nota }: {
  titulo: string; modo: Modo; setModo: (m: Modo) => void; registradaLista: boolean
  dibujada: string | null; setDibujada: (s: string | null) => void; nota?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <Etiqueta>{titulo}</Etiqueta>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!registradaLista} onClick={() => setModo('registrada')}
          className="rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-40"
          style={{ background: modo === 'registrada' ? 'var(--primary)' : 'var(--bg-surface)', color: modo === 'registrada' ? '#fff' : 'var(--text)', border: '1px solid var(--border)' }}>
          Firma registrada en el perfil
        </button>
        <button type="button" onClick={() => setModo('dibujada')}
          className="rounded-lg px-3 py-1.5 text-xs font-bold"
          style={{ background: modo === 'dibujada' ? 'var(--primary)' : 'var(--bg-surface)', color: modo === 'dibujada' ? '#fff' : 'var(--text)', border: '1px solid var(--border)' }}>
          Dibujar ahora
        </button>
        <button type="button" onClick={() => { setModo('ninguna'); setDibujada(null) }}
          className="rounded-lg px-3 py-1.5 text-xs font-bold"
          style={{ background: modo === 'ninguna' ? 'var(--primary)' : 'var(--bg-surface)', color: modo === 'ninguna' ? '#fff' : 'var(--text)', border: '1px solid var(--border)' }}>
          Sin firma
        </button>
      </div>
      {nota && <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{nota}</p>}
      {modo === 'registrada' && <p className="text-xs" style={{ color: 'var(--text)' }}>Se usa la firma que la persona tiene en su perfil.</p>}
      {modo === 'dibujada' && (
        <div>
          <SignaturePad onSave={setDibujada} />
          {dibujada && <p className="text-[11px] mt-1" style={{ color: '#10B981' }}>Firma guardada para esta hoja.</p>}
        </div>
      )}
    </div>
  )
}
