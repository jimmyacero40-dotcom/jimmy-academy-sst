'use client'

/**
 * Exámenes médicos y recomendaciones ocupacionales.
 *
 * Tres vistas de una misma información: la matriz (un renglón por trabajador,
 * con su examen vigente), las recomendaciones que salieron de los exámenes y
 * sus firmas, y las citas que registraron los trabajadores.
 *
 * La firma del trabajador no se edita aquí: se muestra con quién y cuándo.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { HeartPulse, Plus, Search, X, Loader2, Pencil, Trash2, Send, FileCheck2 } from 'lucide-react'
import {
  TIPOS_EXAMEN, CONCEPTOS, TIPOS_RECOMENDACION, ESTADOS_RECOMENDACION, ESTADOS_CITA, VIGENCIA,
  vigencia, fmtFecha, fmtFechaHora, type Vigencia,
} from '@/lib/salud'

interface Trabajador { id: string; name: string; cedula: string | null; cargo: string | null; area: string | null }
interface Examen {
  id: string; user_id: string; tipo: string; nombre: string; estado: string
  fecha_realizado: string | null; vence: string | null; prestador: string | null
  concepto: string | null; observacion: string | null
}
interface Recomendacion {
  id: string; user_id: string; examen_id: string | null; tipo: string; texto: string
  fecha_emision: string; fecha_limite: string | null; estado: string; publicada_at: string | null
  firmada_at: string | null; firmada_nombre: string | null; cumplida_at: string | null; seguimiento: string | null
}
interface Cita {
  id: string; user_id: string; recomendacion_id: string | null; fecha: string; hora: string | null
  lugar: string | null; motivo: string; estado: string
}
interface Datos { trabajadores: Trabajador[]; examenes: Examen[]; recomendaciones: Recomendacion[]; citas: Cita[] }

type Pestana = 'matriz' | 'recomendaciones' | 'citas'
type Filtro = 'todos' | Vigencia
type Ventana =
  | { tipo: 'examen'; examen?: Examen; userId?: string }
  | { tipo: 'recomendacion'; recomendacion?: Recomendacion; userId?: string }
  | { tipo: 'seguimiento'; recomendacion: Recomendacion }

const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'vencido', label: 'Vencidos' },
  { id: 'por_vencer', label: 'Por vencer' },
  { id: 'sin_examen', label: 'Sin examen' },
  { id: 'vigente', label: 'Vigentes' },
]

async function pedir(metodo: string, url: string, cuerpo?: unknown): Promise<{ ok: boolean; data: any; error?: string }> {
  const r = await fetch(url, {
    method: metodo,
    headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  const data = await r.json().catch(() => ({}))
  return r.ok ? { ok: true, data } : { ok: false, data, error: data?.error ?? 'No se pudo guardar' }
}

function Pastilla({ texto, color }: { texto: string; color: string }) {
  return (
    <span className="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}>
      {texto}
    </span>
  )
}

/** Sin clic en el fondo: solo se cierra con Cancelar, como todos los diálogos del sistema. */
function Dialogo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-lg rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <h3 className="text-base font-bold mb-4" style={{ color: 'var(--text)' }}>{titulo}</h3>
        {children}
      </div>
    </div>
  )
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>{etiqueta}</span>
      {children}
    </label>
  )
}

function Botones({ onCancelar, onGuardar, guardando, etiqueta }: {
  onCancelar: () => void; onGuardar: () => void; guardando: boolean; etiqueta: string
}) {
  return (
    <div className="flex justify-end gap-2 mt-5">
      <button type="button" onClick={onCancelar} className="px-4 py-2 rounded-lg text-sm font-semibold"
        style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Cancelar</button>
      <button type="button" onClick={onGuardar} disabled={guardando} className="terra-btn px-4 py-2 text-sm">
        {guardando && <Loader2 size={14} className="animate-spin" />} {etiqueta}
      </button>
    </div>
  )
}

