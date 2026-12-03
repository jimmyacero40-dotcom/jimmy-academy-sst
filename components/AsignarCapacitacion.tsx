'use client'

// ─── Asignar una capacitación a personas ──────────────────────────────
// Vía corta a lo que ya hacían los Perfiles de Formación. Para capacitar a
// seis personas de un área había que crear un perfil, meterles el curso y
// asignarles el perfil. Aquí se elige el curso, se marcan las personas y se
// dice en qué mes.
//
// No reemplaza a los Perfiles: esos siguen sirviendo para lo que le toca a un
// cargo siempre. Esto es para lo puntual.
// ──────────────────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import ConfirmarEnvio from '@/components/ConfirmarEnvio'
import { DIAS_POR_DEFECTO, calcularCierre } from '@/lib/ventana'
import {
  X, Search, Check, ChevronRight, ChevronLeft, Loader2, GraduationCap,
  Users, CalendarDays, CheckCircle2, AlertCircle,
} from 'lucide-react'

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const MODALIDADES = [
  { id: 'presencial', label: 'Presencial' },
  { id: 'virtual', label: 'Virtual' },
  { id: 'mixta', label: 'Mixta' },
]

interface Curso { id: number; title: string; category?: string | null; duration?: string | null; status?: string | null }
interface Persona {
  id: string; name: string; cedula: string; cargo: string
  area_name: string; area_id: string; sede: string
  correo: string
  grupos: { id: string; name: string }[]
}
/** Otra vez que esta misma capacitación se programó, y en qué quedó. */
interface Ronda {
  id: string; mes: string; fecha: string | null; cierra: string | null
  estado: string; abierta: boolean
  asignados: number; asistieron: number; enCurso: number
  pendientes: number; noAsistieron: number
}

/**
 * Lo que ya pasó con esta capacitación, dicho antes de armar otra ronda.
 *
 * Si hay una abierta, armar otra encima casi siempre es un error -se duplica
 * la lista y nadie sabe cuál vale-. Si todas están cerradas, esto es un
 * refuerzo y está bien, pero conviene ver cómo fue la vez pasada.
 */
