'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ArrowLeft, Download, FileText, Loader2, Lock, Pencil, Search } from 'lucide-react'
import { tienePermiso } from '@/lib/permisos'
import {
  ETIQUETA_NIVEL, ETIQUETA_RESULTADO, calcularResultados, puntajeDe,
  type CriterioCatalogo, type Nivel, type Resultado, type ResultadosEvaluacion,
} from '@/lib/autoevaluacion'
import { Modal, CamposDatos, CLASES_CAMPO, ESTILO_CAMPO, type DatosEvaluacion } from '@/components/autoevaluacion/Dialogos'
import FichaCriterio from '@/components/autoevaluacion/FichaCriterio'
import {
  BarrasObtenidoMaximo, COLOR_NIVEL, COLORES_RESULTADO, DistribucionBarra,
} from '@/components/autoevaluacion/Graficos'

interface Respuesta {
  codigo: string
  resultado: Resultado | null
  justificacion?: string | null
  observaciones?: string | null
  evidencias?: any[] | null
  plan_accion?: string | null
  plan_responsable?: string | null
  plan_fecha?: string | null
  plan_observaciones?: string | null
}

interface Evaluacion {
  id: string
  titulo: string
  tipo: 'anual' | 'seguimiento'
  periodo: string
  fecha: string
  estado: 'borrador' | 'cerrada'
  puntaje: number | null
  nivel: Nivel | null
  cerrada_at: string | null
  cerrada_por: string | null
  realizado_por: string | null
  cargo: string | null
  asesorado_por: string | null
  cargo_asesor: string | null
  ciudad: string | null
  departamento: string | null
  sector: string | null
  clase_riesgo: number | null
  trabajadores_directos: number | null
  trabajadores_indirectos: number | null
}

interface Detalle {
  evaluacion: Evaluacion
  criterios: CriterioCatalogo[]
  respuestas: Respuesta[]
  resultados: ResultadosEvaluacion
  base: { id: string; titulo: string; periodo: string; puntaje: number | null; nivel: Nivel | null } | null
}

type Pestana = 'criterios' | 'resultados' | 'planes'

const VALORACION_ETIQUETA: Record<Resultado | 'pendiente', string> = {
  ...ETIQUETA_RESULTADO,
  pendiente: 'Pendiente',
}

function PastillaResultado({ r }: { r: Resultado | null }) {
  const clave = r ?? 'pendiente'
  const color = r ? COLORES_RESULTADO[r] : COLORES_RESULTADO.pendiente
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap" style={{ background: `${color}22`, color }}>
      {VALORACION_ETIQUETA[clave]}
    </span>
  )
}

function ChipPestana({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="px-3.5 py-2 rounded-lg text-xs font-bold"
      style={activa ? { background: '#0EA5E9', color: '#fff' } : { color: 'var(--text-dim)' }}>
      {children}
    </button>
  )
}

