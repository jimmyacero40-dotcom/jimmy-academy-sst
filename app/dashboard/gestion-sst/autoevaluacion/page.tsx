'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Plus, ChevronRight, Loader2 } from 'lucide-react'
import { tienePermiso } from '@/lib/permisos'
import { ETIQUETA_NIVEL, type Nivel } from '@/lib/autoevaluacion'
import { Modal, CamposDatos, DATOS_VACIOS, type DatosEvaluacion } from '@/components/autoevaluacion/Dialogos'
import { HistorialBarras, COLOR_NIVEL } from '@/components/autoevaluacion/Graficos'

interface EvaluacionFila {
  id: string
  titulo: string
  tipo: 'anual' | 'seguimiento'
  periodo: string
  fecha: string
  estado: 'borrador' | 'cerrada'
  puntaje: number | null
  nivel: Nivel | null
  base_id: string | null
  contestados: number
  total_criterios: number
  realizado_por: string | null
}

const TIPO_LABEL = { anual: 'Anual', seguimiento: 'Seguimiento' } as const

function Pill({ texto, color }: { texto: string; color: string }) {
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap"
      style={{ background: `${color}1f`, color }}>
      {texto}
    </span>
  )
}

export default function AutoevaluacionPage() {
  const router = useRouter()
  const { data: session } = useSession()
  const rol = (session?.user as any)?.role ?? ''
  const permisos = (session?.user as any)?.permissions ?? null
  const puedeCrear = tienePermiso(rol, permisos, 'autoevaluacion.crear')

  const [filas, setFilas] = useState<EvaluacionFila[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [datos, setDatos] = useState<DatosEvaluacion>(DATOS_VACIOS)
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch('/api/autoevaluacion', { cache: 'no-store' })
      const d = await r.json().catch(() => [])
      if (!r.ok) { setError(d?.error ?? 'No se pudo cargar'); return }
      setError(null)
      setFilas(Array.isArray(d) ? d : [])
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const cerradas = useMemo(() => filas.filter(f => f.estado === 'cerrada'), [filas])
  const historial = useMemo(() => [...cerradas]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(f => ({ etiqueta: f.titulo, puntaje: Number(f.puntaje ?? 0), nivel: f.nivel })), [cerradas])

  const cambiarDato = (campo: keyof DatosEvaluacion, valor: string) => setDatos(d => ({ ...d, [campo]: valor }))

  const crear = async () => {
    setErrorForm(null)
    if (!datos.titulo.trim()) { setErrorForm('Ponle un título a la autoevaluación'); return }
    setGuardando(true)
    try {
      const r = await fetch('/api/autoevaluacion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...datos,
          base_id: datos.tipo === 'seguimiento' ? (datos.base_id || null) : null,
          clase_riesgo: datos.clase_riesgo || null,
          trabajadores_directos: datos.trabajadores_directos || null,
          trabajadores_indirectos: datos.trabajadores_indirectos || null,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setErrorForm(d.error ?? 'No se pudo crear'); return }
      router.push(`/dashboard/gestion-sst/autoevaluacion/${d.id}`)
    } catch {
      setErrorForm('Sin conexión. Lo escrito sigue aquí; intente de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>Autoevaluación SG-SST</h1>
          <p className="text-sm mt-1 max-w-2xl" style={{ color: 'var(--text-dim)' }}>
            Estándares Mínimos del Sistema de Gestión de Seguridad y Salud en el Trabajo, Resolución 0312 de 2019.
            Cada evaluación califica los 60 criterios; al cerrarla, su resultado queda guardado.
          </p>
        </div>
        {puedeCrear && (
          <button onClick={() => { setDatos(DATOS_VACIOS); setErrorForm(null); setCreando(true) }}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold text-white" style={{ background: '#0EA5E9' }}>
            <Plus size={14} /> Nueva autoevaluación
          </button>
        )}
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: '#EF4444' }}>{error}</p>}

      {cargando ? (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}><Loader2 size={14} className="animate-spin" /> Cargando…</div>
      ) : filas.length === 0 ? (
        <div className="rounded-2xl p-8 text-center" style={{ border: '1px dashed var(--border)' }}>
          <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>Todavía no hay autoevaluaciones</p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
            {puedeCrear ? 'Inicie la evaluación anual. Después puede hacer seguimientos periódicos sin perder los resultados anteriores.' : 'Cuando se inicie una autoevaluación, aparecerá aquí.'}
          </p>
        </div>
      ) : (
        <>
          {historial.length > 0 && (
            <section className="rounded-2xl p-4 sm:p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Evolución de las evaluaciones cerradas</h2>
                <div className="flex gap-3 text-[10px]" style={{ color: 'var(--text-dim)' }}>
                  {(['critico', 'moderado', 'aceptable'] as Nivel[]).map(n => (
                    <span key={n} className="inline-flex items-center gap-1">
                      <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: COLOR_NIVEL[n] }} />{ETIQUETA_NIVEL[n]}
                    </span>
                  ))}
                </div>
              </div>
              <HistorialBarras datos={historial} />
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>Evaluaciones</h2>
            <ul className="space-y-2">
              {filas.map(f => {
                const pct = f.total_criterios ? Math.round((f.contestados / f.total_criterios) * 100) : 0
                return (
                  <li key={f.id}>
                    <Link href={`/dashboard/gestion-sst/autoevaluacion/${f.id}`}
                      className="flex items-center gap-3 rounded-xl px-4 py-3 transition-colors"
                      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>{f.titulo}</span>
                          <Pill texto={TIPO_LABEL[f.tipo]} color="#6366F1" />
                          {f.estado === 'cerrada'
                            ? <Pill texto="Cerrada" color="#64748B" />
                            : <Pill texto="En curso" color="#F59E0B" />}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                          Periodo {f.periodo} · {new Date(f.fecha + 'T00:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
                          {f.realizado_por ? ` · ${f.realizado_por}` : ''}
                        </div>
                        {f.estado === 'borrador' && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: '#0EA5E9' }} />
                            </div>
                            <span className="text-[10px] font-bold" style={{ color: 'var(--text-dim)' }}>{f.contestados} de {f.total_criterios}</span>
                          </div>
                        )}
                      </div>
                      {f.estado === 'cerrada' && f.puntaje !== null && (
                        <div className="text-right flex-shrink-0">
                          <div className="text-lg font-black" style={{ color: f.nivel ? COLOR_NIVEL[f.nivel] : 'var(--text)' }}>
                            {Number(f.puntaje).toLocaleString('es-CO', { maximumFractionDigits: 1 })}
                          </div>
                          <div className="text-[10px] font-bold" style={{ color: 'var(--text-dim)' }}>{f.nivel ? ETIQUETA_NIVEL[f.nivel] : ''}</div>
                        </div>
                      )}
                      <ChevronRight size={16} style={{ color: 'var(--text-faint)' }} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}

      {creando && (
        <Modal titulo="Nueva autoevaluación" onCerrar={() => setCreando(false)} ancho="max-w-2xl">
          <div className="space-y-4">
            <CamposDatos valores={datos} onCambio={cambiarDato} mostrarTipo
              opcionesBase={cerradas.map(c => ({ id: c.id, titulo: c.titulo, periodo: c.periodo }))} />
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
              Los datos de la portada se pueden completar o cambiar después, mientras la evaluación esté en borrador.
            </p>
            {errorForm && <p className="text-xs font-semibold" style={{ color: '#EF4444' }}>{errorForm}</p>}
            <div className="flex justify-end gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
              <button onClick={() => setCreando(false)} className="px-3 py-2 rounded-lg text-xs font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cancelar
              </button>
              <button onClick={crear} disabled={guardando}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40" style={{ background: '#0EA5E9' }}>
                {guardando ? 'Creando…' : 'Crear y empezar a calificar'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
