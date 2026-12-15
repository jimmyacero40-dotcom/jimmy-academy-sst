'use client'

import { useState, useEffect, useCallback } from 'react'
import FichaCompleta from '@/components/FichaCompleta'
import AsignarCapacitacion from '@/components/AsignarCapacitacion'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowLeft, User, Mail, CreditCard, Briefcase, MapPin,
  BookOpen, CheckCircle, Clock, AlertCircle, Award,
  Users, Calendar, TrendingUp, FileText, Loader2, X,
  BarChart2, Star, Pencil, Check
} from 'lucide-react'

interface Enrollment {
  id: string
  status: string
  due_date: string | null
  started_at: string | null
  completed_at: string | null
  score: number | null
  created_at: string
  trainings: { id: number; title: string; category: string | null; duration: string | null } | null
}

interface Certificate {
  id: string
  code: string
  course: string
  issued: string
  expires: string | null
  score: number | null
  duration: string | null
}

interface UserProfile {
  id: string
  name: string
  email: string
  cedula: string
  role: string
  area: string | null
  cargo: string | null
  active: boolean
  created_at: string
  retired_at?: string | null
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  completed: { label: 'Completado', color: '#6EE7B7', bg: 'rgba(16,185,129,0.1)', icon: CheckCircle },
  in_progress: { label: 'En curso',    color: '#60A5FA', bg: 'rgba(96,165,250,0.1)',  icon: Clock },
  pending:     { label: 'Pendiente',   color: '#FCD34D', bg: 'rgba(245,158,11,0.1)',  icon: AlertCircle },
  overdue:     { label: 'Vencido',     color: '#FCA5A5', bg: 'rgba(239,68,68,0.1)',   icon: AlertCircle },
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function UserDetailPage() {
  const [asignando, setAsignando] = useState(false)
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [data, setData] = useState<{ user: UserProfile; enrollments: Enrollment[]; certificates: Certificate[]; groups: any[]; workerProfile: any } | null>(null)
  const [loading, setLoading] = useState(true)
  // El nombre de la empresa va en el encabezado de la hoja de vida.
  const [empresa, setEmpresa] = useState('Organización')
  const [tab, setTab] = useState<'entrenamientos' | 'certificados' | 'perfil'>('entrenamientos')
  const [statusFilter, setStatusFilter] = useState('todos')
  const [editingCargo, setEditingCargo] = useState(false)
  const [cargoInput, setCargoInput] = useState('')
  const [savingCargo, setSavingCargo] = useState(false)

  const recargar = useCallback(() => {
    fetch(`/api/users/${id}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [id])

  useEffect(() => { recargar() }, [recargar])

  useEffect(() => {
    fetch('/api/companies')
      .then(r => (r.ok ? r.json() : []))
      .then((d: any[]) => { if (d?.[0]?.name) setEmpresa(d[0].name) })
      .catch(() => {})
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={28} className="animate-spin" style={{ color: 'var(--amber)' }} />
      </div>
    )
  }

  if (!data?.user) {
    return (
      <div className="p-6 text-center">
        <p style={{ color: 'var(--text-faint)' }}>Usuario no encontrado</p>
        <button onClick={() => router.back()} className="terra-btn mt-4">Volver</button>
      </div>
    )
  }

  const { user, enrollments, certificates, groups, workerProfile } = data

  async function saveCargo() {
    setSavingCargo(true)
    await fetch('/api/users', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: user.id, cargo: cargoInput || null }),
    })
    // Reflect change locally
    setData(prev => prev ? { ...prev, user: { ...prev.user, cargo: cargoInput || null } } : prev)
    setSavingCargo(false)
    setEditingCargo(false)
  }

  const total      = enrollments.length
  const completed  = enrollments.filter(e => e.status === 'completed').length
  const inProgress = enrollments.filter(e => e.status === 'in_progress').length
  const pending    = enrollments.filter(e => e.status === 'pending').length
  const overdue    = enrollments.filter(e => e.status === 'overdue').length
  const compliance = total > 0 ? Math.round((completed / total) * 100) : 0
  const avgScore   = enrollments.filter(e => e.score !== null).length > 0
    ? Math.round(enrollments.reduce((a, e) => a + (e.score ?? 0), 0) / enrollments.filter(e => e.score !== null).length)
    : null

  const filtered = statusFilter === 'todos'
    ? enrollments
    : enrollments.filter(e => e.status === statusFilter)

  // La inducción se identifica por su categoría, que es como la marca el
  // sistema al asignarla automáticamente.
  const induccion = enrollments.find(e =>
    /induc/i.test(e.trainings?.category ?? '') || /inducc/i.test(e.trainings?.title ?? ''))
  const ESTADO_INDUCCION: Record<string, { texto: string; color: string }> = {
    pending:     { texto: 'Inducción pendiente',    color: '#F59E0B' },
    in_progress: { texto: 'Inducción en progreso',  color: '#3B82F6' },
    completed:   { texto: 'Inducción completada',   color: '#10B981' },
    expired:     { texto: 'Inducción vencida',      color: '#EF4444' },
    overdue:     { texto: 'Inducción vencida',      color: '#EF4444' },
  }
  const marca = induccion ? ESTADO_INDUCCION[induccion.status] : null

  const initials = getInitials(user.name)
  const hue = user.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 360

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">

      {/* Cómo va su inducción, de un vistazo. */}
      {marca && (
        <div className="mb-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold"
          style={{ background: `${marca.color}1A`, color: marca.color, border: `1px solid ${marca.color}44` }}
          title={induccion!.trainings?.title ?? ''}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: marca.color }} />
          {marca.texto}
          {induccion!.completed_at && (
            <span style={{ opacity: 0.75 }}>
              · {new Date(induccion!.completed_at).toLocaleDateString('es-CO')}
            </span>
          )}
          {induccion!.status !== 'completed' && induccion!.due_date && (
            <span style={{ opacity: 0.75 }}>
              · vence {new Date(induccion!.due_date + 'T12:00:00').toLocaleDateString('es-CO')}
            </span>
          )}
        </div>
      )}

      {/* Back */}
      <button onClick={() => router.back()}
        className="flex items-center gap-2 text-sm mb-5 transition-colors"
        style={{ color: 'var(--text-dim)' }}
        onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)' }}
        onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-dim)' }}>
        <ArrowLeft size={15} /> Volver a Usuarios
      </button>

      {/* Header card */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        className="terra-card p-5 mb-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">

          {/* Avatar */}
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-white text-xl font-black flex-shrink-0"
            style={{ background: `linear-gradient(135deg, hsl(${hue},70%,55%), hsl(${(hue+40)%360},70%,45%))` }}>
            {initials}
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-black mb-1" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
              {user.name}
            </h1>
            <div className="flex flex-wrap gap-3 text-xs" style={{ color: 'var(--text-dim)' }}>
              <span className="flex items-center gap-1"><Mail size={11} /> {user.email}</span>
              {user.cedula && <span className="flex items-center gap-1"><CreditCard size={11} /> {user.cedula}</span>}
              {user.role && <span className="flex items-center gap-1"><Briefcase size={11} /> {user.role}</span>}
              {user.area && <span className="flex items-center gap-1"><MapPin size={11} /> {user.area}</span>}
              <span className="flex items-center gap-1">
                <Briefcase size={11} />
                {editingCargo ? (
                  <span className="flex items-center gap-1">
                    <input
                      value={cargoInput}
                      onChange={e => setCargoInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveCargo(); if (e.key === 'Escape') setEditingCargo(false) }}
                      autoFocus
                      className="bg-transparent border-b outline-none text-xs w-32"
                      style={{ borderColor: 'var(--amber)', color: 'var(--text)' }}
                      placeholder="Cargo..."
                    />
                    <button onClick={saveCargo} disabled={savingCargo} title="Guardar">
                      {savingCargo ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} style={{ color: '#10B981' }} />}
                    </button>
                    <button onClick={() => setEditingCargo(false)} title="Cancelar"><X size={10} style={{ color: '#EF4444' }} /></button>
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <span style={{ color: user.cargo ? 'var(--text-dim)' : 'var(--text-faint)' }}>
                      {user.cargo || 'Sin registrar'}
                    </span>
                    <button
                      onClick={() => { setCargoInput(user.cargo || ''); setEditingCargo(true) }}
                      title="Editar cargo"
                      className="opacity-50 hover:opacity-100 transition-opacity">
                      <Pencil size={9} />
                    </button>
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1"><Calendar size={11} /> Ingresó {fmtDate(user.created_at)}</span>
            </div>

            {/* Groups */}
            {groups.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {groups.map((g: any) => (
                  <span key={g.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    style={{ background: (g.color || '#8B5CF6') + '20', color: g.color || '#A78BFA', border: `1px solid ${(g.color || '#8B5CF6')}35` }}>
                    <Users size={8} /> {g.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Status badge */}
          <div className="flex-shrink-0">
            {/* Inactivo no dice por qué. Si fue un retiro, hay que verlo: lo que
                sigue en esta ficha es historial, no población actual. */}
            {user.retired_at ? (
              <Link href="/dashboard/users/retirados"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold"
                style={{ background: 'rgba(239,68,68,0.1)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.25)' }}>
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: '#EF4444' }} />
                Retirado el {new Date(user.retired_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
              </Link>
            ) : (
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${user.active ? '' : 'opacity-60'}`}
              style={user.active
                ? { background: 'rgba(16,185,129,0.1)', color: '#34D399', border: '1px solid rgba(16,185,129,0.25)' }
                : { background: 'rgba(148,163,184,0.1)', color: '#94A3B8', border: '1px solid rgba(148,163,184,0.25)' }}>
              <div className={`w-1.5 h-1.5 rounded-full ${user.active ? 'animate-pulse' : ''}`}
                style={{ background: user.active ? '#10B981' : '#64748B' }} />
              {user.active ? 'Activo' : 'Inactivo'}
            </span>
            )}
          </div>
        </div>
      </motion.div>

      {/* KPI row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
        {[
          { label: 'Cumplimiento',  value: `${compliance}%`, color: compliance >= 80 ? '#10B981' : compliance >= 50 ? '#F59E0B' : '#EF4444', icon: TrendingUp },
          { label: 'Completados',   value: completed,         color: '#6EE7B7', icon: CheckCircle },
          { label: 'En curso',      value: inProgress,        color: '#60A5FA', icon: Clock },
          { label: 'Pendientes',    value: pending,           color: '#FCD34D', icon: AlertCircle },
          { label: 'Certificados',  value: certificates.length, color: '#F59E0B', icon: Award },
        ].map(({ label, value, color, icon: Icon }, i) => (
          <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="terra-card p-3.5">
            <div className="flex items-center gap-1.5 mb-2">
              <Icon size={13} style={{ color }} />
              <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{label}</span>
            </div>
            <div className="text-2xl font-black" style={{ color }}>{value}</div>
          </motion.div>
        ))}
      </div>

      {/* Compliance bar */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
        className="terra-card p-4 mb-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Nivel de cumplimiento formativo</span>
          <div className="flex items-center gap-2">
            {avgScore !== null && (
              <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-dim)' }}>
                <Star size={11} className="text-amber-400" fill="#FBBF24" /> Nota promedio: {avgScore}%
              </span>
            )}
            <span className="text-sm font-black" style={{ color: compliance >= 80 ? '#10B981' : compliance >= 50 ? '#F59E0B' : '#EF4444' }}>
              {compliance}%
            </span>
          </div>
        </div>
        <div className="h-3 rounded-full overflow-hidden" style={{ background: 'var(--bg-card)' }}>
          <motion.div initial={{ width: 0 }} animate={{ width: `${compliance}%` }} transition={{ duration: 1, delay: 0.3 }}
            className="h-full rounded-full"
            style={{ background: compliance >= 80 ? 'linear-gradient(90deg,#10B981,#34D399)' : compliance >= 50 ? 'linear-gradient(90deg,#F59E0B,#FCD34D)' : 'linear-gradient(90deg,#EF4444,#FCA5A5)' }} />
        </div>
        <div className="flex justify-between mt-1.5 text-[10px]" style={{ color: 'var(--text-faint)' }}>
          <span>{completed} completados</span>
          <span>{total} asignados en total</span>
        </div>

        {/* Mini breakdown */}
        {total > 0 && (
          <div className="flex gap-2 mt-3 flex-wrap">
            {[
              { key: 'completed',   label: 'Completados', count: completed,  color: '#10B981' },
              { key: 'in_progress', label: 'En curso',    count: inProgress, color: '#60A5FA' },
              { key: 'pending',     label: 'Pendientes',  count: pending,    color: '#F59E0B' },
              { key: 'overdue',     label: 'Vencidos',    count: overdue,    color: '#EF4444' },
            ].filter(s => s.count > 0).map(s => (
              <div key={s.key} className="flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--text-faint)' }}>
                <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                {s.label}: <span className="font-bold" style={{ color: s.color }}>{s.count}</span>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl mb-4 self-start w-fit"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
        {[
          { key: 'entrenamientos', label: `Entrenamientos (${total})`, icon: BookOpen },
          { key: 'certificados',   label: `Certificados (${certificates.length})`, icon: Award },
          { key: 'perfil',         label: 'Perfil Sociodemográfico', icon: User },
        ].map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key as any)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all"
            style={tab === key
              ? { background: 'var(--amber)', color: '#000' }
              : { color: 'var(--text-dim)' }}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <AsignarCapacitacion
        abierto={asignando}
        personaFijada={{ id: user.id, name: user.name }}
        onCerrar={() => setAsignando(false)}
        onListo={recargar}
      />

      {/* Entrenamientos tab */}
      {tab === 'entrenamientos' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>

          {/* Asignarle una capacitación sin salir de su ficha. */}
          <div className="flex justify-end mb-3">
            <button onClick={() => setAsignando(true)} className="terra-btn"
              style={{ padding: '8px 14px', fontSize: 12 }}>
              <BookOpen size={13} /> Asignar capacitación
            </button>
          </div>

          {/* Filter pills */}
          <div className="flex gap-2 flex-wrap mb-4">
            {['todos', 'completed', 'in_progress', 'pending', 'overdue'].map(f => (
              <button key={f} onClick={() => setStatusFilter(f)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all capitalize"
                style={statusFilter === f
                  ? { background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', color: '#FCD34D' }
                  : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                {f === 'todos' ? 'Todos' : STATUS_CFG[f]?.label ?? f}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <BookOpen size={28} className="mx-auto mb-3 opacity-30" style={{ color: 'var(--text-faint)' }} />
              <p style={{ color: 'var(--text-faint)' }}>Sin entrenamientos {statusFilter !== 'todos' ? 'en este estado' : 'asignados'}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((e, i) => {
                const cfg = STATUS_CFG[e.status] || STATUS_CFG.pending
                const Icon = cfg.icon
                return (
                  <motion.div key={e.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                    className="terra-card px-4 py-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: cfg.bg, border: `1px solid ${cfg.color}30` }}>
                      <Icon size={15} style={{ color: cfg.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>
                        {e.trainings?.title ?? 'Curso eliminado'}
                      </div>
                      <div className="flex flex-wrap gap-2 mt-0.5 text-[10px]" style={{ color: 'var(--text-faint)' }}>
                        {e.trainings?.category && (
                          <span className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-card)' }}>{e.trainings.category}</span>
                        )}
                        {e.trainings?.duration && <span>{e.trainings.duration}</span>}
                        {e.due_date && <span className="flex items-center gap-0.5"><Calendar size={9} /> Vence {fmtDate(e.due_date)}</span>}
                        {e.completed_at && <span className="flex items-center gap-0.5"><CheckCircle size={9} className="text-emerald-400" /> {fmtDate(e.completed_at)}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      {e.score !== null && (
                        <div className="text-right">
                          <div className="text-sm font-black" style={{ color: e.score >= 70 ? '#10B981' : '#EF4444' }}>{e.score}%</div>
                          <div className="text-[9px]" style={{ color: 'var(--text-faint)' }}>nota</div>
                        </div>
                      )}
                      <span className="text-xs px-2 py-1 rounded-lg font-semibold"
                        style={{ background: cfg.bg, color: cfg.color }}>
                        {cfg.label}
                      </span>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </motion.div>
      )}

      {/* Perfil Sociodemográfico tab */}
      {tab === 'perfil' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <FichaCompleta key={user?.id} ficha={workerProfile} nombre={user?.name} empresa={empresa} userId={user?.id}
            onGuardado={nuevo => setData(d => d && { ...d, workerProfile: { ...(d.workerProfile ?? {}), ...nuevo } })} />
        </motion.div>
      )}

      {/* Certificados tab */}
      {tab === 'certificados' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {certificates.length === 0 ? (
            <div className="py-16 text-center">
              <Award size={28} className="mx-auto mb-3 opacity-30" style={{ color: 'var(--text-faint)' }} />
              <p style={{ color: 'var(--text-faint)' }}>Sin certificados aún</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {certificates.map((c, i) => {
                const expired = c.expires && c.expires < new Date().toISOString().split('T')[0]
                return (
                  <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                    className="terra-card p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: expired ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)', border: `1px solid ${expired ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.25)'}` }}>
                        <Award size={15} style={{ color: expired ? '#FCA5A5' : '#FCD34D' }} />
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={expired
                          ? { background: 'rgba(239,68,68,0.1)', color: '#FCA5A5' }
                          : { background: 'rgba(16,185,129,0.1)', color: '#6EE7B7' }}>
                        {expired ? 'Vencido' : 'Vigente'}
                      </span>
                    </div>
                    <div className="font-semibold text-sm mb-1" style={{ color: 'var(--text)' }}>{c.course}</div>
                    <div className="text-[10px] space-y-0.5" style={{ color: 'var(--text-faint)' }}>
                      <div className="flex items-center gap-1"><FileText size={9} /> Código: <span className="font-mono">{c.code}</span></div>
                      <div className="flex items-center gap-1"><Calendar size={9} /> Emitido: {fmtDate(c.issued)}</div>
                      {c.expires && <div className="flex items-center gap-1"><Calendar size={9} /> Vence: {fmtDate(c.expires)}</div>}
                      {c.score !== null && (
                        <div className="flex items-center gap-1">
                          <Star size={9} className="text-amber-400" /> Nota: {c.score}%
                        </div>
                      )}
                      {c.duration && <div className="flex items-center gap-1"><Clock size={9} /> {c.duration}</div>}
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </motion.div>
      )}
    </div>
  )
}