export default function AutoevaluacionDetallePage() {
  const params = useParams<{ id: string }>()
  const id = params.id
  const { data: session } = useSession()
  const rol = (session?.user as any)?.role ?? ''
  const permisos = (session?.user as any)?.permissions ?? null
  const puedeEditar = tienePermiso(rol, permisos, 'autoevaluacion.editar')
  const puedeCerrar = tienePermiso(rol, permisos, 'autoevaluacion.cerrar')

  const [detalle, setDetalle] = useState<Detalle | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pestana, setPestana] = useState<Pestana>('criterios')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [editandoDatos, setEditandoDatos] = useState(false)
  const [confirmandoCierre, setConfirmandoCierre] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  // Filtros de la tabla y de la lista de criterios.
  const [busca, setBusca] = useState('')
  const [fCiclo, setFCiclo] = useState('')
  const [fEstandar, setFEstandar] = useState('')
  const [fValoracion, setFValoracion] = useState('')

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/autoevaluacion/${id}`, { cache: 'no-store' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo cargar la autoevaluación'); return }
      setError(null)
      setDetalle(d)
    } finally {
      setCargando(false)
    }
  }, [id])

  useEffect(() => { cargar() }, [cargar])

  const respuestaDe = useMemo(() => {
    const m = new Map<string, Respuesta>()
    for (const r of detalle?.respuestas ?? []) m.set(r.codigo, r)
    return m
  }, [detalle])

  const criterios = detalle?.criterios ?? []
  const cerrada = detalle?.evaluacion.estado === 'cerrada'
  const resultados = detalle?.resultados
  const ciclos = useMemo(() => [...new Map(criterios.map(c => [c.ciclo_orden, c.ciclo])).entries()].sort((a, b) => a[0] - b[0]), [criterios])
  const estandares = useMemo(() => [...new Map(criterios.map(c => [c.estandar_orden, c.estandar])).entries()].sort((a, b) => a[0] - b[0]), [criterios])

  const filasTabla = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return criterios
      .filter(c => !fCiclo || String(c.ciclo_orden) === fCiclo)
      .filter(c => !fEstandar || String(c.estandar_orden) === fEstandar)
      .filter(c => {
        if (!fValoracion) return true
        const r = respuestaDe.get(c.codigo)?.resultado ?? null
        return fValoracion === 'pendiente' ? r === null : r === fValoracion
      })
      .filter(c => !q || `${c.codigo} ${c.item} ${c.estandar}`.toLowerCase().includes(q))
  }, [criterios, respuestaDe, busca, fCiclo, fEstandar, fValoracion])

  const indiceAbierto = abierto ? criterios.findIndex(c => c.codigo === abierto) : -1
  const criterioAbierto = indiceAbierto >= 0 ? criterios[indiceAbierto] : null

  const guardarDatos = async (datos: DatosEvaluacion) => {
    const r = await fetch(`/api/autoevaluacion/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...datos,
        clase_riesgo: datos.clase_riesgo || null,
        trabajadores_directos: datos.trabajadores_directos || null,
        trabajadores_indirectos: datos.trabajadores_indirectos || null,
      }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return d.error ?? 'No se pudo guardar'
    setEditandoDatos(false)
    await cargar()
    return null
  }

  const cerrar = async () => {
    setCerrando(true); setErrorAccion(null)
    try {
      const r = await fetch(`/api/autoevaluacion/${id}/cerrar`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setErrorAccion(d.error ?? 'No se pudo cerrar'); return }
      setConfirmandoCierre(false)
      await cargar()
    } finally {
      setCerrando(false)
    }
  }

  /** El informe completo en PDF, con la marca de AgroSafe. */
  const exportarPdf = async () => {
    if (!detalle) return
    const { exportarAutoevaluacionPDF } = await import('@/lib/autoevaluacion-pdf')
    await exportarAutoevaluacionPDF({
      evaluacion: detalle.evaluacion,
      criterios: detalle.criterios,
      respuestas: detalle.respuestas,
      resultados: detalle.resultados,
    })
  }

  const exportarCsv = () => {
    const escapar = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const encabezado = ['Numeral', 'Ciclo PHVA', 'Estándar', 'Ítem', 'Valoración', 'Valor máximo', 'Puntaje obtenido']
    const filas = filasTabla.map(c => {
      const r = respuestaDe.get(c.codigo)?.resultado ?? null
      const p = puntajeDe(c.valor, r)
      return [c.codigo, c.ciclo, c.estandar, c.item, VALORACION_ETIQUETA[r ?? 'pendiente'], c.valor, p ?? '']
    })
    const contenido = [encabezado, ...filas].map(f => f.map(escapar).join(',')).join('\r\n')
    const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `autoevaluacion-${(detalle?.evaluacion.titulo ?? 'sst').replace(/[^\w-]+/g, '_')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (cargando) {
    return <div className="p-6 flex items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}><Loader2 size={14} className="animate-spin" /> Cargando…</div>
  }
  if (error || !detalle || !resultados) {
    return (
      <div className="p-6 space-y-3">
        <Link href="/dashboard/gestion-sst/autoevaluacion" className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-dim)' }}>
          <ArrowLeft size={13} /> Volver a Autoevaluación
        </Link>
        <p className="text-sm font-semibold" style={{ color: '#EF4444' }}>{error ?? 'No se encontró la autoevaluación'}</p>
      </div>
    )
  }

  const ev = detalle.evaluacion
  const contestados = criterios.length - resultados.distribucion.pendiente
  const pctAvance = criterios.length ? Math.round((contestados / criterios.length) * 100) : 0
  const sinPlan = criterios.filter(c => {
    const r = respuestaDe.get(c.codigo)
    return r?.resultado === 'no_cumple' && !(r.plan_accion ?? '').trim()
  }).length
  const noCumplen = criterios.filter(c => respuestaDe.get(c.codigo)?.resultado === 'no_cumple')

  const datosIniciales: DatosEvaluacion = {
    tipo: ev.tipo, titulo: ev.titulo, periodo: ev.periodo, fecha: ev.fecha,
    realizado_por: ev.realizado_por ?? '', cargo: ev.cargo ?? '', asesorado_por: ev.asesorado_por ?? '',
    cargo_asesor: ev.cargo_asesor ?? '', ciudad: ev.ciudad ?? '', departamento: ev.departamento ?? '',
    sector: ev.sector ?? '', clase_riesgo: ev.clase_riesgo ? String(ev.clase_riesgo) : '',
    trabajadores_directos: ev.trabajadores_directos != null ? String(ev.trabajadores_directos) : '',
    trabajadores_indirectos: ev.trabajadores_indirectos != null ? String(ev.trabajadores_indirectos) : '',
    base_id: '',
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <Link href="/dashboard/gestion-sst/autoevaluacion" className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-dim)' }}>
        <ArrowLeft size={13} /> Volver a Autoevaluación
      </Link>

      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-black break-words" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>{ev.titulo}</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
            {ev.tipo === 'anual' ? 'Evaluación anual' : 'Seguimiento periódico'} · Periodo {ev.periodo}
            {ev.realizado_por ? ` · Realizado por ${ev.realizado_por}` : ''}
          </p>
          {detalle.base && (
            <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>
              Parte de: {detalle.base.titulo} ({detalle.base.periodo}){detalle.base.puntaje !== null ? ` · ${Number(detalle.base.puntaje).toLocaleString('es-CO', { maximumFractionDigits: 1 })} puntos` : ''}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {cerrada ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold" style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <Lock size={12} /> Cerrada{ev.cerrada_at ? ` el ${new Date(ev.cerrada_at).toLocaleDateString('es-CO')}` : ''}
            </span>
          ) : (
            <>
              {puedeEditar && (
                <button onClick={() => setEditandoDatos(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                  style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                  <Pencil size={12} /> Datos de la evaluación
                </button>
              )}
              {puedeCerrar && (
                <button onClick={() => { setErrorAccion(null); setConfirmandoCierre(true) }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white" style={{ background: '#10B981' }}>
                  Cerrar evaluación
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Avance y, cuando ya se puede, el resultado. */}
      <section className="rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-dim)' }}>
            <span>Criterios calificados</span>
            <strong style={{ color: 'var(--text)' }}>{contestados} de {criterios.length}</strong>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${pctAvance}%`, background: '#0EA5E9' }} />
          </div>
          {resultados.completa ? (
            <p className="text-xs mt-3" style={{ color: 'var(--text-dim)' }}>
              Todos los criterios están calificados. {cerrada ? 'El resultado quedó guardado al cerrar.' : 'Ya puede cerrar la evaluación para guardar el resultado.'}
            </p>
          ) : (
            <p className="text-xs mt-3" style={{ color: 'var(--text-dim)' }}>
              Quedan {resultados.pendientes} criterio(s) por calificar. Mientras haya pendientes no hay resultado definitivo.
            </p>
          )}
        </div>
        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
          {resultados.completa ? (
            <>
              <div className="text-3xl font-black" style={{ color: resultados.nivel ? COLOR_NIVEL[resultados.nivel] : 'var(--text)' }}>
                {resultados.total.toLocaleString('es-CO', { maximumFractionDigits: 2 })}
                <span className="text-sm font-bold" style={{ color: 'var(--text-faint)' }}> / {resultados.maximo}</span>
              </div>
              {resultados.nivel && <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: `${COLOR_NIVEL[resultados.nivel]}22`, color: COLOR_NIVEL[resultados.nivel] }}>{ETIQUETA_NIVEL[resultados.nivel]}</span>}
            </>
          ) : (
            <>
              <div className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>Resultado definitivo</div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: 'rgba(245,158,11,0.12)', color: '#F59E0B' }}>En curso</span>
            </>
          )}
        </div>
      </section>

      {errorAccion && <p className="text-xs font-semibold" style={{ color: '#EF4444' }}>{errorAccion}</p>}

      <div className="flex gap-1 p-1 rounded-xl w-fit flex-wrap" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <ChipPestana activa={pestana === 'criterios'} onClick={() => setPestana('criterios')}>Criterios</ChipPestana>
        <ChipPestana activa={pestana === 'resultados'} onClick={() => setPestana('resultados')}>Resultados</ChipPestana>
        <ChipPestana activa={pestana === 'planes'} onClick={() => setPestana('planes')}>
          Planes de acción{noCumplen.length ? ` (${noCumplen.length})` : ''}
        </ChipPestana>
      </div>

      {pestana === 'criterios' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div className="relative sm:col-span-2">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por numeral o nombre del ítem"
                className={`${CLASES_CAMPO} pl-8`} style={ESTILO_CAMPO} />
            </div>
            <select value={fCiclo} onChange={e => setFCiclo(e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
              <option value="">Todos los ciclos</option>
              {ciclos.map(([o, n]) => <option key={o} value={o}>{n}</option>)}
            </select>
            <select value={fValoracion} onChange={e => setFValoracion(e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
              <option value="">Cualquier valoración</option>
              <option value="cumple">Cumple totalmente</option>
              <option value="no_cumple">No cumple</option>
              <option value="no_aplica">No aplica</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </div>
          <select value={fEstandar} onChange={e => setFEstandar(e.target.value)} className={`${CLASES_CAMPO} sm:w-1/2`} style={ESTILO_CAMPO}>
            <option value="">Todos los estándares</option>
            {estandares.map(([o, n]) => <option key={o} value={o}>{n}</option>)}
          </select>

          {ciclos.map(([ordenCiclo, nombreCiclo]) => {
            const delCiclo = filasTabla.filter(c => c.ciclo_orden === ordenCiclo)
            if (!delCiclo.length) return null
            return (
              <div key={ordenCiclo} className="space-y-2">
                <h2 className="text-[11px] font-black uppercase tracking-wide" style={{ color: 'var(--text-dim)' }}>{nombreCiclo}</h2>
                {estandares.filter(([o]) => delCiclo.some(c => c.estandar_orden === o)).map(([ordenEst, nombreEst]) => {
                  const items = delCiclo.filter(c => c.estandar_orden === ordenEst)
                  const maximo = items.reduce((a, c) => a + c.valor, 0)
                  return (
                    <div key={ordenEst} className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs" style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                        <span className="font-bold" style={{ color: 'var(--text)' }}>{nombreEst}</span>
                        <span style={{ color: 'var(--text-faint)' }}>{items.length} criterio(s) · vale {maximo}</span>
                      </div>
                      <ul>
                        {items.map(c => {
                          const r = respuestaDe.get(c.codigo)?.resultado ?? null
                          return (
                            <li key={c.codigo}>
                              <button onClick={() => setAbierto(c.codigo)}
                                className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                                style={{ borderTop: '1px solid var(--border-subtle)' }}>
                                <span className="font-mono text-[11px] font-bold w-12 flex-shrink-0" style={{ color: 'var(--text-dim)' }}>{c.codigo}</span>
                                <span className="flex-1 min-w-0 text-xs break-words" style={{ color: 'var(--text)' }}>{c.item}</span>
                                <span className="text-[10px] font-bold flex-shrink-0" style={{ color: 'var(--text-faint)' }}>{c.valor} pts</span>
                                <span className="flex-shrink-0"><PastillaResultado r={r} /></span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
              </div>
            )
          })}
          {filasTabla.length === 0 && <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ningún criterio coincide con esos filtros.</p>}
        </section>
      )}

      {pestana === 'resultados' && (
        <section className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(['cumple', 'no_cumple', 'no_aplica', 'pendiente'] as const).map(k => (
              <div key={k} className="rounded-xl p-3.5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>{VALORACION_ETIQUETA[k]}</div>
                <div className="text-2xl font-black mt-1" style={{ color: COLORES_RESULTADO[k] }}>{resultados.distribucion[k]}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Distribución de cumplimiento</h2>
            <DistribucionBarra distribucion={resultados.distribucion} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Por ciclo PHVA</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Puntos obtenidos frente al máximo de cada ciclo.</p>
              <BarrasObtenidoMaximo datos={resultados.ciclos.map(c => ({ nombre: c.nombre, obtenido: c.obtenido, maximo: c.maximo }))} />
            </div>
            <div className="rounded-2xl p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Por estándar</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Puntos obtenidos frente al máximo de cada estándar.</p>
              <BarrasObtenidoMaximo datos={resultados.estandares.map(e => ({ nombre: e.nombre, obtenido: e.obtenido, maximo: e.maximo }))} />
            </div>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Tabla resumen</h2>
              <div className="flex items-center gap-2">
                <button onClick={exportarPdf} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                  style={{ background: 'var(--primary)', color: '#fff' }}>
                  <FileText size={12} /> Descargar informe PDF
                </button>
                <button onClick={exportarCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
                  style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                  <Download size={12} /> Descargar CSV ({filasTabla.length})
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div className="relative sm:col-span-2">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar" className={`${CLASES_CAMPO} pl-8`} style={ESTILO_CAMPO} />
              </div>
              <select value={fCiclo} onChange={e => setFCiclo(e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
                <option value="">Todos los ciclos</option>
                {ciclos.map(([o, n]) => <option key={o} value={o}>{n}</option>)}
              </select>
              <select value={fValoracion} onChange={e => setFValoracion(e.target.value)} className={CLASES_CAMPO} style={ESTILO_CAMPO}>
                <option value="">Cualquier valoración</option>
                <option value="cumple">Cumple totalmente</option>
                <option value="no_cumple">No cumple</option>
                <option value="no_aplica">No aplica</option>
                <option value="pendiente">Pendiente</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left" style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                    <th className="py-2 pr-3 font-bold">Numeral</th>
                    <th className="py-2 pr-3 font-bold">Ciclo</th>
                    <th className="py-2 pr-3 font-bold">Estándar</th>
                    <th className="py-2 pr-3 font-bold">Ítem</th>
                    <th className="py-2 pr-3 font-bold">Valoración</th>
                    <th className="py-2 font-bold text-right">Puntaje</th>
                  </tr>
                </thead>
                <tbody>
                  {filasTabla.map(c => {
                    const r = respuestaDe.get(c.codigo)?.resultado ?? null
                    const p = puntajeDe(c.valor, r)
                    return (
                      <tr key={c.codigo} onClick={() => setAbierto(c.codigo)} className="cursor-pointer align-top"
                        style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td className="py-2 pr-3 font-mono font-bold" style={{ color: 'var(--text-dim)' }}>{c.codigo}</td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text-dim)' }}>{c.ciclo}</td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text-dim)' }}>{c.estandar}</td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text)' }}>{c.item}</td>
                        <td className="py-2 pr-3"><PastillaResultado r={r} /></td>
                        <td className="py-2 text-right font-bold" style={{ color: 'var(--text)' }}>
                          {p === null ? '—' : p.toLocaleString('es-CO', { maximumFractionDigits: 2 })} <span style={{ color: 'var(--text-faint)' }}>/ {c.valor}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {pestana === 'planes' && (
        <section className="space-y-2">
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            Un plan de acción se escribe en cada criterio que no cumple.
            {sinPlan > 0 ? ` Faltan ${sinPlan} plan(es) por escribir.` : noCumplen.length > 0 ? ' Todos tienen plan.' : ''}
          </p>
          {noCumplen.length === 0 && <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ningún criterio está marcado como «No cumple».</p>}
          <ul className="space-y-2">
            {noCumplen.map(c => {
              const r = respuestaDe.get(c.codigo)
              const tienePlan = !!(r?.plan_accion ?? '').trim()
              return (
                <li key={c.codigo}>
                  <button onClick={() => setAbierto(c.codigo)} className="w-full text-left rounded-xl px-4 py-3 space-y-1.5"
                    style={{ background: 'var(--bg-card)', border: `1px solid ${tienePlan ? 'var(--border)' : 'rgba(239,68,68,0.4)'}` }}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>{c.codigo}</span>
                      <span className="text-xs font-bold flex-1 min-w-0" style={{ color: 'var(--text)' }}>{c.item}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ background: tienePlan ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', color: tienePlan ? '#10B981' : '#EF4444' }}>
                        {tienePlan ? 'Con plan' : 'Sin plan'}
                      </span>
                    </div>
                    {tienePlan && <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{r?.plan_accion}</p>}
                    <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      {r?.plan_responsable ? `Responsable: ${r.plan_responsable}` : 'Sin responsable'}
                      {r?.plan_fecha ? ` · Fecha objetivo: ${new Date(r.plan_fecha + 'T00:00:00').toLocaleDateString('es-CO')}` : ''}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {criterioAbierto && (
        <FichaCriterio
          key={criterioAbierto.codigo}
          evaluacionId={id}
          criterio={criterioAbierto}
          respuesta={respuestaDe.get(criterioAbierto.codigo)}
          cerrada={cerrada || !puedeEditar}
          onCambio={cargar}
          onAnterior={indiceAbierto > 0 ? () => setAbierto(criterios[indiceAbierto - 1].codigo) : undefined}
          onSiguiente={indiceAbierto < criterios.length - 1 ? () => setAbierto(criterios[indiceAbierto + 1].codigo) : undefined}
          onCerrar={() => setAbierto(null)}
        />
      )}

      {editandoDatos && (
        <Datos
          inicial={datosIniciales}
          onCerrar={() => setEditandoDatos(false)}
          onGuardar={guardarDatos}
        />
      )}

      {confirmandoCierre && (
        <Modal titulo="Cerrar la autoevaluación" onCerrar={() => setConfirmandoCierre(false)}>
          <div className="space-y-4 text-xs" style={{ color: 'var(--text)' }}>
            {resultados.completa ? (
              <>
                <p>Al cerrar, el resultado queda guardado: <strong>{resultados.total.toLocaleString('es-CO', { maximumFractionDigits: 2 })} de {resultados.maximo}</strong>
                  {resultados.nivel ? ` (${ETIQUETA_NIVEL[resultados.nivel]})` : ''}. Después no se puede cambiar. Para medir el avance, haga un seguimiento: no modifica esta evaluación.</p>
                <p style={{ color: 'var(--text-dim)' }}>Recuerde que los criterios «No aplica» tienen que estar justificados.</p>
              </>
            ) : (
              <p style={{ color: '#EF4444' }}>
                Faltan {resultados.pendientes} criterio(s) por calificar. No se calcula el resultado definitivo hasta completarlos.
              </p>
            )}
            {errorAccion && <p className="font-semibold" style={{ color: '#EF4444' }}>{errorAccion}</p>}
            <div className="flex justify-end gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
              <button onClick={() => setConfirmandoCierre(false)} className="px-3 py-2 rounded-lg text-xs font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cancelar
              </button>
              <button onClick={cerrar} disabled={!resultados.completa || cerrando}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40" style={{ background: '#10B981' }}>
                {cerrando ? 'Cerrando…' : 'Cerrar y guardar resultado'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Diálogo de datos generales: tiene su propio estado para no tocar la pantalla mientras se escribe. */
function Datos({ inicial, onCerrar, onGuardar }: {
  inicial: DatosEvaluacion
  onCerrar: () => void
  onGuardar: (d: DatosEvaluacion) => Promise<string | null>
}) {
  const [valores, setValores] = useState<DatosEvaluacion>(inicial)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  return (
    <Modal titulo="Datos de la evaluación" onCerrar={onCerrar} ancho="max-w-2xl">
      <div className="space-y-4">
        <CamposDatos valores={valores} onCambio={(c, v) => setValores(s => ({ ...s, [c]: v }))} />
        {error && <p className="text-xs font-semibold" style={{ color: '#EF4444' }}>{error}</p>}
        <div className="flex justify-end gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCerrar} className="px-3 py-2 rounded-lg text-xs font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>Cancelar</button>
          <button disabled={guardando} onClick={async () => {
            setGuardando(true); setError(null)
            const e = await onGuardar(valores)
            if (e) setError(e)
            setGuardando(false)
          }} className="px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40" style={{ background: '#0EA5E9' }}>
            {guardando ? 'Guardando…' : 'Guardar datos'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
