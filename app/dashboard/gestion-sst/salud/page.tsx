'use client'

/**
 * Matriz de exámenes médicos.
 *
 * Es la misma hoja de siempre, en pantalla: una fila por examen, con sus
 * recomendaciones y su seguimiento al lado. El histórico no se corta ni se
 * pega en otra parte: cada examen queda como fila, y «último examen» es solo
 * un filtro. La matriz se baja en Excel con el mismo formato y se sube de vuelta
 * cuando se actualiza.
 *
 * Las otras dos pestañas —recomendaciones para firma y citas— son lo que el
 * trabajador firma y registra desde Mi Salud.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRol } from '@/lib/usar-rol'
import { HeartPulse, Plus, Search, X, Loader2, Pencil, Trash2, Send, FileCheck2, Download, Upload, FileText } from 'lucide-react'
import {
  TIPOS_EXAMEN, CONCEPTOS, TIPOS_RECOMENDACION, ESTADOS_RECOMENDACION, ESTADOS_CITA,
  proximoExamen, alertaExamen, reemplazosDeExamenes, hoyBogota, fmtFecha, fmtFechaHora, ddmmyyyy, type Alerta, type NivelAlerta,
  BLOQUES_CARGO, EXAMENES_CARGO, ETIQUETA_EXAMEN_CARGO, ACCIONES_EXAMEN, idDeAccion,
} from '@/lib/salud'

/** La fecha como se escribe en el Excel: dd/mm/aaaa. */
const dmy = (iso: string | null | undefined) => (iso ? ddmmyyyy(iso) : '—')

interface Trabajador { id: string; name: string; cedula: string | null; cargo: string | null; area: string | null; cargo_id: string | null }
interface Examen {
  id: string; user_id: string; tipo: string; nombre: string; estado: string
  fecha_realizado: string | null; vence: string | null; prestador: string | null
  concepto: string | null; observacion: string | null; requiere_firma?: boolean | null
  cargo: string | null; recomendaciones: string | null; accion: string | null; seguimiento: string | null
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
interface Prestador { id: string; nombre: string; activo: boolean }
interface Datos { trabajadores: Trabajador[]; examenes: Examen[]; recomendaciones: Recomendacion[]; citas: Cita[]; prestadores: Prestador[]; consulta?: boolean }
interface ResultadoSubida { creados: number; actualizados: number; leidas: number; omitidos: { fila: number; motivo: string }[] }

type Pestana = 'matriz' | 'obligaciones' | 'profesiograma' | 'recomendaciones' | 'citas' | 'ordenes' | 'ips'
type Filtro = 'todos' | NivelAlerta
type Ventana =
  | { tipo: 'examen'; examen?: Examen; userId?: string }
  | { tipo: 'recomendacion'; recomendacion?: Recomendacion; userId?: string }
  | { tipo: 'seguimiento'; recomendacion: Recomendacion }

const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'vencido', label: 'Vencidos' },
  { id: 'programar', label: 'Programar ya' },
  { id: 'proximo', label: 'Próximos (60 días)' },
  { id: 'vigente', label: 'Vigentes' },
]

/** Color de la columna ALERTA según su nivel. */
const COLOR_ALERTA: Record<NivelAlerta, string> = {
  vencido: '#EF4444',
  programar: '#D97706',
  proximo: '#2563EB',
  vigente: '#059669',
  sin_fecha: '#64748B',
  reemplazado: '#6366F1',
}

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
function Dialogo({ titulo, children, ancho = 'max-w-lg' }: { titulo: string; children: React.ReactNode; ancho?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className={`w-full ${ancho} rounded-2xl p-6 max-h-[90vh] overflow-y-auto`}
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <h3 className="text-base font-bold mb-4" style={{ color: 'var(--text)' }}>{titulo}</h3>
        {children}
      </div>
    </div>
  )
}

function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: React.ReactNode; ayuda?: string }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>{ayuda}</span>}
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

/** El texto que se guarda para la acción elegida. */
function textoDeAccion(id: string, otra: string): string {
  if (!id) return ''
  if (id === 'otra') return otra.trim()
  return ACCIONES_EXAMEN.find(a => a.id === id)?.etiqueta ?? ''
}

/** Baja el formato AVC-FR45 de un examen. Devuelve el mensaje de error, o null si salió bien. */
async function bajarFR45(examenId: string): Promise<string | null> {
  const r = await fetch(`/api/salud/fr45?examen_id=${examenId}`)
  if (!r.ok) { const d = await r.json().catch(() => ({})); return d?.error ?? 'No se pudo generar el formato' }
  const nombre = r.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'Rec Medicas.pdf'
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url; a.download = nombre; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return null
}