function ModalExamen({ trabajadores, examen, userId, onCerrar, onGuardado }: {
  trabajadores: Trabajador[]; examen?: Examen; userId?: string; onCerrar: () => void; onGuardado: () => void
}) {
  const [persona, setPersona] = useState(examen?.user_id ?? userId ?? '')
  const [tipo, setTipo] = useState(examen?.tipo ?? 'periodico')
  const [nombre, setNombre] = useState(examen?.nombre ?? '')
  const [estado, setEstado] = useState(examen?.estado ?? 'programado')
  const [fechaRealizado, setFechaRealizado] = useState(examen?.fecha_realizado ?? '')
  const [vence, setVence] = useState(examen?.vence ?? '')
  const [prestador, setPrestador] = useState(examen?.prestador ?? '')
  const [concepto, setConcepto] = useState(examen?.concepto ?? '')
  const [observacion, setObservacion] = useState(examen?.observacion ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    setGuardando(true); setError(null)
    const cuerpo = {
      ...(examen ? {} : { user_id: persona }),
      tipo, nombre, estado,
      fecha_realizado: fechaRealizado || null,
      vence: vence || null,
      prestador: prestador || null,
      concepto: concepto || null,
      observacion: observacion || null,
    }
    const r = examen
      ? await pedir('PATCH', `/api/salud/examenes?id=${examen.id}`, cuerpo)
      : await pedir('POST', '/api/salud/examenes', cuerpo)
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? null); return }
    onGuardado()
  }

  const campo = 'terra-input w-full py-2 text-sm'
  return (
    <Dialogo titulo={examen ? 'Editar examen médico' : 'Registrar examen médico'}>
      <Campo etiqueta="Trabajador">
        <select className={campo} value={persona} disabled={Boolean(examen)} onChange={e => setPersona(e.target.value)}>
          <option value="">Seleccione…</option>
          {trabajadores.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Tipo de examen">
          <select className={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            {TIPOS_EXAMEN.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Estado">
          <select className={campo} value={estado} onChange={e => setEstado(e.target.value)}>
            <option value="programado">Programado</option>
            <option value="realizado">Realizado</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </Campo>
      </div>
      <Campo etiqueta="Nombre (opcional, p. ej. audiometría)">
        <input className={campo} value={nombre} maxLength={120} onChange={e => setNombre(e.target.value)} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Fecha en que se realizó">
          <input type="date" className={campo} value={fechaRealizado} onChange={e => setFechaRealizado(e.target.value)} />
        </Campo>
        <Campo etiqueta="Vence el">
          <input type="date" className={campo} value={vence} onChange={e => setVence(e.target.value)} />
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Concepto de aptitud">
          <select className={campo} value={concepto} onChange={e => setConcepto(e.target.value)}>
            <option value="">Sin concepto</option>
            {CONCEPTOS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Prestador (IPS)">
          <input className={campo} value={prestador} maxLength={120} onChange={e => setPrestador(e.target.value)} />
        </Campo>
      </div>
      <Campo etiqueta="Observación para SST (sin diagnósticos)">
        <textarea className={campo} rows={2} value={observacion} maxLength={1000} onChange={e => setObservacion(e.target.value)} />
      </Campo>
      {error && <p className="text-xs mt-1" style={{ color: '#EF4444' }}>{error}</p>}
      <Botones onCancelar={onCerrar} onGuardar={guardar} guardando={guardando} etiqueta="Guardar" />
    </Dialogo>
  )
}

function ModalRecomendacion({ trabajadores, examenes, recomendacion, userId, onCerrar, onGuardado }: {
  trabajadores: Trabajador[]; examenes: Examen[]; recomendacion?: Recomendacion; userId?: string
  onCerrar: () => void; onGuardado: () => void
}) {
  const [persona, setPersona] = useState(recomendacion?.user_id ?? userId ?? '')
  const [examenId, setExamenId] = useState(recomendacion?.examen_id ?? '')
  const [tipo, setTipo] = useState(recomendacion?.tipo ?? 'recomendacion')
  const [texto, setTexto] = useState(recomendacion?.texto ?? '')
  const [fechaLimite, setFechaLimite] = useState(recomendacion?.fecha_limite ?? '')
  const [publicar, setPublicar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const examenesDePersona = examenes.filter(e => e.user_id === persona)

  async function guardar() {
    setGuardando(true); setError(null)
    const r = recomendacion
      ? await pedir('PATCH', `/api/salud/recomendaciones?id=${recomendacion.id}`, {
        tipo, texto, fecha_limite: fechaLimite || null, examen_id: examenId || null,
      })
      : await pedir('POST', '/api/salud/recomendaciones', {
        user_id: persona, tipo, texto, fecha_limite: fechaLimite || null,
        examen_id: examenId || null, publicar,
      })
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? null); return }
    onGuardado()
  }

  const campo = 'terra-input w-full py-2 text-sm'
  return (
    <Dialogo titulo={recomendacion ? 'Editar recomendación' : 'Nueva recomendación médica'}>
      <Campo etiqueta="Trabajador">
        <select className={campo} value={persona} disabled={Boolean(recomendacion)}
          onChange={e => { setPersona(e.target.value); setExamenId('') }}>
          <option value="">Seleccione…</option>
          {trabajadores.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Tipo">
          <select className={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            {TIPOS_RECOMENDACION.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Sale del examen (opcional)">
          <select className={campo} value={examenId} onChange={e => setExamenId(e.target.value)}>
            <option value="">Ninguno</option>
            {examenesDePersona.map(e => (
              <option key={e.id} value={e.id}>{e.nombre} · {fmtFecha(e.fecha_realizado)}</option>
            ))}
          </select>
        </Campo>
      </div>
      <Campo etiqueta="Recomendación (tal como la va a leer el trabajador)">
        <textarea className={campo} rows={4} value={texto} maxLength={2000} onChange={e => setTexto(e.target.value)} />
      </Campo>
      <Campo etiqueta="Fecha límite (opcional)">
        <input type="date" className={campo} value={fechaLimite} onChange={e => setFechaLimite(e.target.value)} />
      </Campo>
      {!recomendacion && (
        <label className="flex items-start gap-2 text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
          <input type="checkbox" className="mt-0.5" checked={publicar} onChange={e => setPublicar(e.target.checked)} />
          <span>Publicar ahora. El trabajador la verá en Mi Salud y podrá firmarla. Si no, queda en borrador.</span>
        </label>
      )}
      {error && <p className="text-xs mt-2" style={{ color: '#EF4444' }}>{error}</p>}
      <Botones onCancelar={onCerrar} onGuardar={guardar} guardando={guardando}
        etiqueta={recomendacion ? 'Guardar cambios' : publicar ? 'Crear y publicar' : 'Crear borrador'} />
    </Dialogo>
  )
}

function ModalSeguimiento({ recomendacion, onCerrar, onGuardado }: {
  recomendacion: Recomendacion; onCerrar: () => void; onGuardado: () => void
}) {
  const [estado, setEstado] = useState('mantener')
  const [seguimiento, setSeguimiento] = useState(recomendacion.seguimiento ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    setGuardando(true); setError(null)
    const cuerpo: Record<string, unknown> = { seguimiento }
    if (estado !== 'mantener') cuerpo.estado = estado
    const r = await pedir('PATCH', `/api/salud/recomendaciones?id=${recomendacion.id}`, cuerpo)
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? null); return }
    onGuardado()
  }

  const campo = 'terra-input w-full py-2 text-sm'
  return (
    <Dialogo titulo="Seguimiento de la recomendación">
      <p className="text-xs mb-3 p-3 rounded-lg" style={{ background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
        {recomendacion.texto}
      </p>
      {recomendacion.firmada_at && (
        <p className="text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
          Firmada por {recomendacion.firmada_nombre ?? 'el trabajador'} el {fmtFechaHora(recomendacion.firmada_at)}.
          El texto no se modifica.
        </p>
      )}
      <Campo etiqueta="Estado">
        <select className={campo} value={estado} onChange={e => setEstado(e.target.value)}>
          <option value="mantener">Dejar como está</option>
          <option value="cumplida">Cumplida</option>
          <option value="no_aplica">No aplica</option>
        </select>
      </Campo>
      <Campo etiqueta="Seguimiento (qué se hizo, qué falta)">
        <textarea className={campo} rows={4} value={seguimiento} maxLength={2000} onChange={e => setSeguimiento(e.target.value)} />
      </Campo>
      {error && <p className="text-xs mt-1" style={{ color: '#EF4444' }}>{error}</p>}
      <Botones onCancelar={onCerrar} onGuardar={guardar} guardando={guardando} etiqueta="Guardar seguimiento" />
    </Dialogo>
  )
}

export default function SaludOcupacionalPage() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [pestana, setPestana] = useState<Pestana>('matriz')
  const [busqueda, setBusqueda] = useState('')
  const [area, setArea] = useState('todas')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [ventana, setVentana] = useState<Ventana | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/salud')
    if (!r.ok) {
      setError(r.status === 403
        ? 'No tiene permiso para ver la salud ocupacional. Lo concede el superadministrador desde los permisos del usuario.'
        : 'No se pudo cargar la información.')
      setCargando(false)
      return
    }
    setDatos(await r.json())
    setError(null)
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const nombreDe = useMemo(() => {
    const m = new Map((datos?.trabajadores ?? []).map(t => [t.id, t.name]))
    return (id: string) => m.get(id) ?? 'Trabajador retirado'
  }, [datos])

  /** Un renglón por trabajador: su examen realizado más reciente y cómo está. */
  const filas = useMemo(() => {
    if (!datos) return []
    return datos.trabajadores.map(t => {
      const exs = datos.examenes.filter(e => e.user_id === t.id)
      const realizados = exs
        .filter(e => e.estado === 'realizado' && e.fecha_realizado)
        .sort((a, b) => (b.fecha_realizado ?? '').localeCompare(a.fecha_realizado ?? ''))
      const ultimo = realizados[0] ?? null
      const recs = datos.recomendaciones.filter(r => r.user_id === t.id)
      return {
        trabajador: t,
        ultimo,
        vig: (ultimo ? vigencia(ultimo.vence) : 'sin_examen') as Vigencia,
        programados: exs.filter(e => e.estado === 'programado').length,
        porFirmar: recs.filter(r => r.estado === 'por_firmar').length,
        firmadas: recs.filter(r => r.estado === 'firmada').length,
        cumplidas: recs.filter(r => r.estado === 'cumplida' || r.estado === 'no_aplica').length,
      }
    })
  }, [datos])

  const areas = useMemo(() => {
    const s = new Set((datos?.trabajadores ?? []).map(t => t.area).filter(Boolean) as string[])
    return [...s].sort((a, b) => a.localeCompare(b, 'es'))
  }, [datos])

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return filas.filter(f => {
      if (filtro !== 'todos' && f.vig !== filtro) return false
      if (area !== 'todas' && f.trabajador.area !== area) return false
      if (q && !(`${f.trabajador.name} ${f.trabajador.cedula ?? ''}`.toLowerCase().includes(q))) return false
      return true
    })
  }, [filas, filtro, area, busqueda])

  const conteo = useMemo(() => ({
    total: filas.length,
    vigente: filas.filter(f => f.vig === 'vigente').length,
    porVencer: filas.filter(f => f.vig === 'por_vencer').length,
    vencido: filas.filter(f => f.vig === 'vencido').length,
    sinExamen: filas.filter(f => f.vig === 'sin_examen').length,
    porFirmar: datos?.recomendaciones.filter(r => r.estado === 'por_firmar').length ?? 0,
    citasProgramadas: datos?.citas.filter(c => c.estado === 'programada').length ?? 0,
  }), [filas, datos])

  async function cambiarCita(id: string, estado: string) {
    const r = await pedir('PATCH', `/api/salud/citas?id=${id}`, { estado })
    if (!r.ok) setAviso(r.error ?? 'No se pudo cambiar la cita')
    else cargar()
  }

  async function publicar(rec: Recomendacion) {
    if (!confirm(`¿Publicar esta recomendación a ${nombreDe(rec.user_id)}? La verá en Mi Salud y podrá firmarla.`)) return
    const r = await pedir('PATCH', `/api/salud/recomendaciones?id=${rec.id}`, { accion: 'publicar' })
    if (!r.ok) setAviso(r.error ?? 'No se pudo publicar')
    else cargar()
  }

  async function eliminarRecomendacion(rec: Recomendacion) {
    if (!confirm('¿Eliminar este borrador? No tiene vuelta atrás.')) return
    const r = await pedir('DELETE', `/api/salud/recomendaciones?id=${rec.id}`)
    if (!r.ok) setAviso(r.error ?? 'No se pudo eliminar')
    else cargar()
  }

  async function eliminarExamen(e: Examen) {
    if (!confirm(`¿Eliminar el examen «${e.nombre}» de ${nombreDe(e.user_id)}? No tiene vuelta atrás. Las recomendaciones que salieron de él se conservan.`)) return
    const r = await pedir('DELETE', `/api/salud/examenes?id=${e.id}`)
    if (!r.ok) setAviso(r.error ?? 'No se pudo eliminar')
    else cargar()
  }

  if (cargando) {
    return <div className="p-6 flex justify-center py-24"><Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} /></div>
  }
  if (error || !datos) {
    return <div className="p-6"><p className="text-sm" style={{ color: 'var(--text-dim)' }}>{error ?? 'Sin datos'}</p></div>
  }

  const tarjetas = [
    { etiqueta: 'Trabajadores', valor: conteo.total, color: 'var(--text)' },
    { etiqueta: 'Vigentes', valor: conteo.vigente, color: VIGENCIA.vigente.color },
    { etiqueta: 'Por vencer', valor: conteo.porVencer, color: VIGENCIA.por_vencer.color },
    { etiqueta: 'Vencidos', valor: conteo.vencido, color: VIGENCIA.vencido.color },
    { etiqueta: 'Sin examen', valor: conteo.sinExamen, color: VIGENCIA.sin_examen.color },
    { etiqueta: 'Recomendaciones por firmar', valor: conteo.porFirmar, color: ESTADOS_RECOMENDACION.por_firmar.color },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}>
          <HeartPulse size={20} style={{ color: '#EF4444' }} />
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Exámenes médicos</h1>
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            Quién tiene el examen al día, qué recomendaciones salieron y si el trabajador ya las firmó.
          </p>
        </div>
        <button onClick={() => setVentana({ tipo: 'examen' })} className="terra-btn px-3 py-2 text-xs">
          <Plus size={14} /> Registrar examen
        </button>
        <button onClick={() => setVentana({ tipo: 'recomendacion' })}
          className="px-3 py-2 text-xs rounded-lg font-semibold flex items-center gap-1"
          style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
          <FileCheck2 size={14} /> Nueva recomendación
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        {tarjetas.map(t => (
          <div key={t.etiqueta} className="rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <p className="text-2xl font-bold" style={{ color: t.color }}>{t.valor}</p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{t.etiqueta}</p>
          </div>
        ))}
      </div>

      {aviso && (
        <div className="flex items-center justify-between gap-3 rounded-lg px-4 py-2 mb-4 text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)}><X size={14} /></button>
        </div>
      )}

      <div className="flex gap-1 p-1 rounded-xl mb-4 w-fit" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        {([
          ['matriz', 'Matriz de exámenes'],
          ['recomendaciones', `Recomendaciones (${datos.recomendaciones.length})`],
          ['citas', `Citas de los trabajadores (${datos.citas.length})`],
        ] as [Pestana, string][]).map(([id, label]) => (
          <button key={id} onClick={() => setPestana(id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: pestana === id ? 'var(--primary)' : 'transparent', color: pestana === id ? '#fff' : 'var(--text-dim)' }}>
            {label}
          </button>
        ))}
      </div>

      {pestana === 'matriz' && (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1" style={{ minWidth: 220 }}>
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
              <input type="text" placeholder="Buscar por nombre o cédula…" value={busqueda}
                onChange={e => setBusqueda(e.target.value)} className="terra-input pl-8 py-2 text-sm w-full" />
            </div>
            <select value={area} onChange={e => setArea(e.target.value)} className="terra-input py-2 text-sm" style={{ minWidth: 200 }}>
              <option value="todas">Todas las áreas</option>
              {areas.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {FILTROS.map(f => (
                <button key={f.id} onClick={() => setFiltro(f.id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                  style={{ background: filtro === f.id ? 'var(--primary)' : 'transparent', color: filtro === f.id ? '#fff' : 'var(--text-dim)' }}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <table className="w-full text-xs">
              <thead>
                <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                  {['Trabajador', 'Área', 'Último examen', 'Concepto', 'Vence', 'Estado', 'Recomendaciones', ''].map(h => (
                    <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasFiltradas.map(f => {
                  const concepto = CONCEPTOS.find(c => c.id === f.ultimo?.concepto)
                  const tipo = TIPOS_EXAMEN.find(t => t.id === f.ultimo?.tipo)
                  return (
                    <tr key={f.trabajador.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold" style={{ color: 'var(--text)' }}>{f.trabajador.name}</p>
                        <p style={{ color: 'var(--text-faint)' }}>{f.trabajador.cedula ?? ''}</p>
                      </td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{f.trabajador.area ?? '—'}</td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>
                        {f.ultimo ? `${tipo?.label ?? ''} · ${fmtFecha(f.ultimo.fecha_realizado)}` : '—'}
                        {f.programados > 0 && <p style={{ color: 'var(--text-faint)' }}>{f.programados} programado(s)</p>}
                      </td>
                      <td className="px-3 py-2.5">
                        {concepto ? <Pastilla texto={concepto.label} color={concepto.color} /> : '—'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(f.ultimo?.vence)}</td>
                      <td className="px-3 py-2.5"><Pastilla texto={VIGENCIA[f.vig].label} color={VIGENCIA[f.vig].color} /></td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>
                        {f.porFirmar > 0 && <p style={{ color: ESTADOS_RECOMENDACION.por_firmar.color }}>{f.porFirmar} por firmar</p>}
                        <p>{f.firmadas} firmada(s) · {f.cumplidas} cerrada(s)</p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <button onClick={() => setVentana({ tipo: 'examen', userId: f.trabajador.id })}
                          className="px-2 py-1 rounded-md font-semibold mr-1" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                          + Examen
                        </button>
                        <button onClick={() => setVentana({ tipo: 'recomendacion', userId: f.trabajador.id })}
                          className="px-2 py-1 rounded-md font-semibold" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                          + Recomendación
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {filasFiltradas.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>No hay trabajadores con ese filtro.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {datos.examenes.length > 0 && (
            <details className="mt-4 rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <summary className="text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-dim)' }}>
                Todos los exámenes registrados ({datos.examenes.length}): para corregir o eliminar uno
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <tbody>
                    {[...datos.examenes].sort((a, b) => nombreDe(a.user_id).localeCompare(nombreDe(b.user_id), 'es')).map(e => (
                      <tr key={e.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td className="py-2 pr-3" style={{ color: 'var(--text)' }}>{nombreDe(e.user_id)}</td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text-dim)' }}>{e.nombre}</td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text-dim)' }}>{e.estado} · {fmtFecha(e.fecha_realizado)}</td>
                        <td className="py-2 text-right whitespace-nowrap">
                          <button onClick={() => setVentana({ tipo: 'examen', examen: e })} className="p-1" title="Editar"><Pencil size={13} /></button>
                          <button onClick={() => eliminarExamen(e)} className="p-1" title="Eliminar" style={{ color: '#EF4444' }}><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}

      {pestana === 'recomendaciones' && (
        <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                {['Trabajador', 'Tipo', 'Recomendación', 'Emitida', 'Límite', 'Estado', 'Firma', ''].map(h => (
                  <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {datos.recomendaciones.map(r => {
                const est = ESTADOS_RECOMENDACION[r.estado] ?? { label: r.estado, color: '#94A3B8' }
                const tipo = TIPOS_RECOMENDACION.find(t => t.id === r.tipo)
                return (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text)' }}>{nombreDe(r.user_id)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{tipo?.label ?? r.tipo}</td>
                    <td className="px-3 py-2.5 max-w-md" style={{ color: 'var(--text-dim)' }}>
                      <p className="line-clamp-2">{r.texto}</p>
                      {r.seguimiento && <p className="mt-1 italic" style={{ color: 'var(--text-faint)' }}>Seguimiento: {r.seguimiento}</p>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(r.fecha_emision)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(r.fecha_limite)}</td>
                    <td className="px-3 py-2.5"><Pastilla texto={est.label} color={est.color} /></td>
                    <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>
                      {r.firmada_at ? <>{r.firmada_nombre ?? ''}<p style={{ color: 'var(--text-faint)' }}>{fmtFechaHora(r.firmada_at)}</p></> : '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {r.estado === 'borrador' && (
                        <>
                          <button onClick={() => publicar(r)} className="px-2 py-1 rounded-md font-semibold mr-1 inline-flex items-center gap-1"
                            style={{ border: '1px solid var(--border)', color: 'var(--text)' }}><Send size={11} /> Publicar</button>
                          <button onClick={() => setVentana({ tipo: 'recomendacion', recomendacion: r })} className="p-1" title="Editar"><Pencil size={13} /></button>
                          <button onClick={() => eliminarRecomendacion(r)} className="p-1" title="Eliminar" style={{ color: '#EF4444' }}><Trash2 size={13} /></button>
                        </>
                      )}
                      {r.estado === 'por_firmar' && (
                        <>
                          <button onClick={() => setVentana({ tipo: 'recomendacion', recomendacion: r })} className="p-1" title="Editar"><Pencil size={13} /></button>
                          <button onClick={() => setVentana({ tipo: 'seguimiento', recomendacion: r })}
                            className="px-2 py-1 rounded-md font-semibold ml-1" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Seguimiento</button>
                        </>
                      )}
                      {(r.estado === 'firmada' || r.estado === 'cumplida' || r.estado === 'no_aplica') && (
                        <button onClick={() => setVentana({ tipo: 'seguimiento', recomendacion: r })}
                          className="px-2 py-1 rounded-md font-semibold" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Seguimiento</button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {datos.recomendaciones.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>Todavía no hay recomendaciones.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {pestana === 'citas' && (
        <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                {['Trabajador', 'Fecha', 'Hora', 'Lugar', 'Por qué es la cita', 'Estado'].map(h => (
                  <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {datos.citas.map(c => (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-3 py-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text)' }}>{nombreDe(c.user_id)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(c.fecha)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{c.hora ?? '—'}</td>
                  <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{c.lugar ?? '—'}</td>
                  <td className="px-3 py-2.5 max-w-md" style={{ color: 'var(--text-dim)' }}>{c.motivo}</td>
                  <td className="px-3 py-2.5">
                    <select value={c.estado} onChange={e => cambiarCita(c.id, e.target.value)} className="terra-input py-1 text-xs">
                      {Object.entries(ESTADOS_CITA).map(([id, e]) => <option key={id} value={id}>{e.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {datos.citas.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>Ningún trabajador ha registrado citas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {ventana?.tipo === 'examen' && (
        <ModalExamen trabajadores={datos.trabajadores} examen={ventana.examen} userId={ventana.userId}
          onCerrar={() => setVentana(null)} onGuardado={() => { setVentana(null); cargar() }} />
      )}
      {ventana?.tipo === 'recomendacion' && (
        <ModalRecomendacion trabajadores={datos.trabajadores} examenes={datos.examenes}
          recomendacion={ventana.recomendacion} userId={ventana.userId}
          onCerrar={() => setVentana(null)} onGuardado={() => { setVentana(null); cargar() }} />
      )}
      {ventana?.tipo === 'seguimiento' && (
        <ModalSeguimiento recomendacion={ventana.recomendacion}
          onCerrar={() => setVentana(null)} onGuardado={() => { setVentana(null); cargar() }} />
      )}
    </div>
  )
}
