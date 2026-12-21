'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart2, Loader2, CheckCircle, Clock, AlertTriangle,
  BookOpen, Search, X, Users, Award, TrendingUp, Mail, ClipboardList, ChevronRight
} from 'lucide-react'
import RecordatorioDialog from '@/components/RecordatorioDialog'
import AttendanceWizard from '@/components/AttendanceWizard'
import { exportarTrazabilidadPDF } from './export-pdf'
import { FileText } from 'lucide-react'

interface Enrollment {
  id: string
  status: 'pending' | 'in_progress' | 'completed' | 'expired'
  due_date: string | null
  completed_at: string | null
  score: number | null
  users: { id: string; name: string; email: string; cedula: string; area: string | null }
  trainings: { id: number; title: string; duration: number | null }
}

/**
 * Una fecha suelta («2026-12-09») la lee el navegador como medianoche en UTC,
 * y en Colombia eso es el día anterior: el plazo hasta el 9 se mostraba como
 * el 8 y se marcaba vencido un día antes. Al mediodía no corre de día en
 * ninguna zona.
 */
function aMediodia(d: string | null): Date | null {
  if (!d) return null
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d)
}

const STATUS_META = {
  pending:     { label: 'Pendiente',  color: '#F59E0B', bg: 'rgba(245,158,11,0.1)'  },
  in_progress: { label: 'En curso',   color: 'var(--primary)', bg: 'rgba(59,130,246,0.1)'  },
  completed:   { label: 'Completado', color: '#10B981', bg: 'rgba(16,185,129,0.1)'  },
  expired:     { label: 'Vencido',    color: '#EF4444', bg: 'rgba(239,68,68,0.1)'   },
}