function ModalExamen({ trabajadores, prestadores, examen, userId, onCerrar, onGuardado }: {
  trabajadores: Trabajador[]; prestadores: Prestador[]; examen?: Examen; userId?: string; onCerrar: () => void; onGuardado: () => void
}) {
  const { puede } = useRol()
  const [persona, setPersona] = useState(examen?.user_id ?? userId ?? '')
  const [tipo, setTipo] = useState(examen?.tipo ?? 'periodico')
  const [nombre, setNombre] = useState(examen?.nombre ?? '')
  const [estado, setEstado] = useState(examen?.estado ?? 'realizado')
  const [fechaRealizado, setFechaRealizado] = useState(examen?.fecha_realizado ?? '')
  const [vence, setVence] = useState(examen?.vence ?? '')
  const [cargo, setCargo] = useState(examen?.cargo ?? '')
  const [concepto, setConcepto] = useState(examen?.concepto ?? '')
  const [prestador, setPrestador] = useState(examen?.prestador ?? '')
  // Las IPS activas; si el examen ya tiene una desactivada o sin registrar, se conserva para no perderla.
  const ipsOpciones = (() => {
    const lista = prestadores.filter(p => p.activo || p.nombre === examen?.prestador)
      .map(p => ({ nombre: p.nombre, etiqueta: p.activo ? p.nombre : `${p.nombre} (inactiva)` }))
    if (examen?.prestador && !lista.some(o => o.nombre === examen.prestador)) lista.push({ nombre: examen.prestador, etiqueta: `${examen.prestador} (sin registrar)` })
    return lista
  })()
  const [recomendaciones, setRecomendaciones] = useState(examen?.recomendaciones ?? '')
  const [accionId, setAccionId] = useState(() => idDeAccion(examen?.accion))
  const [accionOtra, setAccionOtra] = useState(() => (idDeAccion(examen?.accion) === 'otra' ? (examen?.accion ?? '') : ''))
  const [seguimiento, setSeguimiento] = useState(examen?.seguimiento ?? '')
  const [observacion, setObservacion] = useState(examen?.observacion ?? '')
  const [requiereFirma, setRequiereFirma] = useState(examen?.requiere_firma !== false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function bajarFormato() {
    if (!examen) return
    setError(null)
    const err = await bajarFR45(examen.id)
    if (err) setError(err)
  }

  /** Borrar queda aquí dentro, no en la fila, para no borrar por error. */
  async function eliminar() {
    if (!examen) return
    const nombre = trabajadores.find(t => t.id === examen.user_id)?.name ?? 'esta persona'
    if (!confirm(`¿Eliminar el examen de ${nombre} del ${fmtFecha(examen.fecha_realizado)}? No tiene vuelta atrás. Las recomendaciones que salieron de él se conservan.`)) return
    setGuardando(true); setError(null)
    const r = await pedir('DELETE', `/api/salud/examenes?id=${examen.id}`)
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? 'No se pudo eliminar'); return }
    onGuardado()
  }

  async function guardar() {
    setGuardando(true); setError(null)
    const cuerpo = {
      ...(examen ? {} : { user_id: persona }),
      tipo, nombre, estado,
      fecha_realizado: fechaRealizado || null,
      vence: vence || null,
      cargo: cargo || null,
      concepto: concepto || null,
      prestador: prestador || null,
      recomendaciones: recomendaciones || null,
      requiere_firma: requiereFirma,
      accion: textoDeAccion(accionId, accionOtra) || null,
      seguimiento: seguimiento || null,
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
  const vencePrevisto = !vence && fechaRealizado
    ? `Si lo deja vacío, el próximo examen es un año después (${fechaRealizado.split('-').reverse().join('/')}).`
    : undefined
  return (
    <Dialogo titulo={examen ? 'Editar examen' : 'Registrar examen'} ancho="max-w-2xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
        <Campo etiqueta="Trabajador">
          <select className={campo} value={persona} disabled={Boolean(examen)} onChange={e => setPersona(e.target.value)}>
            <option value="">Seleccione…</option>
            {trabajadores.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Cargo (como estaba en el examen)">
          <input className={campo} value={cargo} maxLength={120} onChange={e => setCargo(e.target.value)} />
        </Campo>
        <Campo etiqueta="Tipo de examen">
          <select className={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            {TIPOS_EXAMEN.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Estado">
          <select className={campo} value={estado} onChange={e => setEstado(e.target.value)}>
            <option value="realizado">Realizado</option>
            <option value="programado">Programado</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </Campo>
        <Campo etiqueta="Fecha de examen">
          <input type="date" className={campo} value={fechaRealizado} onChange={e => setFechaRealizado(e.target.value)} />
        </Campo>
        <Campo etiqueta="Próximo examen" ayuda={vencePrevisto}>
          <input type="date" className={campo} value={vence} onChange={e => setVence(e.target.value)} />
        </Campo>
        <Campo etiqueta="Concepto de aptitud">
          <select className={campo} value={concepto} onChange={e => setConcepto(e.target.value)}>
            <option value="">Sin concepto</option>
            {CONCEPTOS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Prestador (IPS)">
          <select className={campo} value={prestador} onChange={e => setPrestador(e.target.value)}>
            <option value="">Sin IPS</option>
            {ipsOpciones.map(o => <option key={o.nombre} value={o.nombre}>{o.etiqueta}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Nombre del examen (solo si el tipo es Otro)">
          <input className={campo} value={nombre} maxLength={120} onChange={e => setNombre(e.target.value)} />
        </Campo>
      </div>
      <Campo etiqueta="Recomendaciones (lo que pegue aquí llega al trabajador para verificar y firmar)">
        <textarea className={campo} rows={5} value={recomendaciones} onChange={e => setRecomendaciones(e.target.value)} />
      </Campo>
      <label className="flex items-start gap-2 text-sm mb-3" style={{ color: 'var(--text)' }}>
        <input type="checkbox" className="mt-1" checked={requiereFirma} onChange={e => setRequiereFirma(e.target.checked)} />
        <span>Requiere firma del trabajador (sale en el formato AVC-FR45 para firmar). Si no lo marca, la recomendación queda divulgada: el trabajador la ve, sin firma.</span>
      </label>
      <Campo etiqueta="Acción">
        <select className={campo} value={accionId} onChange={e => {
          const id = e.target.value
          setAccionId(id)
          const regla = ACCIONES_EXAMEN.find(a => a.id === id)?.requiereFirma
          if (regla !== null && regla !== undefined) setRequiereFirma(regla)
        }}>
          <option value="">Sin registrar</option>
          {ACCIONES_EXAMEN.map(a => <option key={a.id} value={a.id}>{a.etiqueta}</option>)}
        </select>
      </Campo>
      {accionId === 'otra' && (
        <Campo etiqueta="Escriba la acción">
          <input className={campo} value={accionOtra} maxLength={300} onChange={e => setAccionOtra(e.target.value)} />
        </Campo>
      )}
      <Campo etiqueta="Seguimiento (qué se hizo después)">
        <textarea className={campo} rows={3} value={seguimiento} onChange={e => setSeguimiento(e.target.value)} />
      </Campo>
      <Campo etiqueta="Observación interna (sin diagnósticos)">
        <textarea className={campo} rows={2} value={observacion} maxLength={1000} onChange={e => setObservacion(e.target.value)} />
      </Campo>
      {examen && recomendaciones && (
        <button type="button" onClick={bajarFormato} className="px-3 py-2 rounded-md text-sm font-semibold mb-2 inline-flex items-center gap-2"
          style={{ border: '1px solid var(--border)', color: 'var(--text)' }}><Download size={14} /> Bajar formato AVC-FR45 (PDF)</button>
      )}
      {error && <p className="text-xs mt-1" style={{ color: '#EF4444' }}>{error}</p>}
      {examen && puede('sst.salud.examen.eliminar') && (
        <div className="pt-3 mb-2" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" onClick={eliminar} disabled={guardando}
            className="px-3 py-2 rounded-md text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            style={{ border: '1px solid rgba(239,68,68,0.4)', color: '#EF4444' }}>
            <Trash2 size={14} /> Eliminar este examen
          </button>
        </div>
      )}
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
    <Dialogo titulo={recomendacion ? 'Editar recomendación' : 'Nueva recomendación para firma'}>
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

/* ── Profesiograma ───────────────────────────────────────────────────────── */

interface CargoRow {
  id: string; nombre: string; periodicidad_meses: number; factores: string[]; activo: boolean
  examenes: { bloque: string; examen: string }[]; personas: number
}

function ModalCargo({ cargo, nombreInicial = '', onCerrar, onGuardado }: { cargo: CargoRow | null; nombreInicial?: string; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(cargo?.nombre ?? nombreInicial)
  const [periodicidad, setPeriodicidad] = useState<number>(cargo?.periodicidad_meses ?? 12)
  const [activo, setActivo] = useState(cargo?.activo ?? true)
  const [factoresTexto, setFactoresTexto] = useState((cargo?.factores ?? []).join('\n'))
  const [marcas, setMarcas] = useState<Set<string>>(() => new Set((cargo?.examenes ?? []).map(e => `${e.bloque}|${e.examen}`)))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function alternar(clave: string) {
    setMarcas(prev => {
      const n = new Set(prev)
      if (n.has(clave)) n.delete(clave); else n.add(clave)
      return n
    })
  }

  async function guardar() {
    setGuardando(true); setError(null)
    const cuerpo = {
      nombre, periodicidad_meses: periodicidad, activo,
      factores: factoresTexto.split('\n').map(x => x.trim()).filter(Boolean),
      examenes: Array.from(marcas).map(k => { const [bloque, examen] = k.split('|'); return { bloque, examen } }),
    }
    const r = cargo
      ? await pedir('PATCH', `/api/salud/cargos?id=${cargo.id}`, cuerpo)
      : await pedir('POST', '/api/salud/cargos', cuerpo)
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? null); return }
    onGuardado()
  }

  async function eliminar() {
    if (!cargo) return
    if (!confirm(`¿Eliminar el cargo «${cargo.nombre}»? No tiene vuelta atrás.`)) return
    setGuardando(true); setError(null)
    const r = await pedir('DELETE', `/api/salud/cargos?id=${cargo.id}`)
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? null); return }
    onGuardado()
  }

  const campo = 'terra-input w-full py-2 text-sm'
  return (
    <Dialogo titulo={cargo ? `Editar cargo: ${cargo.nombre}` : 'Nuevo cargo'} ancho="max-w-4xl">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4">
        <div className="md:col-span-2">
          <Campo etiqueta="Nombre del cargo">
            <input className={campo} value={nombre} maxLength={160} onChange={e => setNombre(e.target.value)} />
          </Campo>
        </div>
        <Campo etiqueta="Cada cuántos meses" ayuda="El próximo examen periódico es la fecha del último más estos meses.">
          <input type="number" min={1} max={60} className={campo} value={periodicidad}
            onChange={e => setPeriodicidad(Number(e.target.value))} />
        </Campo>
      </div>
      <label className="flex items-center gap-2 text-xs mb-4" style={{ color: 'var(--text-dim)' }}>
        <input type="checkbox" checked={activo} onChange={e => setActivo(e.target.checked)} />
        Activo: se puede escoger al entrar a la empresa. Un cargo inactivo conserva a sus personas.
      </label>

      <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-dim)' }}>Exámenes que le corresponden, por bloque</p>
      <div className="overflow-x-auto rounded-lg mb-4" style={{ border: '1px solid var(--border)' }}>
        <table className="w-full text-[11px]">
          <thead>
            <tr style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
              <th className="text-left px-2 py-2">Examen</th>
              {BLOQUES_CARGO.map(b => <th key={b.id} className="px-2 py-2 whitespace-nowrap text-center">{b.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {EXAMENES_CARGO.map(ex => (
              <tr key={ex.id} style={{ borderTop: '1px solid var(--border)' }}>
                <td className="px-2 py-1.5" style={{ color: 'var(--text)' }}>{ex.label}</td>
                {BLOQUES_CARGO.map(b => {
                  const clave = `${b.id}|${ex.id}`
                  return (
                    <td key={b.id} className="text-center">
                      <input type="checkbox" checked={marcas.has(clave)} onChange={() => alternar(clave)}
                        aria-label={`${ex.label} en ${b.label}`} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Campo etiqueta="Factores de riesgo (uno por línea)" ayuda="Son los factores del profesiograma que tiene este cargo. Sirven después para el programa de expuestos.">
        <textarea className={campo} rows={4} value={factoresTexto} onChange={e => setFactoresTexto(e.target.value)} />
      </Campo>

      {error && <p className="text-xs mt-1" style={{ color: '#EF4444' }}>{error}</p>}
      <div className="flex items-center justify-between gap-2 mt-5">
        <div>
          {cargo && (
            <button type="button" onClick={eliminar} disabled={guardando || cargo.personas > 0}
              className="px-3 py-2 text-xs rounded-lg font-semibold disabled:opacity-40"
              style={{ border: '1px solid rgba(239,68,68,0.4)', color: '#EF4444' }}
              title={cargo.personas > 0 ? `Tiene ${cargo.personas} persona(s) asignada(s)` : 'Eliminar cargo'}>
              Eliminar cargo{cargo.personas > 0 ? ` (tiene ${cargo.personas})` : ''}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onCerrar} className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Cancelar</button>
          <button type="button" onClick={guardar} disabled={guardando} className="terra-btn px-4 py-2 text-sm">
            {guardando && <Loader2 size={14} className="animate-spin" />} Guardar cargo
          </button>
        </div>
      </div>
    </Dialogo>
  )
}

/** Registro de las IPS que hacen los exámenes. Se activan o desactivan; no se borran. */
function PanelIps({ prestadores, onCambio }: { prestadores: Prestador[]; onCambio: () => void }) {
  const { puede } = useRol()
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [nombreEditado, setNombreEditado] = useState('')

  async function guardarNombre(p: Prestador) {
    setError(null)
    const nuevo = nombreEditado.replace(/\s+/g, ' ').trim()
    if (!nuevo) { setError('Escriba el nombre de la IPS.'); return }
    if (nuevo === p.nombre) { setEditandoId(null); return }
    const r = await fetch('/api/salud/prestadores', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, nombre: nuevo }),
    })
    if (!r.ok) {
      const data = await r.json().catch(() => ({}))
      setError(data?.error ?? 'No se pudo guardar el nombre.')
      return
    }
    setEditandoId(null)
    onCambio()
  }
  const activas = prestadores.filter(p => p.activo).length

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    const r = await fetch('/api/salud/prestadores', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }),
    })
    const data = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(data?.error ?? 'No se pudo registrar la IPS.'); return }
    setNombre('')
    onCambio()
  }

  async function cambiarActiva(p: Prestador) {
    setError(null)
    const r = await fetch('/api/salud/prestadores', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, activo: !p.activo }),
    })
    if (!r.ok) {
      const data = await r.json().catch(() => ({}))
      setError(data?.error ?? 'No se pudo cambiar la IPS.')
      return
    }
    onCambio()
  }

  return (
    <div className="rounded-xl p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <h3 className="text-sm font-bold mb-1" style={{ color: 'var(--text)' }}>IPS que realizan los exámenes</h3>
      <p className="text-xs mb-4" style={{ color: 'var(--text-dim)' }}>
        Al registrar un examen se escoge una de estas IPS. Las desactivadas no aparecen para nuevos exámenes, pero los anteriores conservan su nombre.
        Activas: {activas}.
      </p>

      {puede('sst.salud.ips.editar') && <form onSubmit={agregar} className="flex gap-2 mb-4">
        <input className="terra-input flex-1 py-2 text-sm" value={nombre} maxLength={160}
          placeholder="Nombre de la IPS" onChange={e => setNombre(e.target.value)} />
        <button type="submit" disabled={enviando || !nombre.trim()}
          className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
          style={{ background: 'var(--primary)' }}>
          {enviando ? 'Registrando…' : 'Registrar IPS'}
        </button>
      </form>}

      {error && <p className="text-xs mb-3" style={{ color: '#DC2626' }}>{error}</p>}

      {prestadores.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Todavía no hay IPS registradas.</p>
      ) : (
        <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {prestadores.map(p => (
            <li key={p.id} className="flex items-center gap-3 py-2">
              {editandoId === p.id ? (
                <>
                  <input className="terra-input flex-1 py-1.5 text-sm" value={nombreEditado} maxLength={160}
                    autoFocus onChange={e => setNombreEditado(e.target.value)} />
                  <button onClick={() => guardarNombre(p)} className="px-3 py-1 rounded-lg text-xs font-semibold text-white"
                    style={{ background: 'var(--primary)' }}>Guardar</button>
                  <button onClick={() => { setEditandoId(null); setError(null) }} className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Cancelar</button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm" style={{ color: p.activo ? 'var(--text)' : 'var(--text-faint)' }}>{p.nombre}</span>
                  {puede('sst.salud.ips.editar') && <button onClick={() => { setEditandoId(p.id); setNombreEditado(p.nombre); setError(null) }}
                    className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Editar</button>}
                  {puede('sst.salud.ips.editar') && <button onClick={() => cambiarActiva(p)} className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                    {p.activo ? 'Desactivar' : 'Activar'}
                  </button>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PanelProfesiograma({ datos, catalogo, onCambio }: {
  datos: Datos; catalogo: CargoRow[]; onCambio: () => void
}) {
  const { puede } = useRol()
  const [busqueda, setBusqueda] = useState('')
  const [edicion, setEdicion] = useState<CargoRow | 'nuevo' | null>(null)
  const [nombreNuevo, setNombreNuevo] = useState('')

  // El cargo de cada persona viene de la hoja de personal. Si no queda enlazado,
  // es porque ese cargo escrito todavía no existe en el profesiograma.
  const sinEnlace = datos.trabajadores.filter(t => !t.cargo_id && (t.cargo ?? '').trim())
  const sinTexto = datos.trabajadores.filter(t => !t.cargo_id && !(t.cargo ?? '').trim())
  const grupos = (() => {
    const m = new Map<string, Trabajador[]>()
    for (const t of sinEnlace) {
      const k = (t.cargo ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
      m.set(k, [...(m.get(k) ?? []), t])
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'))
  })()
  const filas = catalogo
    .filter(c => c.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1" style={{ minWidth: 220 }}>
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
          <input type="text" placeholder="Buscar cargo…" value={busqueda} onChange={e => setBusqueda(e.target.value)}
            className="terra-input pl-8 py-2 text-sm w-full" />
        </div>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          Profesiograma AVC-MT12 · {catalogo.length} cargo(s)
        </p>
        {puede('sst.salud.cargos.editar') && <button onClick={() => { setNombreNuevo(''); setEdicion('nuevo') }} className="terra-btn px-3 py-2 text-xs">
          <Plus size={14} /> Nuevo cargo
        </button>}
      </div>

      <div className="rounded-xl overflow-x-auto mb-6" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <table className="w-full text-xs">
          <thead>
            <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
              {['Cargo', 'Cada (meses)', 'Ingreso', 'Periódico', 'Cambio', 'Reintegro', 'Egreso', 'Factores', 'Personas', ''].map(h => (
                <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(c => {
              const cuenta = (b: string) => c.examenes.filter(e => e.bloque === b).length
              return (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border)', opacity: c.activo ? 1 : 0.55 }}>
                  <td className="px-3 py-2.5 font-semibold" style={{ color: 'var(--text)' }}>
                    {c.nombre}{!c.activo && <span className="ml-2 text-[10px] font-bold" style={{ color: 'var(--text-faint)' }}>INACTIVO</span>}
                  </td>
                  <td className="px-3 py-2.5 text-center" style={{ color: 'var(--text-dim)' }}>{c.periodicidad_meses}</td>
                  {BLOQUES_CARGO.map(b => <td key={b.id} className="px-3 py-2.5 text-center" style={{ color: 'var(--text-dim)' }}>{cuenta(b.id)}</td>)}
                  <td className="px-3 py-2.5 text-center" style={{ color: 'var(--text-dim)' }}>{c.factores.length}</td>
                  <td className="px-3 py-2.5 text-center" style={{ color: 'var(--text-dim)' }}>{c.personas}</td>
                  <td className="px-3 py-2.5">
                    {puede('sst.salud.cargos.editar') && <button onClick={() => setEdicion(c)} className="px-2 py-1 rounded-md font-semibold"
                      style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Editar</button>}
                  </td>
                </tr>
              )
            })}
            {filas.length === 0 && (
              <tr><td colSpan={10} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>No hay cargos con ese nombre.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <p className="text-sm font-bold mb-1" style={{ color: 'var(--text)' }}>
          Cargos de la hoja de personal que no están en el profesiograma ({sinEnlace.length})
        </p>
        <p className="text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
          El cargo de cada persona sale de la hoja de personal; aquí no se cambia. Si el cargo de abajo es correcto, créelo en el profesiograma con sus exámenes y las personas quedan enlazadas solas. Si está mal escrito, corríjalo en Personal.
        </p>
        {grupos.length === 0 ? (
          <p className="text-xs" style={{ color: '#059669' }}>Todas las personas activas con cargo ya están en el profesiograma.</p>
        ) : (
          <div className="space-y-2">
            {grupos.map(([texto, quienes]) => (
              <div key={texto} className="flex flex-wrap items-center gap-3 rounded-lg p-3" style={{ border: '1px solid var(--border)' }}>
                <div className="flex-1" style={{ minWidth: 220 }}>
                  <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                    {texto} <span className="font-normal" style={{ color: 'var(--text-faint)' }}>· {quienes.length} {quienes.length === 1 ? 'persona' : 'personas'}</span>
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>{quienes.map(p => p.name).join(' · ')}</p>
                </div>
                {puede('sst.salud.cargos.editar') && <button onClick={() => { setNombreNuevo(texto); setEdicion('nuevo') }}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                  Crear en el profesiograma
                </button>}
              </div>
            ))}
          </div>
        )}
        {sinTexto.length > 0 && (
          <p className="text-xs mt-3" style={{ color: '#D97706' }}>
            Sin cargo escrito en la hoja de personal ({sinTexto.length}): {sinTexto.map(p => p.name).join(' · ')}. Complete el cargo en Personal.
          </p>
        )}
      </div>

      {edicion && (
        <ModalCargo cargo={edicion === 'nuevo' ? null : edicion} nombreInicial={nombreNuevo}
          onCerrar={() => setEdicion(null)} onGuardado={() => { setEdicion(null); onCambio() }} />
      )}
    </>
  )
}

/** Qué le toca a cada persona según su cargo, y si ya lo tiene. */
function PanelObligaciones({ datos, catalogo, hoy }: { datos: Datos; catalogo: CargoRow[]; hoy: string }) {
  const [filtro, setFiltro] = useState<'todos' | 'pendientes'>('pendientes')

  const filas = useMemo(() => datos.trabajadores.map(t => {
    const cargo = catalogo.find(c => c.id === t.cargo_id) ?? null
    const bloques = new Set((cargo?.examenes ?? []).map(e => e.bloque))
    const realizados = datos.examenes.filter(e => e.user_id === t.id && e.estado === 'realizado' && e.fecha_realizado)
    const ingreso = realizados.filter(e => e.tipo === 'ingreso')
      .sort((a, b) => (b.fecha_realizado ?? '').localeCompare(a.fecha_realizado ?? ''))[0] ?? null
    // El último examen de cualquier tipo es el que cuenta: desde él corre la periodicidad.
    const ultimo = [...realizados].sort((a, b) => (b.fecha_realizado ?? '').localeCompare(a.fecha_realizado ?? ''))[0] ?? null
    const prox = ultimo
      ? proximoExamen(ultimo.fecha_realizado, ultimo.vence, cargo?.periodicidad_meses ?? 12)
      : null
    const alerta = alertaExamen(prox, hoy)
    const falta: string[] = []
    if (!cargo) falta.push('sin cargo')
    else {
      if (bloques.has('ingreso') && !ingreso) falta.push('examen de ingreso')
      // Sin ningún examen, el periódico está pendiente; con uno vigente no falta.
      if (bloques.has('periodico') && !ultimo) falta.push('examen periódico')
    }
    return { t, cargo, ingreso, ultimo, prox, alerta, falta }
  }), [datos, catalogo, hoy])

  const visibles = filas.filter(f => filtro === 'todos' || f.falta.length > 0 || f.alerta.nivel === 'vencido' || f.alerta.nivel === 'programar')
  const conteo = {
    sinCargo: filas.filter(f => !f.cargo).length,
    faltaIngreso: filas.filter(f => f.falta.includes('examen de ingreso')).length,
    faltaPeriodico: filas.filter(f => f.falta.includes('examen periódico')).length,
    vencidos: filas.filter(f => f.alerta.nivel === 'vencido').length,
  }

  const tarjetas = [
    { etiqueta: 'Sin cargo', valor: conteo.sinCargo, color: '#64748B' },
    { etiqueta: 'Falta examen de ingreso', valor: conteo.faltaIngreso, color: '#D97706' },
    { etiqueta: 'Falta examen periódico', valor: conteo.faltaPeriodico, color: '#D97706' },
    { etiqueta: 'Periódico vencido', valor: conteo.vencidos, color: '#EF4444' },
  ]

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {tarjetas.map(t => (
          <div key={t.etiqueta} className="rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <p className="text-2xl font-bold" style={{ color: t.color }}>{t.valor}</p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{t.etiqueta}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 p-1 rounded-xl mb-4 w-fit" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        {([['pendientes', 'Con pendientes'], ['todos', 'Todos']] as ['pendientes' | 'todos', string][]).map(([id, label]) => (
          <button key={id} onClick={() => setFiltro(id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: filtro === id ? 'var(--primary)' : 'transparent', color: filtro === id ? '#fff' : 'var(--text-dim)' }}>
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <table className="w-full text-xs">
          <thead>
            <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
              {['Persona', 'Cargo', 'Examen de ingreso', 'Último examen', 'Próximo examen', 'Estado'].map(h => (
                <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibles.map(f => (
              <tr key={f.t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td className="px-3 py-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text)' }}>{f.t.name}</td>
                <td className="px-3 py-2.5" style={{ color: f.cargo ? 'var(--text-dim)' : '#64748B' }}>{f.cargo?.nombre ?? 'Sin cargo'}</td>
                <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{f.ingreso ? dmy(f.ingreso.fecha_realizado) : '—'}</td>
                <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{f.ultimo ? dmy(f.ultimo.fecha_realizado) : '—'}</td>
                <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{f.prox ? dmy(f.prox) : '—'}</td>
                <td className="px-3 py-2.5">
                  {f.falta.length > 0
                    ? <span className="text-xs font-semibold" style={{ color: '#D97706' }}>Falta: {f.falta.join(', ')}</span>
                    : <span className="text-xs font-semibold" style={{ color: COLOR_ALERTA[f.alerta.nivel] }}>{f.alerta.texto}</span>}
                </td>
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center" style={{ color: '#059669' }}>Nadie tiene pendientes con este filtro.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** Lo que consulta talento humano: escoge un cargo y ve qué exámenes le aplican en cada momento del vínculo. */
function VistaConsultaCargos({ catalogo, personas }: { catalogo: CargoRow[]; personas: Trabajador[] }) {
  const [cargoId, setCargoId] = useState('')
  const activos = catalogo.filter(c => c.activo)
  const cargo = activos.find(c => c.id === cargoId) ?? null
  const cuantas = cargo ? personas.filter(t => t.cargo_id === cargo.id).length : 0

  return (
    <div className="max-w-5xl">
      <div className="mb-5">
        <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Exámenes médicos por cargo</h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
          Escoja el cargo para ver qué exámenes le aplican al ingresar, en la evaluación periódica, al cambiar de ocupación, al reintegrarse y al salir de la empresa.
        </p>
      </div>

      <select value={cargoId} onChange={e => setCargoId(e.target.value)} className="terra-input py-2 text-sm w-full md:w-96 mb-5">
        <option value="">Escoja un cargo…</option>
        {activos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
      </select>

      {cargo && (
        <>
          <p className="text-xs mb-4" style={{ color: 'var(--text-dim)' }}>
            Periodicidad: cada {cargo.periodicidad_meses} meses · {cuantas} {cuantas === 1 ? 'persona tiene' : 'personas tienen'} este cargo
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mb-5">
            {BLOQUES_CARGO.map(b => {
              const lista = cargo.examenes.filter(e => e.bloque === b.id)
              return (
                <div key={b.id} className="rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <p className="text-sm font-bold mb-2" style={{ color: 'var(--text)' }}>{b.label}</p>
                  {lista.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ningún examen en este momento.</p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: 'var(--text-dim)' }}>
                      {lista.map(e => <li key={e.examen}>{ETIQUETA_EXAMEN_CARGO[e.examen] ?? e.examen}</li>)}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
          {cargo.factores.length > 0 && (
            <div className="rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <p className="text-sm font-bold mb-2" style={{ color: 'var(--text)' }}>Factores de riesgo</p>
              <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: 'var(--text-dim)' }}>
                {cargo.factores.map(f => <li key={f}>{f}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ── Órdenes a IPS ───────────────────────────────────────────────────────── */

interface PersonaOrden { user_id?: string; nombre: string; cedula: string | null; cargo: string | null }
interface Orden {
  id: string; numero: number; fecha: string; prestador: string; tipo: string; cargo: string | null
  examenes: string[]; personas: PersonaOrden[]; notas: string | null; creado_por_nombre: string | null
}

/** El bloque del profesiograma que corresponde a cada tipo de examen. */
const BLOQUE_DE_TIPO_ORDEN: Record<string, string> = {
  ingreso: 'ingreso', periodico: 'periodico', retiro: 'egreso', reintegro: 'reintegro',
  post_incapacidad: 'reintegro', cambio_ocupacion: 'cambio_ocupacion',
}

const CAMPO_ORDEN = 'terra-input w-full py-2 text-sm'
const numeroOrden = (n: number) => `N° ${String(n).padStart(4, '0')}`

function PanelOrdenes({ datos, catalogo }: { datos: Datos; catalogo: CargoRow[] }) {
  const { puede } = useRol()
  const [ordenes, setOrdenes] = useState<Orden[] | null>(null)
  const [nueva, setNueva] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recien, setRecien] = useState<Orden | null>(null)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/salud/ordenes')
    if (!r.ok) { setAviso('No se pudieron cargar las órdenes'); return }
    setOrdenes((await r.json()).ordenes ?? [])
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function eliminar(o: Orden) {
    if (!window.confirm(`¿Eliminar la orden ${numeroOrden(o.numero)} para ${o.prestador}? No se puede recuperar.`)) return
    const res = await pedir('DELETE', `/api/salud/ordenes?id=${o.id}`)
    if (!res.ok) { setAviso(res.error ?? 'No se pudo eliminar la orden'); return }
    setOrdenes(prev => (prev ?? []).filter(x => x.id !== o.id))
    if (recien?.id === o.id) setRecien(null)
  }

  return (
    <div>
      <div className="flex flex-wrap items-start gap-3 mb-4">
        <p className="text-xs flex-1 min-w-[260px]" style={{ color: 'var(--text-dim)' }}>
          Órdenes de examen que se envían a una IPS para las personas que la empresa va a contratar o ya tiene vinculadas. Cada una sale en PDF con su número.
        </p>
        {puede('sst.salud.ordenes.crear') && <button onClick={() => setNueva(true)} className="terra-btn px-3 py-2 text-xs">
          <Plus size={14} /> Nueva orden
        </button>}
      </div>

      {aviso && (
        <div className="flex items-center justify-between gap-3 rounded-lg px-4 py-2 mb-4 text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)}><X size={14} /></button>
        </div>
      )}

      {recien && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-2 mb-4 text-xs"
          style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.4)', color: 'var(--text)' }}>
          <span>Orden {numeroOrden(recien.numero)} guardada para {recien.prestador}.</span>
          <a href={`/api/salud/ordenes/pdf?id=${recien.id}`} download className="font-semibold underline">Bajar la orden en PDF</a>
        </div>
      )}

      <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <table className="w-full text-xs">
          <thead>
            <tr style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
              {['N°', 'Fecha', 'IPS', 'Tipo de examen', 'Cargo', 'Personas', 'Exámenes', ''].map(h => (
                <th key={h} className="text-left font-semibold px-3 py-3 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...(ordenes ?? [])].sort((a, b) => (a.cargo ?? '\uffff').localeCompare(b.cargo ?? '\uffff', 'es')
              || a.prestador.localeCompare(b.prestador, 'es') || a.numero - b.numero).map(o => (
              <tr key={o.id} style={{ borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                <td className="px-3 py-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text)' }}>{numeroOrden(o.numero)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{fmtFecha(o.fecha)}</td>
                <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{o.prestador}</td>
                <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{TIPOS_EXAMEN.find(t => t.id === o.tipo)?.label ?? o.tipo}</td>
                <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{o.cargo ?? '—'}</td>
                <td className="px-3 py-2.5 max-w-xs" style={{ color: 'var(--text-dim)' }}>
                  <p className="font-semibold">{o.personas.length}</p>
                  <p className="line-clamp-2">{o.personas.map(p => p.nombre).join(', ')}</p>
                </td>
                <td className="px-3 py-2.5 max-w-xs" style={{ color: 'var(--text-dim)' }}>{o.examenes.join(' · ')}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <a href={`/api/salud/ordenes/pdf?id=${o.id}`} download className="px-2 py-1 rounded-md font-semibold inline-flex items-center gap-1"
                      style={{ border: '1px solid var(--border)', color: 'var(--text)' }}><Download size={11} /> PDF</a>
                    {puede('sst.salud.ordenes.eliminar') && <button type="button" title="Eliminar la orden" onClick={() => eliminar(o)}
                      className="px-2 py-1 rounded-md font-semibold inline-flex items-center gap-1"
                      style={{ border: '1px solid rgba(239,68,68,0.4)', color: '#EF4444' }}><Trash2 size={11} /> Eliminar</button>}
                  </div>
                </td>
              </tr>
            ))}
            {ordenes && ordenes.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>Todavía no hay órdenes.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {nueva && (
        <ModalOrden datos={datos} catalogo={catalogo}
          onCerrar={() => setNueva(false)}
          onGuardado={o => { setNueva(false); setRecien(o); cargar() }} />
      )}
    </div>
  )
}

function ModalOrden({ datos, catalogo, onCerrar, onGuardado }: {
  datos: Datos; catalogo: CargoRow[]; onCerrar: () => void; onGuardado: (o: Orden) => void
}) {
  const [tipo, setTipo] = useState('ingreso')
  const [cargoId, setCargoId] = useState('')
  const [prestador, setPrestador] = useState('')
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set())
  const [otros, setOtros] = useState('')
  const [personas, setPersonas] = useState<PersonaOrden[]>([])
  const [externa, setExterna] = useState({ nombre: '', cedula: '', cargo: '' })
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargos = catalogo.filter(c => c.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const ipsActivas = datos.prestadores.filter(p => p.activo)
  const cargoElegido = cargos.find(c => c.id === cargoId) ?? null
  const agregables = datos.trabajadores.filter(t => !personas.some(p => p.user_id === t.id))

  /** El profesiograma pone sus exámenes para el tipo y el cargo; después se pueden quitar o agregar. */
  function preseleccionar(tipoNuevo: string, cargoNuevo: CargoRow | null) {
    const bloque = BLOQUE_DE_TIPO_ORDEN[tipoNuevo]
    const lista = cargoNuevo && bloque ? cargoNuevo.examenes.filter(e => e.bloque === bloque).map(e => e.examen) : []
    setMarcados(new Set(lista))
  }

  function cambiarTipo(v: string) { setTipo(v); preseleccionar(v, cargoElegido) }
  function cambiarCargo(v: string) { setCargoId(v); preseleccionar(tipo, cargos.find(c => c.id === v) ?? null) }

  function alternar(id: string) {
    setMarcados(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  function agregarTrabajador(id: string) {
    const t = datos.trabajadores.find(x => x.id === id)
    if (t) setPersonas(prev => [...prev, { user_id: t.id, nombre: t.name, cedula: t.cedula, cargo: t.cargo }])
  }

  function agregarExterna() {
    const nombre = externa.nombre.trim()
    if (!nombre) { setError('Escriba el nombre de la persona externa'); return }
    setError(null)
    setPersonas(prev => [...prev, { nombre, cedula: externa.cedula.trim() || null, cargo: externa.cargo.trim() || null }])
    setExterna({ nombre: '', cedula: '', cargo: '' })
  }

  function quitar(i: number) { setPersonas(prev => prev.filter((_, j) => j !== i)) }

  async function guardar() {
    setError(null)
    if (!prestador) { setError('Escoja la IPS a la que se envía la orden'); return }
    if (personas.length === 0) { setError('Agregue al menos una persona'); return }
    if (marcados.size === 0 && !otros.trim()) { setError('Escoja al menos un examen'); return }
    setGuardando(true)
    const r = await pedir('POST', '/api/salud/ordenes', {
      tipo, cargo: cargoElegido?.nombre ?? null, prestador,
      examenes: [...marcados],
      otros: otros.split('\n').map(x => x.trim()).filter(Boolean),
      personas: personas.map(p => p.user_id ? { user_id: p.user_id } : { nombre: p.nombre, cedula: p.cedula, cargo: p.cargo }),
      notas: notas.trim() || null,
    })
    setGuardando(false)
    if (!r.ok) { setError(r.error ?? 'No se pudo guardar la orden'); return }
    onGuardado(r.data.orden)
  }

  return (
    <Dialogo titulo="Nueva orden de examen para una IPS" ancho="max-w-2xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
        <Campo etiqueta="Tipo de examen">
          <select value={tipo} onChange={e => cambiarTipo(e.target.value)} className={CAMPO_ORDEN}>
            {TIPOS_EXAMEN.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Cargo" ayuda="Al escogerlo, se marcan los exámenes que el profesiograma pone para ese cargo.">
          <select value={cargoId} onChange={e => cambiarCargo(e.target.value)} className={CAMPO_ORDEN}>
            <option value="">Sin cargo específico</option>
            {cargos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Campo>
      </div>

      <Campo etiqueta="IPS a la que se envía">
        {ipsActivas.length === 0 ? (
          <span className="block text-xs" style={{ color: '#EF4444' }}>No hay IPS activas. Regístrela primero en la pestaña IPS.</span>
        ) : (
          <select value={prestador} onChange={e => setPrestador(e.target.value)} className={CAMPO_ORDEN}>
            <option value="">Escoja la IPS…</option>
            {ipsActivas.map(p => <option key={p.id} value={p.nombre}>{p.nombre}</option>)}
          </select>
        )}
      </Campo>

      <div className="mb-3">
        <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim)' }}>Exámenes</span>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
          {EXAMENES_CARGO.map(e => (
            <label key={e.id} className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text)' }}>
              <input type="checkbox" checked={marcados.has(e.id)} onChange={() => alternar(e.id)} />
              {e.label}
            </label>
          ))}
        </div>
      </div>
      <Campo etiqueta="Otros exámenes" ayuda="Uno por línea, para lo que no está en la lista de arriba.">
        <textarea rows={2} value={otros} onChange={e => setOtros(e.target.value)} className={CAMPO_ORDEN} />
      </Campo>

      <div className="mb-3 rounded-xl p-3" style={{ border: '1px solid var(--border)' }}>
        <span className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-dim)' }}>Personas</span>
        <Campo etiqueta="Trabajador de la empresa">
          <select value="" onChange={e => agregarTrabajador(e.target.value)} className={CAMPO_ORDEN}>
            <option value="">Agregar un trabajador de la lista…</option>
            {agregables.map(t => <option key={t.id} value={t.id}>{t.name}{t.cargo ? ` · ${t.cargo}` : ''}</option>)}
          </select>
        </Campo>
        <p className="text-[11px] mb-1" style={{ color: 'var(--text-faint)' }}>O una persona que todavía no es trabajador de la empresa:</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input type="text" placeholder="Nombre y apellidos" value={externa.nombre} maxLength={120}
            onChange={e => setExterna({ ...externa, nombre: e.target.value })} className={CAMPO_ORDEN} />
          <input type="text" placeholder="Cédula" value={externa.cedula} maxLength={20}
            onChange={e => setExterna({ ...externa, cedula: e.target.value })} className={CAMPO_ORDEN} />
          <input type="text" placeholder="Cargo a desempeñar" value={externa.cargo} maxLength={120}
            onChange={e => setExterna({ ...externa, cargo: e.target.value })} className={CAMPO_ORDEN} />
        </div>
        <button type="button" onClick={agregarExterna} className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold"
          style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>+ Agregar persona externa</button>

        {personas.length > 0 && (
          <ul className="mt-3 space-y-1">
            {personas.map((p, i) => (
              <li key={`${p.user_id ?? p.nombre}-${i}`} className="flex items-center gap-2 text-xs" style={{ color: 'var(--text)' }}>
                <span className="flex-1">
                  {p.nombre}{p.cedula ? ` · CC ${p.cedula}` : ''}{p.cargo ? ` · ${p.cargo}` : ''}
                  {!p.user_id && <em style={{ color: 'var(--text-faint)' }}> (externa)</em>}
                </span>
                <button type="button" onClick={() => quitar(i)} title="Quitar" style={{ color: '#EF4444' }}><X size={13} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Campo etiqueta="Observaciones (opcional)">
        <textarea rows={2} value={notas} maxLength={500} onChange={e => setNotas(e.target.value)} className={CAMPO_ORDEN} />
      </Campo>

      {error && <p className="text-xs mt-2" style={{ color: '#EF4444' }}>{error}</p>}
      <Botones onCancelar={onCerrar} onGuardar={guardar} guardando={guardando} etiqueta="Guardar orden" />
    </Dialogo>
  )
}

/** Valor de los filtros que significa «sin dato registrado». */
const SIN_VALOR = '__sin__'

/** El cargo del examen; si no tiene, el de la persona. */
function cargoDe(f: { examen: Examen; trabajador: Trabajador }): string {
  return f.examen.cargo ?? f.trabajador.cargo ?? ''
}

/** Si el valor del examen cumple lo elegido en un filtro. */
function coincide(valor: string | null | undefined, elegido: string): boolean {
  return elegido === SIN_VALOR ? !valor : (valor ?? '') === elegido
}

/** Valores distintos y no vacíos, ordenados, para llenar un desplegable. */
function valoresUnicos(valores: (string | null | undefined)[]): string[] {
  return [...new Set(valores.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'es'))
}

export default function MatrizExamenesMedicosPage() {
  const { puede } = useRol()
  const [datos, setDatos] = useState<Datos | null>(null)
  const [catalogo, setCatalogo] = useState<CargoRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [pestana, setPestana] = useState<Pestana>('matriz')
  const [busqueda, setBusqueda] = useState('')
  const [area, setArea] = useState('todas')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [historico, setHistorico] = useState(false)
  const [cargoF, setCargoF] = useState('')
  const [tipoF, setTipoF] = useState('')
  const [conceptoF, setConceptoF] = useState('')
  const [accionF, setAccionF] = useState('')
  const [ipsF, setIpsF] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [ventana, setVentana] = useState<Ventana | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [resultado, setResultado] = useState<ResultadoSubida | null>(null)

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
    const rc = await fetch('/api/salud/cargos')
    if (rc.ok) setCatalogo((await rc.json()).cargos ?? [])
    setError(null)
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const nombreDe = useMemo(() => {
    const m = new Map((datos?.trabajadores ?? []).map(t => [t.id, t.name]))
    return (id: string) => m.get(id) ?? 'Trabajador retirado'
  }, [datos])

  const hoy = hoyBogota()

  /** Cuántos meses le toca según su cargo del profesiograma; sin cargo, la regla por defecto. */
  const mesesDe = (userId: string): number => {
    const cargoId = datos?.trabajadores.find(t => t.id === userId)?.cargo_id
    return catalogo.find(c => c.id === cargoId)?.periodicidad_meses ?? 12
  }

  /** Los exámenes realizados, con su próximo examen y su alerta. */
  const examenesRealizados = useMemo(() => {
    if (!datos) return []
    const activos = new Set(datos.trabajadores.map(t => t.id))
    // Un examen que ya tiene otro del mismo tipo encima no se cuenta como vencido.
    const reemplazos = reemplazosDeExamenes(datos.examenes)
    return datos.examenes
      .filter(e => e.estado === 'realizado' && e.fecha_realizado && activos.has(e.user_id))
      .map(e => {
        const prox = proximoExamen(e.fecha_realizado, e.vence, mesesDe(e.user_id))
        return { examen: e, prox, alerta: alertaExamen(prox, hoy, reemplazos.get(e.id) ?? null) as Alerta }
      })
  }, [datos, hoy, catalogo])

  /** Último examen de cada persona: lo que vale hoy. */
  const ultimoPorPersona = useMemo(() => {
    const m = new Map<string, (typeof examenesRealizados)[number]>()
    for (const f of [...examenesRealizados].sort((a, b) => (b.examen.fecha_realizado ?? '').localeCompare(a.examen.fecha_realizado ?? ''))) {
      if (!m.has(f.examen.user_id)) m.set(f.examen.user_id, f)
    }
    return m
  }, [examenesRealizados])

  /** Las filas que se ven: un examen por fila, histórico o solo el último. */
  const filas = useMemo(() => {
    if (!datos) return []
    const base = historico ? examenesRealizados : [...ultimoPorPersona.values()]
    const trabajador = new Map(datos.trabajadores.map(t => [t.id, t]))
    return base
      .map(f => ({ ...f, trabajador: trabajador.get(f.examen.user_id)! }))
      .filter(f => f.trabajador)
      .sort((a, b) => a.trabajador.name.localeCompare(b.trabajador.name, 'es')
        || (a.examen.fecha_realizado ?? '').localeCompare(b.examen.fecha_realizado ?? ''))
  }, [datos, historico, examenesRealizados, ultimoPorPersona])

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return filas.filter(f => {
      if (filtro !== 'todos' && f.alerta.nivel !== filtro) return false
      if (area !== 'todas' && f.trabajador.area !== area) return false
      if (q && !(`${f.trabajador.name} ${f.trabajador.cedula ?? ''}`.toLowerCase().includes(q))) return false
      if (cargoF && !coincide(cargoDe(f), cargoF)) return false
      if (tipoF && f.examen.tipo !== tipoF) return false
      if (conceptoF && !coincide(f.examen.concepto, conceptoF)) return false
      if (accionF && !coincide(f.examen.accion, accionF)) return false
      if (ipsF && !coincide(f.examen.prestador, ipsF)) return false
      if (desde && (f.examen.fecha_realizado ?? '') < desde) return false
      if (hasta && (f.examen.fecha_realizado ?? '') > hasta) return false
      return true
    })
  }, [filas, filtro, area, busqueda, cargoF, tipoF, conceptoF, accionF, ipsF, desde, hasta])

  const opcionesCargo = useMemo(() => valoresUnicos(filas.map(cargoDe)), [filas])
  const opcionesAccion = useMemo(() => valoresUnicos(filas.map(f => f.examen.accion)), [filas])
  const opcionesIps = useMemo(() => valoresUnicos(filas.map(f => f.examen.prestador)), [filas])

  const hayFiltros = !!(busqueda || area !== 'todas' || filtro !== 'todos' || cargoF || tipoF || conceptoF || accionF || ipsF || desde || hasta)

  function limpiarFiltros() {
    setBusqueda(''); setArea('todas'); setFiltro('todos'); setCargoF(''); setTipoF('')
    setConceptoF(''); setAccionF(''); setIpsF(''); setDesde(''); setHasta('')
  }

  const areas = useMemo(() => {
    const s = new Set((datos?.trabajadores ?? []).map(t => t.area).filter(Boolean) as string[])
    return [...s].sort((a, b) => a.localeCompare(b, 'es'))
  }, [datos])

  const sinExamen = useMemo(() => {
    if (!datos) return []
    return datos.trabajadores.filter(t => !ultimoPorPersona.has(t.id))
  }, [datos, ultimoPorPersona])

  const conteo = useMemo(() => {
    const ultimos = [...ultimoPorPersona.values()]
    return {
      total: datos?.trabajadores.length ?? 0,
      vigente: ultimos.filter(f => f.alerta.nivel === 'vigente').length,
      porProgramar: ultimos.filter(f => f.alerta.nivel === 'programar' || f.alerta.nivel === 'proximo').length,
      vencido: ultimos.filter(f => f.alerta.nivel === 'vencido').length,
      sinExamen: sinExamen.length,
      porFirmar: datos?.recomendaciones.filter(r => r.estado === 'por_firmar').length ?? 0,
      citasProgramadas: datos?.citas.filter(c => c.estado === 'programada').length ?? 0,
    }
  }, [ultimoPorPersona, datos, sinExamen])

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

  /** La carta de la recomendación es el formato AVC-FR45 de su examen. */
  async function descargarCarta(examenId: string) {
    const err = await bajarFR45(examenId)
    if (err) setAviso(err)
  }

  async function descargarFormato(e: Examen) {
    const err = await bajarFR45(e.id)
    if (err) setAviso(err)
  }

  async function subirMatriz(archivo: File) {
    setSubiendo(true)
    const fd = new FormData()
    fd.append('archivo', archivo)
    const r = await fetch('/api/salud/matriz', { method: 'POST', body: fd })
    const d = await r.json().catch(() => ({}))
    setSubiendo(false)
    if (!r.ok) { setAviso(d?.error ?? 'No se pudo subir la matriz'); return }
    setResultado(d)
    cargar()
  }

  if (datos?.consulta) {
    return <VistaConsultaCargos catalogo={catalogo} personas={datos.trabajadores} />
  }

  if (cargando) {
    return <div className="p-6 flex justify-center py-24"><Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} /></div>
  }
  if (error || !datos) {
    return <div className="p-6"><p className="text-sm" style={{ color: 'var(--text-dim)' }}>{error ?? 'Sin datos'}</p></div>
  }

  const tarjetas = [
    { etiqueta: 'Trabajadores', valor: conteo.total, color: 'var(--text)' },
    { etiqueta: 'Vigentes', valor: conteo.vigente, color: COLOR_ALERTA.vigente },
    { etiqueta: 'Por programar (60 días)', valor: conteo.porProgramar, color: COLOR_ALERTA.programar },
    { etiqueta: 'Vencidos', valor: conteo.vencido, color: COLOR_ALERTA.vencido },
    { etiqueta: 'Sin examen', valor: conteo.sinExamen, color: '#64748B' },
    { etiqueta: 'Recomendaciones por firmar', valor: conteo.porFirmar, color: ESTADOS_RECOMENDACION.por_firmar.color },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}>
          <HeartPulse size={20} style={{ color: '#EF4444' }} />
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Matriz de exámenes médicos</h1>
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            Una fila por examen, con sus recomendaciones y su seguimiento. Se baja en Excel y se sube de vuelta.
          </p>
        </div>
        <a href="/api/salud/matriz" download className="px-3 py-2 text-xs rounded-lg font-semibold flex items-center gap-1"
          style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
          <Download size={14} /> Bajar matriz (Excel)
        </a>
        {puede('sst.salud.matriz.importar') && <label className={`px-3 py-2 text-xs rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${subiendo ? 'opacity-60 pointer-events-none' : ''}`}
          style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
          {subiendo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Subir matriz (Excel)
          <input type="file" accept=".xlsx" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) subirMatriz(f); e.target.value = '' }} />
        </label>}
        {puede('sst.salud.examen.crear') && <button onClick={() => setVentana({ tipo: 'examen' })} className="terra-btn px-3 py-2 text-xs">
          <Plus size={14} /> Registrar examen
        </button>}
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
          ['obligaciones', 'Obligaciones por cargo'],
          ['profesiograma', 'Profesiograma'],
          ['recomendaciones', `Recomendaciones para firma (${datos.recomendaciones.length})`],
          ['citas', `Citas de los trabajadores (${datos.citas.length})`],
          ['ordenes', 'Órdenes a IPS'],
          ['ips', `IPS (${datos.prestadores.filter(p => p.activo).length})`],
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
            <select value={area} onChange={e => setArea(e.target.value)} className="terra-input py-2 text-sm" style={{ minWidth: 180 }}>
              <option value="todas">Todas las áreas</option>
              {areas.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {FILTROS.map(f => (
                <button key={f.id} onClick={() => setFiltro(f.id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
                  style={{ background: filtro === f.id ? 'var(--primary)' : 'transparent', color: filtro === f.id ? '#fff' : 'var(--text-dim)' }}>
                  {f.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-dim)' }}>
              <input type="checkbox" checked={historico} onChange={e => setHistorico(e.target.checked)} />
              Ver el histórico completo
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-3 mb-4">
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)', minWidth: 170 }}>
              Cargo
              <select value={cargoF} onChange={e => setCargoF(e.target.value)} className="terra-input py-2 text-sm">
                <option value="">Todos los cargos</option>
                <option value={SIN_VALOR}>Sin cargo</option>
                {opcionesCargo.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)', minWidth: 160 }}>
              Tipo de examen
              <select value={tipoF} onChange={e => setTipoF(e.target.value)} className="terra-input py-2 text-sm">
                <option value="">Todos los tipos</option>
                {TIPOS_EXAMEN.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)', minWidth: 170 }}>
              Concepto
              <select value={conceptoF} onChange={e => setConceptoF(e.target.value)} className="terra-input py-2 text-sm">
                <option value="">Todos los conceptos</option>
                <option value={SIN_VALOR}>Sin concepto</option>
                {CONCEPTOS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)', minWidth: 200 }}>
              Acción
              <select value={accionF} onChange={e => setAccionF(e.target.value)} className="terra-input py-2 text-sm">
                <option value="">Todas las acciones</option>
                <option value={SIN_VALOR}>Sin acción registrada</option>
                {opcionesAccion.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)', minWidth: 170 }}>
              IPS
              <select value={ipsF} onChange={e => setIpsF(e.target.value)} className="terra-input py-2 text-sm">
                <option value="">Todas las IPS</option>
                <option value={SIN_VALOR}>Sin IPS</option>
                {opcionesIps.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
              Examen desde
              <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="terra-input py-2 text-sm" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
              Examen hasta
              <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="terra-input py-2 text-sm" />
            </label>
            {hayFiltros && (
              <button onClick={limpiarFiltros} className="px-3 py-2 text-xs rounded-lg font-semibold"
                style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                Limpiar filtros
              </button>
            )}
            <span className="ml-auto text-xs" style={{ color: 'var(--text-dim)' }}>
              Mostrando {filasFiltradas.length} de {filas.length}
            </span>
          </div>

          <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <table className="w-full text-xs">
              <thead>
                <tr style={{ background: '#1B3D2A', color: '#fff' }}>
                  {['N°', 'Fecha de examen', 'Nombres y apellidos', 'Cédula', 'Cargo', 'Tipo de examen', 'Próximo examen',
                    'Estado en días', 'Alerta', 'Recomendaciones', 'Acción', 'Seguimiento', ''].map(h => (
                    <th key={h} className="text-left font-bold px-3 py-2.5 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasFiltradas.map((f, i) => {
                  const tipo = TIPOS_EXAMEN.find(t => t.id === f.examen.tipo)
                  const etiquetaTipo = f.examen.tipo === 'otro' ? (f.examen.nombre || 'Otro') : (tipo?.label ?? f.examen.tipo)
                  return (
                    <tr key={f.examen.id} style={{ borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-faint)' }}>{i + 1}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{dmy(f.examen.fecha_realizado)}</td>
                      <td className="px-3 py-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text)' }}>{f.trabajador.name}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{f.trabajador.cedula ?? '—'}</td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)' }}>{f.examen.cargo ?? f.trabajador.cargo ?? '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{etiquetaTipo}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{dmy(f.prox)}</td>
                      <td className="px-3 py-2.5 text-right" style={{ color: 'var(--text-dim)' }}>{f.alerta.dias ?? ''}</td>
                      <td className="px-3 py-2.5 font-semibold" style={{ color: COLOR_ALERTA[f.alerta.nivel], minWidth: 200 }}>{f.alerta.texto}</td>
                      <td className="px-3 py-2.5 whitespace-pre-line" style={{ color: 'var(--text-dim)', minWidth: 260, maxWidth: 360 }}>{f.examen.recomendaciones ?? ''}</td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-dim)', minWidth: 140 }}>{f.examen.accion ?? ''}</td>
                      <td className="px-3 py-2.5 whitespace-pre-line" style={{ color: 'var(--text-dim)', minWidth: 200 }}>{f.examen.seguimiento ?? ''}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {puede('sst.salud.ver') && f.examen.recomendaciones?.trim() && <button onClick={() => descargarFormato(f.examen)} className="p-1" title="Bajar formato AVC-FR45 (PDF)"><FileText size={13} /></button>}
                        {puede('sst.salud.examen.editar') && <button onClick={() => setVentana({ tipo: 'examen', examen: f.examen })} className="p-1" title="Editar"><Pencil size={13} /></button>}
                      </td>
                    </tr>
                  )
                })}
                {filasFiltradas.length === 0 && (
                  <tr><td colSpan={13} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>No hay exámenes con ese filtro.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {sinExamen.length > 0 && puede('sst.salud.examen.crear') && (
            <details className="mt-4 rounded-xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <summary className="text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-dim)' }}>
                {sinExamen.length} trabajador(es) activo(s) sin examen registrado
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                {sinExamen.map(t => (
                  puede('sst.salud.examen.crear') && <button key={t.id} onClick={() => setVentana({ tipo: 'examen', userId: t.id })}
                    className="px-2 py-1 rounded-md text-xs" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
                    + {t.name}
                  </button>
                ))}
              </div>
            </details>
          )}
        </>
      )}

      {pestana === 'obligaciones' && (
        <PanelObligaciones datos={datos} catalogo={catalogo} hoy={hoy} />
      )}

      {pestana === 'ordenes' && (
        <PanelOrdenes datos={datos} catalogo={catalogo} />
      )}

      {pestana === 'ips' && (
        <PanelIps prestadores={datos.prestadores} onCambio={cargar} />
      )}

      {pestana === 'profesiograma' && (
        <PanelProfesiograma datos={datos} catalogo={catalogo} onCambio={cargar} />
      )}

      {pestana === 'recomendaciones' && (
        <div className="rounded-xl overflow-x-auto" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <div className="flex justify-end p-3">
            {puede('sst.salud.recomendacion.crear') && <button onClick={() => setVentana({ tipo: 'recomendacion' })}
              className="px-3 py-2 text-xs rounded-lg font-semibold flex items-center gap-1"
              style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>
              <FileCheck2 size={14} /> Nueva recomendación
            </button>}
          </div>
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
                          {puede('sst.salud.recomendacion.publicar') && <button onClick={() => publicar(r)} className="px-2 py-1 rounded-md font-semibold mr-1 inline-flex items-center gap-1"
                            style={{ border: '1px solid var(--border)', color: 'var(--text)' }}><Send size={11} /> Publicar</button>}
                          {puede('sst.salud.recomendacion.editar') && <button onClick={() => setVentana({ tipo: 'recomendacion', recomendacion: r })} className="p-1" title="Editar"><Pencil size={13} /></button>}
                          {puede('sst.salud.recomendacion.eliminar') && <button onClick={() => eliminarRecomendacion(r)} className="p-1" title="Eliminar" style={{ color: '#EF4444' }}><Trash2 size={13} /></button>}
                        </>
                      )}
                      {r.examen_id && puede('sst.salud.ver') && (
                        <button onClick={() => descargarCarta(r.examen_id as string)} className="p-1 mr-1" title="Bajar carta de resultados (AVC-FR45, PDF)"><FileText size={13} /></button>
                      )}
                      {r.estado === 'por_firmar' && (
                        <>
                          {puede('sst.salud.recomendacion.editar') && <button onClick={() => setVentana({ tipo: 'recomendacion', recomendacion: r })} className="p-1" title="Editar"><Pencil size={13} /></button>}
                          {puede('sst.salud.recomendacion.seguimiento') && <button onClick={() => setVentana({ tipo: 'seguimiento', recomendacion: r })}
                            className="px-2 py-1 rounded-md font-semibold ml-1" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Seguimiento</button>}
                        </>
                      )}
                      {(r.estado === 'firmada' || r.estado === 'cumplida' || r.estado === 'no_aplica' || r.estado === 'divulgada') && (
                        puede('sst.salud.recomendacion.seguimiento') && <button onClick={() => setVentana({ tipo: 'seguimiento', recomendacion: r })}
                          className="px-2 py-1 rounded-md font-semibold" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Seguimiento</button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {datos.recomendaciones.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-8 text-center" style={{ color: 'var(--text-dim)' }}>Todavía no hay recomendaciones para firma.</td></tr>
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
                    <select value={c.estado} disabled={!puede('sst.salud.cita.editar')} onChange={e => cambiarCita(c.id, e.target.value)} className="terra-input py-1 text-xs">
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

      {resultado && (
        <Dialogo titulo="Matriz cargada">
          <p className="text-sm mb-3" style={{ color: 'var(--text)' }}>
            Leí {resultado.leidas} fila(s): {resultado.creados} examen(es) nuevo(s) y {resultado.actualizados} actualizado(s).
          </p>
          {resultado.omitidos.length > 0 ? (
            <>
              <p className="text-xs mb-2" style={{ color: '#D97706' }}>
                {resultado.omitidos.length} fila(s) no se cargaron. Corríjalas en el Excel y vuelva a subir el archivo:
              </p>
              <div className="rounded-lg overflow-x-auto max-h-64" style={{ border: '1px solid var(--border)' }}>
                <table className="w-full text-xs">
                  <tbody>
                    {resultado.omitidos.map((o, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td className="px-3 py-2 whitespace-nowrap" style={{ color: 'var(--text-faint)' }}>Fila {o.fila}</td>
                        <td className="px-3 py-2" style={{ color: 'var(--text-dim)' }}>{o.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-xs" style={{ color: '#059669' }}>Todas las filas quedaron cargadas.</p>
          )}
          <div className="flex justify-end mt-5">
            <button onClick={() => setResultado(null)} className="terra-btn px-4 py-2 text-sm">Cerrar</button>
          </div>
        </Dialogo>
      )}

      {ventana?.tipo === 'examen' && (
        <ModalExamen trabajadores={datos.trabajadores} prestadores={datos.prestadores} examen={ventana.examen} userId={ventana.userId}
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