function Rondas({ rondas }: { rondas: Ronda[] }) {
  if (!rondas.length) return null
  const abiertas = rondas.filter(r => r.abierta)
  const grave = abiertas.length > 0
  const color = grave ? 'var(--warning)' : 'var(--text-dim)'

  return (
    <div className="rounded-xl p-3 mb-4"
      style={{ background: grave ? 'var(--warning)0C' : 'var(--bg-elevated)',
               border: `1px solid ${grave ? 'var(--warning)40' : 'var(--border)'}` }}>
      <div className="text-xs font-semibold mb-2" style={{ color }}>
        {grave
          ? 'Ojo: esta capacitación ya está programada y la ronda sigue abierta'
          : 'Esta capacitación ya se dictó antes. Lo de ahora sería un refuerzo.'}
      </div>
      <div className="space-y-1">
        {rondas.map(r => (
          <div key={r.id} className="text-xs" style={{ color: 'var(--text-dim)' }}>
            <strong style={{ color: 'var(--text)' }}>{r.mes}</strong>
            {' · '}{r.asistieron} de {r.asignados} asistieron
            {r.enCurso > 0 && `, ${r.enCurso} en curso`}
            {r.pendientes > 0 && `, ${r.pendientes} sin ir`}
            {r.noAsistieron > 0 && `, ${r.noAsistieron} no asistieron`}
            {' · '}
            <span style={{ color: r.abierta ? 'var(--warning)' : 'var(--text-dim)' }}>
              {r.abierta ? 'abierta' : 'cerrada'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * El marco de afuera. Declarado aquí y no dentro del componente para que React
 * no lo trate como un tipo nuevo en cada pintada: si lo hiciera, la lista se
 * volvería a montar y el buscador perdería el cursor en cada letra.
 */
function Marco({ variante, children }: {
  variante: 'modal' | 'panel'
  children: React.ReactNode
}) {
  if (variante === 'panel') {
    return <div className="flex flex-col h-full overflow-hidden">{children}</div>
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      // El fondo ya no cierra: aquí se llenan tres pasos de un formulario y
      // un clic al lado los borraba todos sin preguntar. Se sale por la equis
      // o por Cancelar.
      style={{ background: 'rgba(0,0,0,0.55)' }}>
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
        {children}
      </motion.div>
    </div>
  )
}

/** Una fecha como se lee de un vistazo: «12 jun 2026». */
function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return 'antes'
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function AsignarCapacitacion({
  abierto, onCerrar, onListo,
  mesInicial,
  personaFijada,
  cursoFijado,
  planItemId,
  fechaInicial,
  publicoInicial,
  variante = 'modal',
}: {
  abierto: boolean
  onCerrar: () => void
  /** Se llama tras asignar, para que la pantalla de atrás se refresque. */
  onListo?: (resultado?: any) => void
  /** Mes preseleccionado, cuando se abre desde un mes del Plan Anual. */
  mesInicial?: number
  /** Al abrirlo desde la ficha de alguien: esa persona ya viene elegida. */
  personaFijada?: { id: string; name: string }
  /**
   * Abierto desde una capacitación del calendario: el curso ya está decidido,
   * así que el paso de elegir curso sobra y quedan Personas → Fecha.
   */
  cursoFijado?: Curso
  /**
   * El ítem del plan al que se enganchan las inscripciones. Con él, el panel
   * trabaja en modo edición: los que ya están vienen marcados y desmarcarlos
   * los retira.
   */
  planItemId?: string
  fechaInicial?: string
  /**
   * A quién iba dirigida la capacitación en el plan. Si todavía no tiene a
   * nadie asignado, sirve de punto de partida -y se puede ajustar-.
   */
  publicoInicial?: { tipo: string; id: string | null }[]
  /** 'panel' lo dibuja dentro de la barra lateral, sin ventana propia. */
  variante?: 'modal' | 'panel'
}) {
  const [paso, setPaso] = useState(cursoFijado ? 2 : 1)
  const [cursos, setCursos] = useState<Curso[]>([])
  const [personas, setPersonas] = useState<Persona[]>([])
  // Quién la tiene y en qué va. El estado importa: lo completado no se retira.
  const [estadoDe, setEstadoDe] = useState<Record<string, string>>({})
  // Quién ya la hizo alguna vez, con cuándo y con qué nota.
  const [yaHecha, setYaHecha] = useState<Record<string, { cuando: string | null; nota: number | null }>>({})
  const [modo, setModo] = useState<'asignar' | 'retirar'>('asignar')
  const [cargando, setCargando] = useState(true)

  const [curso, setCurso] = useState<Curso | null>(cursoFijado ?? null)
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  /** Quién está asignado a este ítem del plan y en qué va. Solo en edición. */
  const [estadoItem, setEstadoItem] = useState<Record<string, string>>({})
  const [yaEstaban, setYaEstaban] = useState<Set<string>>(new Set())
  // Avisarle a quien acaba de quedar asignado es lo normal, así que viene
  // marcado. A quien ya estaba no se le escribe por haber tocado la lista.
  const [notificar, setNotificar] = useState(false)
  const [verMensaje, setVerMensaje] = useState(false)
  // Quién ya tiene otra capacitación ese mismo día.
  const [choques, setChoques] = useState<{ user_id: string; nombre: string; curso: string }[]>([])
  const [mes, setMes] = useState(mesInicial ?? new Date().getMonth() + 1)
  const [fecha, setFecha] = useState(fechaInicial ?? '')
  const [modalidad, setModalidad] = useState('presencial')
  const [responsable, setResponsable] = useState('')
  const [dias, setDias] = useState(String(DIAS_POR_DEFECTO))
  const [periodicidad, setPeriodicidad] = useState('once')
  const [obligatoria, setObligatoria] = useState(true)
  const [esReinduccion, setEsReinduccion] = useState(false)
  const [observaciones, setObservaciones] = useState('')

  /** Hasta cuándo quedaría abierta, para verlo antes de guardar. */
  const cierreCalculado = useMemo(() => {
    const f = calcularCierre(fecha || null, dias === '' ? null : Number(dias))
    return f ? new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' }) : null
  }, [fecha, dias])

  const [buscaCurso, setBuscaCurso] = useState('')
  const [busca, setBusca] = useState('')
  const [fCargo, setFCargo] = useState('')
  const [fArea, setFArea] = useState('')
  const [fSede, setFSede] = useState('')
  const [fGrupo, setFGrupo] = useState('')

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState<any>(null)

  // ── Datos ──
  useEffect(() => {
    if (!abierto) return
    setCargando(true)
    Promise.all([
      fetch('/api/trainings').then(r => r.ok ? r.json() : []),
      fetch('/api/users').then(r => r.ok ? r.json() : []),
    ]).then(([cs, us]: any[]) => {
      setCursos((cs ?? []).filter((c: Curso) => (c.status ?? 'activo') !== 'archivado'))
      setPersonas((us ?? []).map((u: any) => ({
        id: u.id, name: u.name, cedula: u.cedula ?? '',
        cargo: u.cargo ?? '', area_name: u.area ?? '', area_id: u.area_id ?? '',
        sede: u.sede ?? '',
        correo: u.correo ?? '',
        grupos: (u.user_groups ?? []).map((g: any) => g.groups).filter(Boolean),
      })))
      setCargando(false)
    }).catch(() => setCargando(false))
  }, [abierto])

  // Lo que el perfil ya sabe: a quién le toca esta capacitación y desde qué
  // perfiles. Es lo que se pre-marca para no volver a escogerlo a mano.
  const [porPerfil, setPorPerfil] = useState<{
    userIds: string[]
    perfiles: { id: string; name: string; personas: number }[]
  }>({ userIds: [], perfiles: [] })
  const [perfilLeido, setPerfilLeido] = useState(false)

  useEffect(() => {
    if (!curso) { setPorPerfil({ userIds: [], perfiles: [] }); setPerfilLeido(false); return }
    let vigente = true
    setPerfilLeido(false)
    fetch(`/api/asignaciones/por-perfil?training_id=${curso.id}`)
      .then(r => r.ok ? r.json() : { userIds: [], perfiles: [] })
      .then(d => { if (vigente) setPorPerfil({ userIds: d.userIds ?? [], perfiles: d.perfiles ?? [] }) })
      .catch(() => { if (vigente) setPorPerfil({ userIds: [], perfiles: [] }) })
      .finally(() => { if (vigente) setPerfilLeido(true) })
    return () => { vigente = false }
  }, [curso])

  // Quién ya la tiene este año: se consulta al elegir el curso.
  useEffect(() => {
    if (!curso) { setEstadoDe({}); return }
    fetch(`/api/asignaciones?training_id=${curso.id}`)
      .then(r => r.ok ? r.json() : [])
      .then((d: any[]) => {
        // Solo cuenta lo de rondas que siguen abiertas. Si la ronda de donde
        // viene ya se cerró, esa persona está libre y se le puede asignar un
        // refuerzo sin que la bloquee una capacitación de hace meses.
        const m: Record<string, string> = {}
        for (const e of d) if (e.vigente !== false) m[e.user_id] = e.status
        setEstadoDe(m)

        // Quién ya hizo esta capacitación alguna vez, aunque haya sido en
        // otra ronda o en otro año. No bloquea —una reinducción se repite a
        // propósito— pero tiene que verse antes de volver a asignarla.
        const hechas: Record<string, { cuando: string | null; nota: number | null }> = {}
        for (const e of d) {
          if (e.status !== 'completed') continue
          const previa = hechas[e.user_id]
          const cuando = e.completed_at ?? e.created_at ?? null
          if (!previa || (cuando ?? '') > (previa.cuando ?? '')) {
            hechas[e.user_id] = { cuando, nota: e.score ?? null }
          }
        }
        setYaHecha(hechas)
      })
      .catch(() => { setEstadoDe({}); setYaHecha({}) })
  }, [curso])

  // Las otras veces que esta capacitación se programó, para avisar antes de
  // armar otra ronda encima.
  const [rondas, setRondas] = useState<Ronda[]>([])
  useEffect(() => {
    if (!curso) { setRondas([]); return }
    const url = `/api/asignaciones/rondas?training_id=${curso.id}` +
      (planItemId ? `&excluir=${planItemId}` : '')
    fetch(url)
      .then(r => r.ok ? r.json() : { rondas: [] })
      .then(d => setRondas(d.rondas ?? []))
      .catch(() => setRondas([]))
  }, [curso, planItemId])

  const yaLaTienen = useMemo(() => new Set(Object.keys(estadoDe)), [estadoDe])

  // Modo edición: los que ya están asignados a esta capacitación del plan
  // vienen marcados, y quitarles el chulo los retira al guardar.
  const edicion = !!planItemId
  const [asignadosLeidos, setAsignadosLeidos] = useState(false)
  const publicoAplicado = useRef(false)

  useEffect(() => {
    if (!abierto || !planItemId) return
    fetch(`/api/asignaciones?plan_item_id=${planItemId}`)
      .then(r => r.ok ? r.json() : [])
      .then((d: any[]) => {
        const m: Record<string, string> = {}
        for (const e of d) m[e.user_id] = e.status
        setEstadoItem(m)
        setYaEstaban(new Set(d.map(e => e.user_id)))
        // Vacía no se toca: esta respuesta y la lista de personas llegan cada
        // una por su lado, y si esta llegaba de última borraba la propuesta
        // del público que ya se había marcado.
        if (d.length) setElegidos(new Set(d.map(e => e.user_id)))
      })
      .catch(() => setEstadoItem({}))
      .finally(() => setAsignadosLeidos(true))
  }, [abierto, planItemId])

  // Sin nadie asignado todavía, se parte del público que decía el plan -toda
  // la empresa, un área, un grupo-. Es una propuesta: se desmarca lo que no
  // corresponda y nada se guarda hasta pulsar Guardar.
  useEffect(() => {
    if (!edicion || !asignadosLeidos || !perfilLeido || publicoAplicado.current) return
    if (yaEstaban.size > 0 || personas.length === 0) return
    publicoAplicado.current = true

    const ids = new Set<string>()

    // Manda el perfil. Si la capacitación está en la plantilla de algún perfil,
    // su gente es la propuesta: eso es lo que el usuario ya definió sobre a
    // quién le toca, y es más fino que el "toda la empresa" del plan.
    const conocidos = new Set(personas.map(p => p.id))
    for (const id of porPerfil.userIds) if (conocidos.has(id)) ids.add(id)
    if (ids.size) { setElegidos(ids); return }

    // Sin perfil que lo diga, se parte del público que traía el plan.
    for (const t of publicoInicial ?? []) {
      if (t.tipo === 'all') personas.forEach(p => ids.add(p.id))
      else if (t.tipo === 'area' && t.id) personas.filter(p => p.area_id === t.id).forEach(p => ids.add(p.id))
      else if (t.tipo === 'group' && t.id) personas.filter(p => p.grupos.some(g => g.id === t.id)).forEach(p => ids.add(p.id))
      else if (t.tipo === 'user' && t.id) ids.add(t.id)
    }
    if (ids.size) setElegidos(ids)
  }, [edicion, asignadosLeidos, perfilLeido, yaEstaban, personas, publicoInicial, porPerfil])

  useEffect(() => { if (cursoFijado) setCurso(cursoFijado) }, [cursoFijado])
  useEffect(() => { if (fechaInicial !== undefined) setFecha(fechaInicial) }, [fechaInicial])

  // Abierto desde la ficha de alguien: esa persona va elegida y el paso de
  // personas se salta, porque ya está decidido a quién se le asigna.
  useEffect(() => {
    if (abierto && personaFijada) setElegidos(new Set([personaFijada.id]))
  }, [abierto, personaFijada])

  const reiniciar = () => {
    setPaso(cursoFijado ? 2 : 1)
    setCurso(cursoFijado ?? null); setError(''); setResultado(null)
    setElegidos(cursoFijado ? new Set(yaEstaban) : personaFijada ? new Set([personaFijada.id]) : new Set())
    setBusca(''); setBuscaCurso(''); setFCargo(''); setFArea(''); setFSede(''); setFGrupo('')
  }

  const cerrar = () => { reiniciar(); onCerrar() }

  // ── Listas filtradas ──
  const cursosFiltrados = useMemo(() => {
    const q = buscaCurso.trim().toLowerCase()
    if (!q) return cursos
    return cursos.filter(c => `${c.title} ${c.category ?? ''}`.toLowerCase().includes(q))
  }, [cursos, buscaCurso])

  const opciones = useMemo(() => ({
    cargos: [...new Set(personas.map(p => p.cargo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    areas: [...new Map(personas.filter(p => p.area_id).map(p => [p.area_id, p.area_name])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'es')),
    sedes: [...new Set(personas.map(p => p.sede).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    grupos: [...new Map(personas.flatMap(p => p.grupos).map(g => [g.id, g.name])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'es')),
  }), [personas])

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return personas.filter(p => {
      if (q && !`${p.name} ${p.cedula} ${p.cargo}`.toLowerCase().includes(q)) return false
      if (fCargo && p.cargo !== fCargo) return false
      if (fArea && p.area_id !== fArea) return false
      if (fSede && p.sede !== fSede) return false
      if (fGrupo && !p.grupos.some(g => g.id === fGrupo)) return false
      return true
    })
  }, [personas, busca, fCargo, fArea, fSede, fGrupo])

  /**
   * Quién se puede marcar, según lo que se esté haciendo.
   *  - Asignando: quien todavía no la tiene.
   *  - Retirando: quien la tiene pendiente o en curso. Lo ya completado no,
   *    porque esa persona hizo la capacitación y su constancia es soporte.
   */
  const marcables = useMemo(() => filtradas.filter(p => {
    if (edicion) return estadoItem[p.id] !== 'completed'
    return modo === 'asignar'
      ? !yaLaTienen.has(p.id)
      : estadoDe[p.id] === 'pending' || estadoDe[p.id] === 'in_progress'
  }), [filtradas, yaLaTienen, estadoDe, estadoItem, edicion, modo])

  /** Por qué alguien no se puede marcar. Vacío = sí se puede. */
  const motivoBloqueo = (id: string): string => {
    // Editando, la lista es la de esta capacitación: se marca y se desmarca a
    // voluntad. Lo único intocable es lo ya hecho.
    if (edicion) return estadoItem[id] === 'completed' ? 'Ya la hizo' : ''
    if (modo === 'asignar') return yaLaTienen.has(id) ? 'Ya la tiene' : ''
    if (estadoDe[id] === 'completed') return 'Ya la completó'
    return yaLaTienen.has(id) ? '' : 'No la tiene'
  }
  const todasMarcadas = marcables.length > 0 && marcables.every(p => elegidos.has(p.id))

  /** De los elegidos, quiénes ya hicieron esta capacitación antes. */
  const repetidos = useMemo(() => personas
    .filter(p => elegidos.has(p.id) && yaHecha[p.id])
    .map(p => ({ id: p.id, name: p.name, ...yaHecha[p.id] })),
  [personas, elegidos, yaHecha])

  const alternarTodas = () => {
    setElegidos(prev => {
      const n = new Set(prev)
      if (todasMarcadas) marcables.forEach(p => n.delete(p.id))
      else marcables.forEach(p => n.add(p.id))
      return n
    })
  }

  const alternar = (id: string) => {
    if (motivoBloqueo(id)) return
    setElegidos(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  // A qué perfiles pertenece la gente elegida, para ofrecer meter el curso en
  // su plantilla y no tener que ir aparte a Perfiles a hacerlo otra vez.
  const [perfilesDeLaGente, setPerfilesDeLaGente] = useState<
    { id: string; name: string; personas: number; yaLaTiene: boolean }[]>([])
  const [perfilesElegidos, setPerfilesElegidos] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (paso !== 3 || !curso || elegidos.size === 0 || modo === 'retirar') {
      setPerfilesDeLaGente([]); return
    }
    let vigente = true
    fetch(`/api/asignaciones/por-perfil?training_id=${curso.id}&user_ids=${[...elegidos].join(',')}`)
      .then(r => r.ok ? r.json() : { perfilesDeLaGente: [] })
      .then(d => {
        if (!vigente) return
        const lista = d.perfilesDeLaGente ?? []
        setPerfilesDeLaGente(lista)
        // Vienen marcados los que todavía no la tienen: es lo que el usuario
        // iba a hacer de todos modos, y se puede desmarcar.
        setPerfilesElegidos(new Set(lista.filter((p: any) => !p.yaLaTiene).map((p: any) => p.id)))
      })
      .catch(() => { if (vigente) setPerfilesDeLaGente([]) })
    return () => { vigente = false }
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [paso, curso, modo, [...elegidos].sort().join(',')])

  // Se consulta al llegar al paso de la fecha, no en cada tecla.
  useEffect(() => {
    if (paso !== 3 || !fecha) { setChoques([]); return }
    let vigente = true
    fetch(`/api/asignaciones/choques?fecha=${fecha}${planItemId ? `&excluir=${planItemId}` : ''}`)
      .then(r => r.ok ? r.json() : [])
      .then(d => { if (vigente) setChoques(Array.isArray(d) ? d : []) })
      .catch(() => { if (vigente) setChoques([]) })
    return () => { vigente = false }
  }, [paso, fecha, planItemId])

  const choquesElegidos = useMemo(
    () => choques.filter(c => elegidos.has(c.user_id)),
    [choques, elegidos])

  // Los que no estaban antes: son los únicos a los que se avisaría.
  const nuevos = useMemo(
    () => personas.filter(p => elegidos.has(p.id) && !yaEstaban.has(p.id)),
    [personas, elegidos, yaEstaban])
  const nuevosSinCorreo = useMemo(() => nuevos.filter(p => !p.correo.includes('@')), [nuevos])

  const nombresElegidos = useMemo(
    () => personas.filter(p => elegidos.has(p.id)).map(p => p.name),
    [personas, elegidos])

  // ── Guardar ──
  const retirar = async () => {
    setGuardando(true); setError('')
    try {
      const r = await fetch('/api/asignaciones', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ training_id: curso!.id, user_ids: [...elegidos] }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d.error || 'No fue posible retirar'); return }
      setResultado({ ...d, retiro: true, curso: curso!.title })
      onListo?.()
    } catch {
      setError('Error de conexión')
    } finally {
      setGuardando(false)
    }
  }

  // El aviso final antes de que salgan correos.
  const [confirmandoEnvio, setConfirmandoEnvio] = useState(false)

  const asignar = async () => {
    setGuardando(true); setError('')
    try {
      const r = await fetch('/api/asignaciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          training_id: curso!.id,
          user_ids: [...elegidos],
          month: mes,
          scheduled_date: fecha || null,
          modalidad,
          responsable,
          dias_vigencia: dias === '' ? null : Number(dias),
          periodicity: periodicidad,
          required: obligatoria,
          reinduccion: esReinduccion,
          observaciones: observaciones.trim() || null,
          // Editando una capacitación del calendario, la lista que se ve es la
          // lista que queda: lo desmarcado se retira.
          ...(planItemId ? { plan_item_id: planItemId, sincronizar: true } : {}),
          notificar: notificar && nuevos.length > 0,
        }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d.error || 'No fue posible asignar'); return }

      // El perfil se alimenta con la misma acción: lo que se asignó queda en
      // la plantilla de esos perfiles, para quien entre mañana.
      const aPerfiles = [...perfilesElegidos]
      let enPerfiles = 0
      if (aPerfiles.length) {
        const rp = await fetch('/api/asignaciones/por-perfil', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ training_id: curso!.id, profile_ids: aPerfiles }),
        })
        if (rp.ok) enPerfiles = (await rp.json()).agregados ?? 0
      }

      setResultado({ ...d, edicion, enPerfiles })
      onListo?.(d)
    } catch {
      setError('Error de conexión')
    } finally {
      setGuardando(false)
    }
  }

  if (!abierto) return null

  const inp = 'w-full text-xs rounded-lg px-3 py-2 outline-none'
  const estiloInp: React.CSSProperties = {
    background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)',
  }

  // El paso de personas se salta cuando se abre desde la ficha de alguien, y
  // el de la capacitación cuando ya se sabe cuál es.
  const pasos = cursoFijado
    ? [{ n: 2, label: 'Personas' }, { n: 3, label: 'Fecha' }]
    : personaFijada
      ? [{ n: 1, label: 'Capacitación' }, { n: 3, label: 'Fecha' }]
      : [{ n: 1, label: 'Capacitación' }, { n: 2, label: 'Personas' }, { n: 3, label: 'Fecha' }]

  const siguiente = () => setPaso(p => (p === 1 && personaFijada ? 3 : p + 1))
  const anterior = () => setPaso(p => (p === 3 && personaFijada ? 1 : p - 1))
  const esPrimerPaso = paso === pasos[0].n

  return (
    <Marco variante={variante}>

        {/* ── Encabezado ── */}
        {/* En el panel lo pone la barra lateral, con la ficha de la
            capacitación: aquí sobraría. */}
        {variante === 'modal' && (
        <div className="px-4 sm:px-5 py-3.5 flex items-center gap-3"
          style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--primary-dim)' }}>
            <GraduationCap size={17} style={{ color: 'var(--primary)' }} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm sm:text-base" style={{ color: 'var(--text)' }}>
              {modo === 'retirar' ? 'Retirar capacitación' : 'Asignar capacitación'}
            </h3>
            <p className="text-[11px] truncate" style={{ color: 'var(--text-dim)' }}>
              {personaFijada ? `Para ${personaFijada.name}` : 'Elige el curso, las personas y el mes'}
            </p>
          </div>
          <button onClick={cerrar} style={{ color: 'var(--text-dim)' }}><X size={18} /></button>
        </div>
        )}

        {/* ── Pasos ── */}
        {!resultado && (
          <div className="px-4 sm:px-5 py-2.5 flex items-center gap-2 overflow-x-auto"
            style={{ borderBottom: '1px solid var(--border)' }}>
            {pasos.map((s, i) => (
              <div key={s.n} className="flex items-center gap-2 flex-shrink-0">
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                  style={paso === s.n
                    ? { background: 'var(--primary)', color: '#fff' }
                    : { background: paso > s.n ? 'var(--primary-dim)' : 'var(--bg-card)', color: paso > s.n ? 'var(--primary)' : 'var(--text-faint)' }}>
                  {paso > s.n ? <Check size={11} /> : <span>{i + 1}</span>}
                  {s.label}
                </div>
                {i < pasos.length - 1 && <ChevronRight size={12} style={{ color: 'var(--text-faint)' }} />}
              </div>
            ))}
          </div>
        )}

        {/* ── Cuerpo ── */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
          {cargando ? (
            <div className="py-20 flex flex-col items-center gap-3">
              <Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} />
              <span className="text-xs" style={{ color: 'var(--text-dim)' }}>Cargando…</span>
            </div>
          ) : resultado ? (
            /* ══ Listo ══ */
            <div className="py-10 text-center">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ background: 'rgba(16,185,129,0.14)' }}>
                <CheckCircle2 size={30} style={{ color: '#10B981' }} />
              </div>
              <h4 className="font-bold text-lg mb-1" style={{ color: 'var(--text)' }}>
                {resultado.retiro
                  ? (resultado.retiradas === 1 ? 'Capacitación retirada' : `${resultado.retiradas} capacitaciones retiradas`)
                  : resultado.edicion
                    ? `${resultado.total} ${resultado.total === 1 ? 'persona asignada' : 'personas asignadas'}`
                    : (resultado.asignadas === 1 ? 'Capacitación asignada' : `${resultado.asignadas} capacitaciones asignadas`)}
              </h4>
              <p className="text-xs mb-1" style={{ color: 'var(--text-dim)' }}>
                {resultado.curso}
                {resultado.retiro ? '' : ` · ${fecha ? fecha.split('-').reverse().join('/') : MESES[mes - 1]}`}
              </p>
              {resultado.edicion && (resultado.asignadas > 0 || resultado.retiradas > 0) && (
                <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  {[resultado.asignadas ? `${resultado.asignadas} nueva${resultado.asignadas === 1 ? '' : 's'}` : '',
                    resultado.retiradas ? `${resultado.retiradas} retirada${resultado.retiradas === 1 ? '' : 's'}` : '']
                    .filter(Boolean).join(' · ')}
                </p>
              )}
              {!resultado.retiro && resultado.yaLaTenian > 0 && (
                <p className="text-[11px]" style={{ color: '#F59E0B' }}>
                  {resultado.yaLaTenian} ya la tenían y se dejaron como estaban.
                </p>
              )}
              {resultado.retiro && resultado.conservadas > 0 && (
                <p className="text-[11px]" style={{ color: '#F59E0B' }}>
                  {resultado.conservadas} ya la habían completado y se conservaron.
                </p>
              )}
              {!!resultado.enPerfiles && (
                <p className="text-[11px]" style={{ color: '#10B981' }}>
                  Quedó en {resultado.enPerfiles} {resultado.enPerfiles === 1 ? 'perfil' : 'perfiles'}, así que
                  al que entre con ese cargo también le va a tocar.
                </p>
              )}
              {/* Qué pasó con los correos: se dice tal cual, sin dar por
                  enviado lo que no salió. */}
              {resultado.correos && (
                <p className="text-[11px]" style={{ color: resultado.correos.fallos?.length ? '#F59E0B' : '#10B981' }}>
                  {resultado.correos.enviados > 0
                    ? `Se avisó por correo a ${resultado.correos.enviados} ${resultado.correos.enviados === 1 ? 'persona' : 'personas'}.`
                    : 'No salió ningún correo.'}
                  {!!resultado.correos.fallos?.length && ` ${resultado.correos.fallos.length} sin enviar: ${resultado.correos.fallos[0].motivo}`}
                </p>
              )}
              <p className="text-[11px] mt-3" style={{ color: 'var(--text-faint)' }}>
                {resultado.retiro
                  ? 'Ya no les figura en su plan de formación.'
                  : `Ya aparece en el Plan Anual de ${MESES[mes - 1]} y en la ficha de cada persona.`}
              </p>
            </div>
          ) : paso === 1 ? (
            /* ══ 1. Capacitación ══ */
            <div className="space-y-3">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-faint)' }} />
                <input value={buscaCurso} onChange={e => setBuscaCurso(e.target.value)}
                  placeholder="Buscar capacitación…" className={`${inp} pl-8`} style={estiloInp} />
              </div>
              {cursosFiltrados.length === 0 ? (
                <p className="text-xs text-center py-10" style={{ color: 'var(--text-faint)' }}>
                  No hay capacitaciones que coincidan.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2">
                  {cursosFiltrados.map(c => {
                    const activa = curso?.id === c.id
                    return (
                      <button key={c.id} onClick={() => setCurso(c)}
                        className="text-left p-3 rounded-xl transition-all"
                        style={activa
                          ? { background: 'var(--primary-dim)', border: '1px solid var(--primary-border)' }
                          : { background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                        <div className="flex items-start gap-2">
                          {activa && <Check size={14} className="flex-shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />}
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight"
                              style={{ color: activa ? 'var(--primary)' : 'var(--text)' }}>{c.title}</p>
                            <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                              {[c.category, c.duration].filter(Boolean).join(' · ') || 'Sin categoría'}
                            </p>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ) : paso === 2 ? (
            /* ══ 2. Personas ══ */
            <div className="space-y-3">
              <Rondas rondas={rondas} />
              {/* Asignar y retirar son la misma operación al revés, así que
                  viven en el mismo sitio: equivocarse al asignar se arregla
                  donde se asignó. */}
              {!personaFijada && !edicion && (
                <div className="flex gap-1.5">
                  {([['asignar', 'Asignar'], ['retirar', 'Retirar']] as const).map(([id, label]) => (
                    <button key={id} onClick={() => { setModo(id); setElegidos(new Set()) }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                      style={modo === id
                        ? { background: id === 'retirar' ? '#EF4444' : 'var(--primary)', color: '#fff' }
                        : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                      {label}
                    </button>
                  ))}
                  <span className="text-[11px] self-center ml-1" style={{ color: 'var(--text-faint)' }}>
                    {modo === 'asignar'
                      ? 'Marca a quienes deben hacerla.'
                      : 'Marca a quienes se les asignó por error. Lo ya completado no se retira.'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1" style={{ minWidth: 180 }}>
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-faint)' }} />
                  <input value={busca} onChange={e => setBusca(e.target.value)}
                    placeholder="Nombre, cédula o cargo…" className={`${inp} pl-8`} style={estiloInp} />
                </div>
                <select value={fCargo} onChange={e => setFCargo(e.target.value)} className={inp} style={{ ...estiloInp, maxWidth: 160 }}>
                  <option value="">Todos los cargos</option>
                  {opciones.cargos.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={fArea} onChange={e => setFArea(e.target.value)} className={inp} style={{ ...estiloInp, maxWidth: 150 }}>
                  <option value="">Todas las áreas</option>
                  {opciones.areas.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
                <select value={fSede} onChange={e => setFSede(e.target.value)} className={inp} style={{ ...estiloInp, maxWidth: 140 }}>
                  <option value="">Todas las sedes</option>
                  {opciones.sedes.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={fGrupo} onChange={e => setFGrupo(e.target.value)} className={inp} style={{ ...estiloInp, maxWidth: 150 }}>
                  <option value="">Todos los grupos</option>
                  {opciones.grupos.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
              </div>

              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                {/* Encabezado: marcar todas las filtradas */}
                <div className="flex items-center gap-3 px-3 py-2"
                  style={{ background: 'var(--primary-dim)', borderBottom: '1px solid var(--border)' }}>
                  <input type="checkbox" checked={todasMarcadas} onChange={alternarTodas}
                    disabled={marcables.length === 0}
                    title="Seleccionar todos los filtrados"
                    className="w-4 h-4 rounded accent-blue-500 flex-shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-dim)' }}>
                    Seleccionar los {marcables.length} filtrados
                  </span>
                </div>

                <div className="max-h-[42vh] overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filtradas.length === 0 && (
                    <p className="text-xs text-center py-10" style={{ color: 'var(--text-faint)' }}>
                      Nadie coincide con esos filtros.
                    </p>
                  )}
                  {filtradas.map(p => {
                    const bloqueo = motivoBloqueo(p.id)
                    const tiene = !!bloqueo
                    const marcado = elegidos.has(p.id)
                    return (
                      <label key={p.id}
                        className={`flex items-center gap-3 px-3 py-2 ${tiene ? '' : 'cursor-pointer'}`}
                        style={{ opacity: tiene ? 0.45 : 1, background: marcado ? 'var(--primary-dim)' : 'transparent' }}>
                        <input type="checkbox" checked={marcado} disabled={tiene}
                          onChange={() => alternar(p.id)}
                          className="w-4 h-4 rounded accent-blue-500 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>{p.name}</p>
                          <p className="text-[10px] truncate" style={{ color: 'var(--text-faint)' }}>
                            {[p.cedula, p.cargo, p.area_name, p.sede].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        {/* Ya la hizo antes: no se bloquea —una reinducción
                            se repite a propósito— pero tiene que verse. */}
                        {!bloqueo && yaHecha[p.id] && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded flex-shrink-0"
                            title={`La completó el ${fechaCorta(yaHecha[p.id].cuando)}${yaHecha[p.id].nota != null ? ` con ${yaHecha[p.id].nota} puntos` : ''}`}
                            style={{ background: 'rgba(16,185,129,0.14)', color: '#10B981' }}>
                            Ya la hizo · {fechaCorta(yaHecha[p.id].cuando)}
                          </span>
                        )}
                        {bloqueo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded flex-shrink-0"
                            style={{ background: 'rgba(245,158,11,0.14)', color: '#F59E0B' }}>{bloqueo}</span>
                        )}
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* ══ 3. Fecha y confirmar ══ */
            <div className="space-y-4">
              {/* Antes de confirmar: a quién se le está volviendo a asignar
                  algo que ya hizo. No lo impide —la reinducción anual es
                  justamente repetirla— pero que no pase por descuido. */}
              {modo === 'asignar' && repetidos.length > 0 && (
                <div className="p-3 rounded-xl" style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }}>
                  <p className="text-xs font-bold flex items-center gap-1.5 mb-1" style={{ color: '#F59E0B' }}>
                    <AlertCircle size={13} />
                    {repetidos.length === 1
                      ? '1 de los elegidos ya hizo esta capacitación'
                      : `${repetidos.length} de los elegidos ya hicieron esta capacitación`}
                  </p>
                  <div className="space-y-0.5 mt-1.5">
                    {repetidos.map(r => (
                      <p key={r.id} className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                        <strong style={{ color: 'var(--text)' }}>{r.name}</strong>
                        {' — la completó el '}{fechaCorta(r.cuando)}
                        {r.nota != null ? ` con ${r.nota} puntos` : ''}
                      </p>
                    ))}
                  </div>
                  <p className="text-[10px] mt-2" style={{ color: 'var(--text-faint)' }}>
                    Si es una reinducción o un refuerzo, siga. Si fue por error, vuelva y desmárquelos.
                  </p>
                </div>
              )}

              {modo === 'retirar' && (
                <div className="flex items-start gap-2 text-xs p-3 rounded-xl"
                  style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#FCA5A5' }}>
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>Se les quita de su plan de formación. No borra nada de lo que ya hayan completado.</span>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3" hidden={modo === 'retirar'}>
                {/* Editando una capacitación del calendario el mes lo dicta la
                    fecha: dos campos que digan cosas distintas sobre el mismo
                    día es justo lo que hay que evitar. */}
                {!edicion && (
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Mes *</label>
                    <select value={mes} onChange={e => setMes(Number(e.target.value))} className={inp} style={estiloInp}>
                      {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Fecha {edicion
                      ? <span className="font-normal normal-case tracking-normal" style={{ color: 'var(--text-faint)' }}>(cambiarla mueve la capacitación en el calendario)</span>
                      : <span className="font-normal normal-case tracking-normal" style={{ color: 'var(--text-faint)' }}>(opcional)</span>}
                  </label>
                  <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} style={estiloInp} />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Modalidad</label>
                  <div className="flex gap-1.5">
                    {MODALIDADES.map(m => (
                      <button key={m.id} onClick={() => setModalidad(m.id)}
                        className="flex-1 text-[11px] font-semibold py-2 rounded-lg transition-all"
                        style={modalidad === m.id
                          ? { background: 'var(--primary)', color: '#fff' }
                          : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Responsable <span className="font-normal normal-case tracking-normal" style={{ color: 'var(--text-faint)' }}>(opcional)</span>
                  </label>
                  <input value={responsable} onChange={e => setResponsable(e.target.value)}
                    onBlur={e => setResponsable(e.target.value.toUpperCase())}
                    placeholder="QUIÉN LA DICTA" className={inp} style={estiloInp} />
                </div>

                {/* El plazo y el tipo, que antes solo se podían tocar después
                    de crear la ronda. Una ronda nacía sin cierre: no se
                    cerraba sola y el trabajador no sabía hasta cuándo tenía. */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Se cierra a los
                  </label>
                  <div className="flex items-center gap-2">
                    <input type="number" min={0} max={365} value={dias}
                      onChange={e => setDias(e.target.value)} className={inp} style={{ ...estiloInp, width: 90 }} />
                    <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>días · 0 = no se cierra</span>
                  </div>
                  {cierreCalculado && (
                    <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                      Queda abierta hasta el {cierreCalculado}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Periodicidad</label>
                  <select value={periodicidad} onChange={e => setPeriodicidad(e.target.value)} className={inp} style={estiloInp}>
                    <option value="once">Una vez</option>
                    <option value="monthly">Mensual</option>
                    <option value="quarterly">Trimestral</option>
                    <option value="semiannual">Semestral</option>
                    <option value="annual">Anual</option>
                  </select>
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
                    <input type="checkbox" checked={obligatoria} onChange={e => setObligatoria(e.target.checked)} />
                    Obligatoria
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
                    <input type="checkbox" checked={esReinduccion} onChange={e => setEsReinduccion(e.target.checked)} />
                    Es reinducción
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                    Observaciones <span className="font-normal normal-case tracking-normal" style={{ color: 'var(--text-faint)' }}>(opcional)</span>
                  </label>
                  <textarea value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2}
                    placeholder="Notas adicionales…" className={inp} style={{ ...estiloInp, resize: 'vertical' }} />
                </div>
              </div>

              {/* Resumen */}
              <div className="rounded-xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <GraduationCap size={13} style={{ color: 'var(--primary)' }} />
                  <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>{curso?.title}</span>
                </div>
                {modo === 'asignar' && (
                  <div className="flex items-center gap-2 mb-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    <CalendarDays size={12} /> {MESES[mes - 1]}{fecha ? ` · ${fecha.split('-').reverse().join('/')}` : ''} · {MODALIDADES.find(m => m.id === modalidad)?.label}
                  </div>
                )}
                <div className="flex items-start gap-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  <Users size={12} className="flex-shrink-0 mt-0.5" />
                  <span>{nombresElegidos.join(' · ') || 'Nadie seleccionado'}</span>
                </div>
              </div>

              {/* ── Que el perfil quede al día con la misma acción ── */}
              {modo === 'asignar' && perfilesDeLaGente.some(p => !p.yaLaTiene) && (
                <div className="rounded-xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--text)' }}>
                    Agregar también al perfil
                  </p>
                  <p className="text-[11px] mb-2.5 leading-relaxed" style={{ color: 'var(--text-faint)' }}>
                    Así queda en la plantilla y al que entre mañana con ese cargo también le va a tocar.
                  </p>
                  <div className="space-y-1.5">
                    {perfilesDeLaGente.map(p => (
                      <label key={p.id}
                        className={`flex items-center gap-2.5 ${p.yaLaTiene ? '' : 'cursor-pointer'}`}
                        style={{ opacity: p.yaLaTiene ? 0.5 : 1 }}>
                        <input type="checkbox" disabled={p.yaLaTiene}
                          checked={p.yaLaTiene || perfilesElegidos.has(p.id)}
                          onChange={e => setPerfilesElegidos(s => {
                            const n = new Set(s)
                            e.target.checked ? n.add(p.id) : n.delete(p.id)
                            return n
                          })}
                          className="w-4 h-4 rounded accent-blue-500 flex-shrink-0" />
                        <span className="text-xs" style={{ color: 'var(--text)' }}>{p.name}</span>
                        <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                          {p.personas} de los elegidos{p.yaLaTiene ? ' · ya la tiene' : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Dos capacitaciones el mismo día casi siempre es un descuido,
                  pero puede ser a propósito: se avisa, no se bloquea. */}
              {choquesElegidos.length > 0 && (
                <div className="flex items-start gap-2 text-xs p-3 rounded-xl"
                  style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', color: '#F59E0B' }}>
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <p className="font-bold">
                      {choquesElegidos.length === 1
                        ? 'Una persona ya tiene otra capacitación ese día'
                        : `${choquesElegidos.length} personas ya tienen otra capacitación ese día`}
                    </p>
                    <p className="mt-0.5">
                      {choquesElegidos.slice(0, 3).map(c => `${c.nombre} (${c.curso})`).join(' · ')}
                      {choquesElegidos.length > 3 && ` y ${choquesElegidos.length - 3} más`}
                    </p>
                  </div>
                </div>
              )}

              {/* ── Avisar por correo ── */}
              {modo === 'asignar' && nuevos.length > 0 && (
                <div className="rounded-xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={notificar} onChange={e => setNotificar(e.target.checked)}
                      className="w-4 h-4 rounded accent-blue-500 flex-shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                        Avisar por correo a {nuevos.length === 1 ? 'la persona nueva' : `las ${nuevos.length} personas nuevas`}
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                        {edicion && yaEstaban.size > 0
                          ? 'A quienes ya estaban asignados no se les vuelve a escribir.'
                          : 'Se les manda el tema, la fecha y la modalidad.'}
                      </p>
                    </div>
                  </label>

                  {notificar && nuevosSinCorreo.length > 0 && (
                    <p className="text-[11px] mt-2 pl-6 flex items-start gap-1.5" style={{ color: '#F59E0B' }}>
                      <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />
                      <span>
                        {nuevosSinCorreo.length === 1
                          ? `${nuevosSinCorreo[0].name} no tiene correo registrado, así que no le va a llegar. Queda asignada igual.`
                          : `${nuevosSinCorreo.length} de ellas no tienen correo registrado, así que no les va a llegar. Quedan asignadas igual.`}
                      </span>
                    </p>
                  )}

                  {notificar && (
                    <>
                      <button onClick={() => setVerMensaje(v => !v)}
                        className="text-[11px] font-semibold mt-2 pl-6 hover:underline"
                        style={{ color: 'var(--primary)' }}>
                        {verMensaje ? 'Ocultar el mensaje' : 'Ver el mensaje que les llega'}
                      </button>
                      {verMensaje && (
                        <div className="mt-2 ml-6 rounded-lg p-3 text-[11px] leading-relaxed"
                          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          <p className="font-bold mb-1.5" style={{ color: 'var(--text)' }}>
                            Asunto: Capacitación asignada: {curso?.title}
                          </p>
                          <p>Buen día, <b style={{ color: 'var(--text)' }}>{nuevos[0]?.name ?? 'NOMBRE'}</b>.</p>
                          <p className="mt-1">Se le asignó la siguiente capacitación:</p>
                          <p className="mt-1.5">
                            <b style={{ color: 'var(--text)' }}>Tema:</b> {curso?.title}<br />
                            <b style={{ color: 'var(--text)' }}>Fecha:</b> {fecha
                              ? new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
                              : 'Por confirmar'}<br />
                            <b style={{ color: 'var(--text)' }}>Modalidad:</b> {MODALIDADES.find(m => m.id === modalidad)?.label}
                          </p>
                          <p className="mt-1.5" style={{ color: 'var(--text-faint)' }}>
                            Su asistencia es parte del Sistema de Gestión de Seguridad y Salud en el Trabajo.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 text-xs p-2.5 rounded-lg"
                  style={{ background: 'rgba(239,68,68,0.1)', color: '#FCA5A5' }}>
                  <AlertCircle size={13} /> {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Pie ── */}
        <div className="px-4 sm:px-5 py-3 flex items-center gap-2 flex-wrap"
          style={{ borderTop: '1px solid var(--border)' }}>
          {resultado ? (
            <>
              <button onClick={reiniciar} className="px-3 py-2 rounded-lg text-xs font-semibold"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                Asignar otra
              </button>
              <button onClick={cerrar} className="ml-auto px-4 py-2 rounded-lg text-xs font-bold"
                style={{ background: 'var(--primary)', color: '#fff' }}>
                Cerrar
              </button>
            </>
          ) : (
            <>
              {!esPrimerPaso && (
                <button onClick={anterior} className="px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                  <ChevronLeft size={12} /> Atrás
                </button>
              )}
              {paso === 2 && (
                <span className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>
                  {elegidos.size} seleccionado{elegidos.size !== 1 ? 's' : ''}
                </span>
              )}
              <div className="ml-auto flex items-center gap-2">
                <button onClick={cerrar} className="px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                  Cancelar
                </button>
                {confirmandoEnvio && (
                  <ConfirmarEnvio
                    cuantos={nuevos.length}
                    que={`El aviso de ${curso?.title ?? 'la capacitación'}, con la fecha y la modalidad.`}
                    nombres={nuevos.map(p => p.name)}
                    enviando={guardando}
                    onCancelar={() => setConfirmandoEnvio(false)}
                    onConfirmar={() => { setConfirmandoEnvio(false); asignar() }}
                  />
                )}
                {paso < 3 ? (
                  <button onClick={siguiente} disabled={paso === 1 ? !curso : elegidos.size === 0}
                    className="px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                    style={{ background: 'var(--primary)', color: '#fff' }}>
                    Siguiente <ChevronRight size={12} />
                  </button>
                ) : (
                  <button onClick={() => {
                    if (modo === 'retirar') { retirar(); return }
                    // Si van a salir correos, se pregunta antes. Un correo no
                    // se puede devolver.
                    if (notificar && nuevos.length > 0) { setConfirmandoEnvio(true); return }
                    asignar()
                  }}
                    disabled={guardando || !curso || (elegidos.size === 0 && !edicion)}
                    className="px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                    style={{ background: modo === 'retirar' ? '#EF4444' : 'var(--primary)', color: '#fff' }}>
                    {guardando
                      ? <><Loader2 size={12} className="animate-spin" /> {modo === 'retirar' ? 'Retirando…' : 'Guardando…'}</>
                      : edicion
                        ? <><Check size={12} /> Guardar cambios</>
                        : <><Check size={12} /> {modo === 'retirar' ? 'Retirar a' : 'Asignar a'} {elegidos.size} {elegidos.size === 1 ? 'persona' : 'personas'}</>}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
    </Marco>
  )
}