export default function EnrollmentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [loading, setLoading]         = useState(true)
  const [search, setSearch]           = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  // El curso que se consulta: todos, o uno solo.
  const [filterCurso, setFilterCurso] = useState<'all' | number>('all')
  const [avisando, setAvisando] = useState(false)
  // El informe para presentar se arma aparte: escoge capacitaciones, personas y qué mostrar.
  const [informeAbierto, setInformeAbierto] = useState(false)
  // Sacar la lista de asistencia desde aquí: en esta pantalla es donde se ve
  // quién hizo qué y qué día, que es justo lo que pide el formato.
  const [eligiendoCurso, setEligiendoCurso] = useState(false)
  const [cursoAsistencia, setCursoAsistencia] =
    useState<{ id: number; title: string; temario?: string; description?: string; duration?: string | null } | null>(null)
  const [empresa, setEmpresa] = useState({ nombre: '', logo: '' })
  const [temarios, setTemarios] = useState<Record<number, { temario?: string; description?: string; duration?: string | null }>>({})

  useEffect(() => {
    fetch('/api/enrollments')
      .then(r => r.ok ? r.json() : [])
      .then(data => { setEnrollments(data); setLoading(false) })
    fetch('/api/companies')
      .then(r => r.ok ? r.json() : [])
      .then((d: any[]) => setEmpresa({ nombre: d?.[0]?.name ?? '', logo: d?.[0]?.logo_url ?? '' }))
      .catch(() => {})
    // El temario va impreso en el formato; se trae una vez y se usa al elegir.
    fetch('/api/trainings')
      .then(r => r.ok ? r.json() : [])
      .then((d: any[]) => {
        const m: Record<number, { temario?: string; description?: string; duration?: string | null }> = {}
        for (const t of d ?? []) m[t.id] = { temario: t.temario, description: t.description, duration: t.duration }
        setTemarios(m)
      })
      .catch(() => {})
  }, [])

  const filtered = enrollments.filter(e => {
    const matchStatus = filterStatus === 'all' || e.status === filterStatus
    const matchCurso = filterCurso === 'all' || e.trainings?.id === filterCurso
    const q = search.toLowerCase()
    const matchSearch = !q ||
      e.users?.name?.toLowerCase().includes(q) ||
      e.trainings?.title?.toLowerCase().includes(q) ||
      e.users?.area?.toLowerCase().includes(q)
    return matchStatus && matchCurso && matchSearch
  })

  const total      = enrollments.length
  const completed  = enrollments.filter(e => e.status === 'completed').length
  const pending    = enrollments.filter(e => e.status === 'pending' || e.status === 'in_progress').length
  const expired    = enrollments.filter(e => e.status === 'expired').length
  const compliance = total > 0 ? Math.round((completed / total) * 100) : 0

  // A quién avisarle: una persona, no una inscripción. Si a alguien le faltan
  // tres cursos no se le mandan tres correos; se le manda uno que dice que
  // tiene capacitaciones pendientes, con la lista en el detalle.
  const atrasados = useMemo(() => {
    const por = new Map<string, { user_id: string; nombre: string; cursos: string[] }>()
    for (const e of filtered) {
      if (e.status === 'completed' || !e.users?.id) continue
      const y = por.get(e.users.id) ?? { user_id: e.users.id, nombre: e.users.name, cursos: [] }
      if (e.trainings?.title) y.cursos.push(e.trainings.title)
      por.set(e.users.id, y)
    }
    return [...por.values()]
  }, [filtered])

  /** Los temas que se ven ahora mismo, con cuántos los completaron y cuántos faltan. */
  const cursos = useMemo(() => {
    const m = new Map<number, { id: number; title: string; total: number; hechos: number; enCurso: number; pendientes: number; vencidas: number }>()
    for (const e of filtered) {
      if (!e.trainings?.id) continue
      const c = m.get(e.trainings.id) ?? { id: e.trainings.id, title: e.trainings.title, total: 0, hechos: 0, enCurso: 0, pendientes: 0, vencidas: 0 }
      c.total++
      if (e.status === 'completed') c.hechos++
      else if (e.status === 'in_progress') c.enCurso++
      else if (e.status === 'expired') c.vencidas++
      else c.pendientes++
      m.set(e.trainings.id, c)
    }
    return [...m.values()].sort((a, b) => a.title.localeCompare(b.title, 'es'))
  }, [filtered])


  /** Todos los cursos que hay en la empresa, para escoger uno en el filtro. */
  const todosLosCursos = useMemo(() => {
    const m = new Map<number, { id: number; title: string }>()
    for (const e of enrollments) {
      if (e.trainings?.id && !m.has(e.trainings.id)) m.set(e.trainings.id, { id: e.trainings.id, title: e.trainings.title })
    }
    return [...m.values()].sort((a, b) => a.title.localeCompare(b.title, 'es'))
  }, [enrollments])

  return (
    <div className="p-6">

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: 'rgba(59,130,246,0.12)' }}>
          <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Trazabilidad</h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Cumplimiento de matrículas por trabajador
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Cumplimiento general', value: `${compliance}%`, color: '#10B981', bg: 'rgba(16,185,129,0.08)', icon: TrendingUp },
          { label: 'Completados',          value: completed,        color: '#10B981', bg: 'rgba(16,185,129,0.08)', icon: CheckCircle },
          { label: 'Pendientes',           value: pending,          color: '#F59E0B', bg: 'rgba(245,158,11,0.08)', icon: Clock },
          { label: 'Vencidos',             value: expired,          color: '#EF4444', bg: 'rgba(239,68,68,0.08)',  icon: AlertTriangle },
        ].map(s => (
          <div key={s.label} className="terra-card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: s.bg }}>
              <s.icon size={18} style={{ color: s.color }} />
            </div>
            <div>
              <div className="text-xl font-bold" style={{ color: s.color }}>{s.value}</div>
              <div className="text-xs" style={{ color: 'var(--text-dim)' }}>{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Progress bar */}
      <div className="terra-card p-4 mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>
            Progreso general del plan
          </span>
          <span className="text-xs font-bold" style={{ color: '#10B981' }}>{compliance}%</span>
        </div>
        <div className="terra-progress-track">
          <motion.div className="terra-progress-fill" initial={{ width: 0 }} animate={{ width: `${compliance}%` }}
            transition={{ duration: 1, ease: 'easeOut' }}
            style={{ background: 'linear-gradient(90deg, var(--primary), #10B981)' }} />
        </div>
        <div className="flex justify-between mt-1.5 text-[10px]" style={{ color: 'var(--text-faint)' }}>
          <span>{completed} completados</span>
          <span>{total} total</span>
        </div>
      </div>

      {/* Cumplimiento por capacitación asignada: cuántos la completaron y cuántos faltan. */}
      {cursos.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>Cumplimiento por capacitación</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {cursos.map(c => {
              const faltan = c.total - c.hechos
              const seg = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%')
              return (
                <div key={c.id} className="terra-card p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <p className="text-xs font-semibold leading-snug" style={{ color: 'var(--text)' }}>{c.title}</p>
                    <span className="text-lg font-bold flex-shrink-0" style={{ color: '#10B981' }}>
                      {c.total ? Math.round((c.hechos / c.total) * 100) : 0}%
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
                    <div style={{ width: seg(c.hechos), background: '#10B981' }} />
                    <div style={{ width: seg(c.enCurso), background: 'var(--primary)' }} />
                    <div style={{ width: seg(c.pendientes), background: '#F59E0B' }} />
                    <div style={{ width: seg(c.vencidas), background: '#EF4444' }} />
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    <span><b style={{ color: '#10B981' }}>{c.hechos}</b> cumplieron</span>
                    <span><b style={{ color: 'var(--text)' }}>{faltan}</b> faltan</span>
                    {c.pendientes > 0 && <span>{c.pendientes} pendientes</span>}
                    {c.enCurso > 0 && <span>{c.enCurso} en curso</span>}
                    {c.vencidas > 0 && <span style={{ color: '#EF4444' }}>{c.vencidas} vencidas</span>}
                    <span className="ml-auto" style={{ color: 'var(--text-faint)' }}>de {c.total} asignadas</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {informeAbierto && (
        <DialogoInforme enrollments={enrollments} cursos={todosLosCursos} empresa={empresa.nombre}
          onCerrar={() => setInformeAbierto(false)} />
      )}

      {avisando && (
        <RecordatorioDialog
          modulo="formacion"
          titulo={`${atrasados.length} personas con capacitaciones sin terminar`}
          candidatos={atrasados.map(a => ({
            user_id: a.user_id,
            nombre: a.nombre,
            detalle: a.cursos.length === 1 ? a.cursos[0] : `${a.cursos.length} capacitaciones pendientes`,
          }))}
          onCerrar={() => setAvisando(false)}
        />
      )}

      {/* Escoger el tema del que se saca la lista. Los temas son los que se
          están viendo: si se filtró por «Completado», salen esos. */}
      {eligiendoCurso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-3 max-h-[85vh] overflow-y-auto"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>Lista de asistencia</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
                  Escoge el tema. Después podrás filtrar por el día en que la hicieron.
                </p>
              </div>
              <button onClick={() => setEligiendoCurso(false)} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1.5">
              {cursos.map(c => (
                <button key={c.id}
                  onClick={() => {
                    setCursoAsistencia({ id: c.id, title: c.title, ...(temarios[c.id] ?? {}) })
                    setEligiendoCurso(false)
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                  <BookOpen size={14} style={{ color: 'var(--primary)' }} className="flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>{c.title}</p>
                    <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                      {c.hechos} de {c.total} la han completado
                    </p>
                  </div>
                  <ChevronRight size={14} style={{ color: 'var(--text-faint)' }} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {cursoAsistencia && (
        <AttendanceWizard
          training={cursoAsistencia}
          companyName={empresa.nombre}
          companyLogo={empresa.logo}
          onClose={() => setCursoAsistencia(null)}
          onSaved={() => {}}
        />
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        <div className="relative flex-1" style={{ minWidth: 200 }}>
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
          <input
            type="text"
            placeholder="Buscar por trabajador, curso o área..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="terra-input pl-8 py-2 text-sm"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-faint)' }}><X size={13} /></button>
          )}
        </div>
        {enrollments.length > 0 && (
          <button onClick={() => setInformeAbierto(true)}
            className="flex items-center gap-1.5 rounded-lg font-bold"
            style={{ padding: '8px 14px', fontSize: 12, border: '1px solid rgba(36,60,44,0.4)', color: '#243C2C', background: 'rgba(36,60,44,0.06)' }}>
            <FileText size={13} /> Armar informe PDF
          </button>
        )}
        {cursos.length > 0 && (
          <button onClick={() => setEligiendoCurso(true)}
            className="flex items-center gap-1.5 rounded-lg font-bold"
            style={{ padding: '8px 14px', fontSize: 12, border: '1px solid rgba(16,185,129,0.4)', color: '#10B981', background: 'rgba(16,185,129,0.07)' }}>
            <ClipboardList size={13} /> Lista de asistencia
          </button>
        )}
        {atrasados.length > 0 && (
          <button onClick={() => setAvisando(true)}
            className="flex items-center gap-1.5 rounded-lg font-bold"
            style={{ padding: '8px 14px', fontSize: 12, border: '1px solid rgba(36,60,44,0.4)', color: '#243C2C', background: 'rgba(36,60,44,0.06)' }}>
            <Mail size={13} /> Avisar a {atrasados.length}
          </button>
        )}
        <select value={filterCurso}
          onChange={e => setFilterCurso(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="terra-input py-2 text-sm" style={{ minWidth: 220, maxWidth: 340 }}>
          <option value="all">Todos los cursos</option>
          {todosLosCursos.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          {[
            { key: 'all',         label: 'Todos' },
            { key: 'pending',     label: 'Pendiente' },
            { key: 'in_progress', label: 'En curso' },
            { key: 'completed',   label: 'Completado' },
            { key: 'expired',     label: 'Vencido' },
          ].map(f => (
            <button key={f.key} onClick={() => setFilterStatus(f.key)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={{
                background: filterStatus === f.key ? 'var(--primary)' : 'transparent',
                color: filterStatus === f.key ? '#fff' : 'var(--text-dim)',
              }}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Users size={28} className="mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Sin resultados</p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
            {enrollments.length === 0
              ? 'No hay matrículas todavía. Activa un plan para generarlas.'
              : 'Intenta con otro filtro o búsqueda.'}
          </p>
        </div>
      ) : (
        <div className="terra-card overflow-hidden">
          <table className="terra-table w-full">
            <thead>
              <tr>
                <th>Trabajador</th>
                <th>Curso</th>
                <th>Área</th>
                <th>Vence</th>
                <th>Realizó</th>
                <th>Estado</th>
                <th>Puntaje</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e, i) => {
                const meta = STATUS_META[e.status]
                const overdue = e.due_date && e.status !== 'completed' && aMediodia(e.due_date)! < new Date()
                return (
                  <motion.tr key={e.id}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(i * 0.02, 0.3) }}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
                          style={{ background: 'var(--grad-main)' }}>
                          {e.users?.name?.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                        </div>
                        <div>
                          <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>{e.users?.name}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{e.users?.cedula}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="text-xs font-medium max-w-[200px] truncate" style={{ color: 'var(--text)' }}>
                        {e.trainings?.title}
                      </div>
                    </td>
                    <td>
                      <span className="text-xs" style={{ color: 'var(--text-dim)' }}>
                        {e.users?.area || '—'}
                      </span>
                    </td>
                    <td>
                      <span className="text-xs" style={{ color: overdue ? '#FCA5A5' : 'var(--text-dim)' }}>
                        {e.due_date
                          ? aMediodia(e.due_date)!.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
                          : '—'}
                      </span>
                    </td>
                    {/* Cuándo la hizo. «Vence» dice hasta cuándo tenía, pero
                        para una auditoría lo que vale es el día en que la
                        presentó. */}
                    <td>
                      <span className="text-xs" style={{ color: e.completed_at ? '#34D399' : 'var(--text-faint)' }}>
                        {e.completed_at
                          ? new Date(e.completed_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
                          : '—'}
                      </span>
                    </td>
                    <td>
                      <span className="text-[10px] font-bold px-2 py-1 rounded-full"
                        style={{ background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                    </td>
                    <td>
                      {e.score !== null ? (
                        <span className="text-xs flex items-center gap-1" style={{ color: e.score >= 70 ? '#34D399' : '#FCA5A5' }}>
                          <Award size={10} /> {e.score}%
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--text-faint)' }}>—</span>
                      )}
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const MODO_INFORME = {
  todos: 'cumplieron y faltan, en listas separadas',
  cumplieron: 'solo quienes cumplieron',
  faltan: 'solo quienes faltan',
} as const

/**
 * Arma el informe para presentar: escoge las capacitaciones y las personas, y qué
 * listas salen. Se cierra solo con Cancelar o con la X.
 */
function DialogoInforme({ enrollments, cursos, empresa, onCerrar }: {
  enrollments: Enrollment[]
  cursos: { id: number; title: string }[]
  empresa: string
  onCerrar: () => void
}) {
  const personas = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string; cedula: string; area: string | null }>()
    for (const e of enrollments) {
      if (e.users?.id && !m.has(e.users.id)) {
        m.set(e.users.id, { id: e.users.id, nombre: e.users.name, cedula: e.users.cedula ?? '', area: e.users.area ?? null })
      }
    }
    return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [enrollments])

  const [cursosSel, setCursosSel] = useState<Set<number>>(() => new Set(cursos.map(c => c.id)))
  const [personasSel, setPersonasSel] = useState<Set<string>>(() => new Set(personas.map(p => p.id)))
  const [modo, setModo] = useState<keyof typeof MODO_INFORME>('todos')
  const [buscar, setBuscar] = useState('')
  const [bajando, setBajando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const seleccion = useMemo(
    () => enrollments.filter(e => e.trainings?.id != null && cursosSel.has(e.trainings.id) && e.users?.id && personasSel.has(e.users.id)),
    [enrollments, cursosSel, personasSel],
  )
  const cumplieron = seleccion.filter(e => e.status === 'completed').length
  const q = buscar.trim().toLowerCase()
  const personasVisibles = personas.filter(p => !q || p.nombre.toLowerCase().includes(q) || p.cedula.includes(q))

  const alternar = <T,>(set: Set<T>, valor: T): Set<T> => {
    const s = new Set(set)
    if (s.has(valor)) s.delete(valor); else s.add(valor)
    return s
  }

  async function descargar() {
    setBajando(true); setError(null)
    try {
      const partes = [
        `Capacitaciones: ${cursosSel.size === cursos.length ? 'todas' : `${cursosSel.size} de ${cursos.length}`}`,
        `Trabajadores: ${personasSel.size === personas.length ? 'todos' : `${personasSel.size} de ${personas.length}`}`,
        `Mostrar: ${MODO_INFORME[modo]}`,
      ]
      await exportarTrazabilidadPDF(
        seleccion.map(e => ({
          nombre: e.users?.name ?? '',
          cedula: e.users?.cedula ?? '',
          area: e.users?.area ?? null,
          curso: e.trainings?.title ?? '',
          estado: e.status,
          vence: e.due_date,
          realizo: e.completed_at,
          puntaje: e.score,
        })),
        { empresa, filtros: partes.join(' · '), modo },
      )
      onCerrar()
    } catch (err: any) {
      setError(err?.message || 'No se pudo armar el informe')
    } finally {
      setBajando(false)
    }
  }

  const pildora = (activo: boolean) => ({
    border: `1px solid ${activo ? '#243C2C' : 'var(--border)'}`,
    background: activo ? '#243C2C' : 'var(--bg)',
    color: activo ? '#fff' : 'var(--text-dim)',
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex-1">
            <h3 className="text-base font-bold" style={{ color: 'var(--text-strong)' }}>Armar informe de cumplimiento</h3>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Escoja las capacitaciones, las personas y qué quiere que salga en el PDF.</p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Capacitaciones */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>Capacitaciones</label>
              <div className="flex gap-2 text-xs">
                <button type="button" onClick={() => setCursosSel(new Set(cursos.map(c => c.id)))} className="font-semibold" style={{ color: 'var(--primary)' }}>Todas</button>
                <button type="button" onClick={() => setCursosSel(new Set())} className="font-semibold" style={{ color: 'var(--text-dim)' }}>Ninguna</button>
              </div>
            </div>
            <div className="space-y-1.5">
              {cursos.map(c => {
                const n = enrollments.filter(e => e.trainings?.id === c.id).length
                return (
                  <label key={c.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer text-xs"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}>
                    <input type="checkbox" checked={cursosSel.has(c.id)} onChange={() => setCursosSel(s => alternar(s, c.id))} />
                    <span className="flex-1">{c.title}</span>
                    <span style={{ color: 'var(--text-faint)' }}>{n} matrículas</span>
                  </label>
                )
              })}
            </div>
          </div>

          {/* Personas */}
          <div>
            <div className="flex items-center justify-between mb-2 gap-3">
              <label className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>Trabajadores</label>
              <div className="flex gap-2 text-xs">
                <button type="button" onClick={() => setPersonasSel(new Set(personas.map(p => p.id)))} className="font-semibold" style={{ color: 'var(--primary)' }}>Todos</button>
                <button type="button" onClick={() => setPersonasSel(new Set())} className="font-semibold" style={{ color: 'var(--text-dim)' }}>Ninguno</button>
              </div>
            </div>
            <input type="text" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por nombre o cédula..."
              className="terra-input w-full py-2 text-sm mb-2" />
            <div className="max-h-52 overflow-y-auto space-y-1 rounded-lg p-1" style={{ border: '1px solid var(--border-subtle)' }}>
              {personasVisibles.map(p => (
                <label key={p.id} className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md cursor-pointer text-xs" style={{ color: 'var(--text)' }}>
                  <input type="checkbox" checked={personasSel.has(p.id)} onChange={() => setPersonasSel(s => alternar(s, p.id))} />
                  <span className="flex-1 font-medium">{p.nombre}</span>
                  <span style={{ color: 'var(--text-faint)' }}>{p.cedula}</span>
                  <span className="w-28 truncate text-right" style={{ color: 'var(--text-faint)' }}>{p.area ?? ''}</span>
                </label>
              ))}
              {personasVisibles.length === 0 && <p className="text-xs px-2 py-3" style={{ color: 'var(--text-faint)' }}>Nadie con esa búsqueda.</p>}
            </div>
          </div>

          {/* Qué mostrar */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-faint)' }}>Qué listas salen en el PDF</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MODO_INFORME) as (keyof typeof MODO_INFORME)[]).map(m => (
                <button key={m} type="button" onClick={() => setModo(m)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={pildora(modo === m)}>
                  {m === 'todos' ? 'Las dos listas' : m === 'cumplieron' ? 'Solo los que cumplieron' : 'Solo los que faltan'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 text-xs" style={{ borderTop: '1px solid var(--border)', color: 'var(--text-dim)' }}>
          <b style={{ color: 'var(--text)' }}>{seleccion.length}</b> matrículas · <b style={{ color: '#10B981' }}>{cumplieron}</b> cumplieron · <b style={{ color: '#F59E0B' }}>{seleccion.length - cumplieron}</b> faltan
          {error && <p className="mt-1" style={{ color: '#EF4444' }}>{error}</p>}
        </div>
        <div className="flex gap-2 px-5 py-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button onClick={onCerrar} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>Cancelar</button>
          <button onClick={descargar} disabled={!seleccion.length || bajando}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#243C2C', color: '#fff' }}>
            {bajando ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Descargar PDF
          </button>
        </div>
      </div>
    </div>
  )
}
