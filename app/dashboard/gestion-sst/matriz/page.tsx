'use client'

/**
 * La Matriz de Mejoras, dentro de la plataforma.
 *
 * Mismos campos que el Excel AVC-MT08, para que subir el PDF y bajar el Excel
 * sean la misma matriz. Las fotos no se guardan —pesan y ya están en el
 * archivo—; queda escrito dónde están.
 *
 * Aquí se trabaja cada hallazgo: se corrige, se le pone responsable y fecha
 * compromiso, y se agrupan los que son el mismo tema en un asunto del Radar.
 * Lo que se corrige aquí queda marcado y la siguiente carga del PDF lo respeta.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Table2, Loader2, AlertTriangle, Plus, X, Search, FileDown, Upload, Merge, CheckCircle,
  Users,
  Layers, Sparkles, Trash2, Check, ChevronRight, Radar as RadarIcon,
  Inbox, ArrowRightLeft, ClipboardCheck, FileText,
} from 'lucide-react'
import { RUTA_INSPECCIONES, RUTA_CONTRATISTAS } from '@/components/matriz/HallazgosComun'
import {
  COLUMNAS, OPCIONES, MESES, TRAMOS, hoyCol, mesDe,
  diasAbierta, diasAtraso, antiguedad, alertaDe, sugerirGrupos,
  type Registro, type GrupoSugerido,
} from '@/lib/matriz'
import { exportarMatrizMT08 } from '@/lib/matriz-excel'

interface AsuntoBreve { id: string; codigo: string | null; titulo: string }

interface ReportePendiente {
  id: string; codigo: string | null; fecha: string | null
  lugar: string | null; area: string | null; tipos: string[]
  descripcion: string | null; sugerencia: string | null; estado: string
  /** Hallazgos abiertos que se parecen, para no abrir un duplicado. */
  parecidos?: { numero: string; puntaje: number; descripcion: string | null; zona: string | null
    estado: string | null; responsable: string | null }[]
}

interface AsuntoSinPendientes {
  id: string; codigo: string | null; titulo: string
  situacion: string | null; total: number
}

const inp = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

const corto = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: '2-digit' })
}

export default function MatrizPage() {
  const [registros, setRegistros] = useState<Registro[]>([])
  const [asuntos, setAsuntos] = useState<AsuntoBreve[]>([])
  const [pendientes, setPendientes] = useState<ReportePendiente[]>([])
  const [pasando, setPasando] = useState<string | null>(null)
  const [siguiente, setSiguiente] = useState('R-01')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [empresa, setEmpresa] = useState('')
  // Los hallazgos de las inspecciones, antes de entrar a la matriz.
  const [porRevisar, setPorRevisar] = useState<number | null>(null)

  const [busca, setBusca] = useState('')
  const [fEstado, setFEstado] = useState('')
  const [fZona, setFZona] = useState('')
  const [fResponsable, setFResponsable] = useState('')
  const [fAsunto, setFAsunto] = useState('')

  const [abierto, setAbierto] = useState<Registro | null>(null)
  // El último hallazgo que se abrió: queda sombreado al volver a la lista, para
  // saber desde dónde seguir. Se guarda en la sesión para sobrevivir a recargas.
  const [ultimo, setUltimo] = useState<string | null>(null)
  useEffect(() => { setUltimo(sessionStorage.getItem('matriz-ultimo-abierto')) }, [])
  useEffect(() => { if (ultimo) sessionStorage.setItem('matriz-ultimo-abierto', ultimo) }, [ultimo])
  const abrirFila = (r: Registro) => { setUltimo(r.numero); setAbierto(r) }
  const [creando, setCreando] = useState(false)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [sugeridos, setSugeridos] = useState<GrupoSugerido[] | null>(null)
  /** Asuntos del Radar que se quedaron sin hallazgos abiertos. */
  const [porCerrar, setPorCerrar] = useState<AsuntoSinPendientes[]>([])
  /** Lo que los comités proponen y espera revisión. */
  const [solicitudes, setSolicitudes] = useState<any[]>([])
  /** Cuentas que pueden ejecutar: para que el hallazgo le llegue a su pantalla. */
  const [cuentas, setCuentas] = useState<{ id: string; nombre: string; cargo?: string | null }[]>([])

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/radar/registros')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setRegistros(d.registros ?? [])
      setAsuntos(d.asuntos ?? [])
      setPendientes(d.reportesPendientes ?? [])
      setSiguiente(d.siguiente ?? 'R-01')
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  // Al llegar desde RePortal con ?q=R-xxx, la tabla abre filtrada en ese
  // hallazgo: si no, hay que buscarlo a mano entre 180 filas.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q')
    if (q) setBusca(q)
  }, [])

  const cargarSolicitudes = useCallback(() => {
    fetch('/api/comites/solicitudes')
      .then(r => (r.ok ? r.json() : null))
      .then(d => setSolicitudes(d?.solicitudes ?? []))
      .catch(() => {})
  }, [])

  const contarRevision = useCallback(() => {
    fetch('/api/inspecciones/hallazgos', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setPorRevisar(d ? (d.hallazgos ?? []).filter((h: any) => h.estado === 'pendiente').length : null))
      .catch(() => {})
  }, [])

  useEffect(() => {
    cargar()
    contarRevision()
    cargarSolicitudes()
    fetch('/api/companies').then(r => r.ok ? r.json() : [])
      .then((d: any[]) => setEmpresa(d?.[0]?.name ?? '')).catch(() => {})
    fetch('/api/reportes-hse/responsables').then(r => r.ok ? r.json() : null)
      .then(d => setCuentas(d?.responsables ?? [])).catch(() => {})
  }, [cargar])

  const zonas = useMemo(
    () => [...new Set(registros.map(r => r.zona).filter(Boolean))].sort() as string[], [registros])
  const responsables = useMemo(
    () => [...new Set(registros.map(r => r.responsable).filter(Boolean))].sort() as string[], [registros])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return registros.filter(r => {
      if (fEstado && (r.estado ?? '') !== fEstado) return false
      if (fZona && r.zona !== fZona) return false
      if (fResponsable && r.responsable !== fResponsable) return false
      if (fAsunto === 'sin' && r.asunto) return false
      if (fAsunto === 'con' && !r.asunto) return false
      if (!q) return true
      return [r.numero, r.etiqueta, r.descripcion, r.propuesta, r.zona, r.tarea, r.observaciones, r.responsable]
        .some(x => (x ?? '').toLowerCase().includes(q))
    })
  }, [registros, busca, fEstado, fZona, fResponsable, fAsunto])

  const abiertas = registros.filter(r => r.estado !== 'CERRADA')
  const vencidas = abiertas.filter(r => diasAtraso(r) > 0)
  const sinAsunto = abiertas.filter(r => !r.asunto)
  const sinPlazo = abiertas.filter(r => !r.fecha_compromiso)

  async function subirMatriz(archivo: File) {
    setSubiendo(true); setError(null); setAviso(null)
    try {
      const fd = new FormData(); fd.append('archivo', archivo)
      const r = await fetch('/api/radar/matriz', { method: 'POST', body: fd })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo leer')
      setAviso(`${d.leidos} registros leídos · ${d.nuevos} nuevos · ${d.movidos} con cambios`
        + `${d.protegidos ? ` · ${d.protegidos} conservaron lo corregido aquí` : ''}`)
      await cargar()
    } catch (e: any) { setError(e.message) }
    setSubiendo(false)
  }

  /**
   * Pasar un reporte de RePortal a la matriz.
   *
   * Se le da el siguiente número libre y se trae lo que escribió el
   * trabajador: el sitio, qué pasó y qué propuso. Lo demás —prioridad,
   * responsable, fecha compromiso— lo pone quien lo recibe, que es el trabajo
   * de analizarlo.
   */
  async function pasarALaMatriz(r: ReportePendiente) {
    /*
     * Si se parece a uno abierto, se pregunta antes.
     *
     * Pasó esto: la mesa de cosecha entró como hallazgo nuevo existiendo ya
     * uno abierto por lo mismo, porque el botón azul estaba ahí y el aviso
     * no obliga a mirarlo. Ahora hay que decir que sí a sabiendas.
     */
    const parecido = (r.parecidos ?? [])[0]
    if (parecido && !window.confirm(
      `${parecido.numero} ya está abierto y se parece un ${Math.round(parecido.puntaje)}%:

`
      + `${(parecido.descripcion ?? '').slice(0, 200)}

`
      + '¿Crear un hallazgo nuevo de todas formas? '
      + `Si es lo mismo, mejor cancele y use «Adjuntar a ${parecido.numero}».`)) return

    setPasando(r.id); setError(null)
    try {
      const resp = await fetch('/api/radar/registros', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: siguiente,
          reporte_id: r.id,
          fecha: r.fecha,
          mes: mesDe(r.fecha),
          zona: (r.lugar || r.area || '').toUpperCase() || null,
          tarea: (r.tipos || []).join(', ').toUpperCase() || null,
          descripcion: r.descripcion,
          origen: 'REPORTE DE CONDICIÓN INSEGURA',
          tipo_accion: 'CORRECTIVA',
          propuesta: r.sugerencia,
          foto_antes: `Reporte ${r.codigo ?? ''} en RePortal`.trim(),
          estado: 'ABIERTA',
          fecha_solicitud: r.fecha,
        }),
      })
      const d = await resp.json()
      if (!resp.ok) throw new Error(d.error || 'No se pudo pasar')
      setAviso(`${r.codigo ?? 'El reporte'} entró a la matriz como ${d.numero}.`)
      await cargar()
      // Se abre de una vez: lo que entra sin prioridad, responsable ni fecha
      // compromiso no se puede gestionar, y volver a buscarlo en la tabla de
      // 180 filas es trabajo que nadie hace.
      if (d?.numero) { setCreando(false); setAbierto(d) }
    } catch (e: any) { setError(e.message) }
    setPasando(null)
  }

  /**
   * Adjuntar un reporte a un hallazgo que ya está abierto.
   *
   * Dos personas reportan el mismo hueco con una semana de diferencia: eso no
   * son dos hallazgos, es el mismo con dos testigos. Se recibe la solicitud
   * —nadie queda ignorado— pero queda en el número que ya existe, y así la
   * matriz no se llena de duplicados que después hay que cerrar a mano.
   */
  async function adjuntar(r: ReportePendiente, numero: string) {
    setPasando(r.id); setError(null)
    try {
      const resp = await fetch('/api/radar/registros', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adjuntar_reporte: r.id, numero }),
      })
      const d = await resp.json()
      if (!resp.ok) throw new Error(d.error || 'No se pudo adjuntar')
      setAviso(`${r.codigo ?? 'El reporte'} quedó adjunto a ${numero}. `
        + 'Quien reportó ve el avance de ese hallazgo.')
      await cargar()
    } catch (e: any) { setError(e.message) }
    setPasando(null)
  }

  /**
   * Juntar en uno los hallazgos que son el mismo.
   *
   * Queda el de número más bajo —el que lleva más tiempo abierto y el que
   * gerencia ya tiene en el Radar—. Los otros no se borran: se cierran
   * diciendo a cuál se unieron, y sus reportes, su asunto y lo que alguien
   * escribió pasan al que queda.
   */
  async function combinar() {
    const nums = [...marcados].sort((a, b) =>
      (Number(a.replace(/\D/g, '')) || 0) - (Number(b.replace(/\D/g, '')) || 0))
    const queda = nums[0]
    const otros = nums.slice(1)
    if (!window.confirm(
      `Queda ${queda} y se le unen ${otros.join(', ')}.\n\n`
      + `${otros.length === 1 ? 'Ese hallazgo se cierra' : 'Esos hallazgos se cierran'} diciendo que se `
      + `${otros.length === 1 ? 'unió' : 'unieron'} a ${queda}. Sus reportes, su asunto del Radar y su `
      + `descripción pasan a ${queda}. No se borra nada.\n\n¿Combinar?`)) return

    setError(null)
    const r = await fetch('/api/radar/registros', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ combinar: nums, en: queda }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo combinar'); return }
    setMarcados(new Set())
    setAviso(`${otros.join(', ')} ${otros.length === 1 ? 'quedó unido' : 'quedaron unidos'} a ${queda}.`)
    await cargar()
  }

  async function agrupar(asuntoId: string | null, numeros: string[]) {
    const r = await fetch('/api/radar/registros', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numeros, asunto_id: asuntoId }),
    })
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? 'No se pudo agrupar'); return }
    setMarcados(new Set())
    await cargar()
  }

  async function crearAsuntoCon(g: GrupoSugerido) {
    const titulo = window.prompt('Nombre del asunto para el Radar:', g.titulo.toUpperCase())
    if (!titulo) return
    const r = await fetch('/api/radar/asuntos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo,
        responsable: g.responsable ?? '',
        prioridad: (g.prioridad ?? 'MEDIA').toLowerCase(),
        nivel: 'seguimiento',
        estado: 'en_gestion',
        registros: g.numeros,
      }),
    })
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? 'No se pudo crear'); return }
    setSugeridos(s => (s ?? []).filter(x => x !== g))
    await cargar()
  }

  if (cargando) return (
    <div className="flex flex-col items-center justify-center py-32 gap-3">
      <Loader2 size={26} className="animate-spin" style={{ color: 'var(--primary)' }} />
      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Abriendo la matriz…</p>
    </div>
  )

  return (
    <div className="p-4 sm:p-6 w-full space-y-5">

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(14,165,233,0.10)', border: '1px solid rgba(14,165,233,0.25)' }}>
            <Table2 size={18} style={{ color: '#0EA5E9' }} />
          </div>
          <div>
            <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
              Matriz de Mejoras
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              AVC-MT08 · los mismos campos del Excel, para subir y bajar sin acomodar nada
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link href={RUTA_INSPECCIONES}
            title="Lo que las inspecciones dejaron mal, antes de entrar a la matriz. Aquí se unen los que se parecen y se pasa a la matriz lo que aplica."
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid rgba(14,165,233,0.4)', color: '#0EA5E9', background: 'rgba(14,165,233,0.06)' }}>
            <ClipboardCheck size={13} /> Hallazgos de inspecciones
            {porRevisar !== null && porRevisar > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-md text-[10px] font-black" style={{ background: '#0EA5E9', color: '#fff' }}>{porRevisar}</span>
            )}
          </Link>
          <Link href={RUTA_CONTRATISTAS}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <FileText size={13} /> Hallazgos de contratistas
          </Link>
          <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            {subiendo ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            {subiendo ? 'Leyendo…' : 'Subir PDF'}
            <input type="file" accept="application/pdf" className="hidden" disabled={subiendo}
              onChange={e => { const f = e.target.files?.[0]; if (f) subirMatriz(f); e.currentTarget.value = '' }} />
          </label>
          <button onClick={() => exportarMatrizMT08(visibles, empresa)}
            title="Baja la hoja igual al AVC-MT08: mismas columnas, mismas celdas combinadas. Se pega en el libro de siempre y las fórmulas siguen calculando."
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <FileDown size={13} /> Bajar a Excel (AVC-MT08)
          </button>
          <button onClick={() => setSugeridos(sugerirGrupos(registros))}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1', background: 'rgba(99,102,241,0.06)' }}>
            <Sparkles size={13} /> Agrupar parecidos
          </button>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ background: '#0EA5E9', color: '#fff' }}>
            <Plus size={14} /> Nuevo hallazgo
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#EF4444' }}>
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}
      {aviso && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)', color: '#10B981' }}>
          <Check size={13} className="flex-shrink-0 mt-0.5" /> {aviso}
        </div>
      )}

      {/* Las cuatro cifras de la matriz */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { n: registros.length, t: 'Registros en la matriz', p: `${abiertas.length} abiertos`, c: '#0EA5E9' },
          { n: vencidas.length, t: 'Vencidos', p: 'Pasados de la fecha compromiso', c: '#DC2626' },
          { n: sinPlazo.length, t: 'Sin fecha compromiso', p: 'No pueden estar atrasados nunca', c: '#F59E0B' },
          { n: sinAsunto.length, t: 'Sin asunto en el Radar', p: 'No llegan al informe de gerencia', c: '#6366F1' },
        ].map(x => (
          <div key={x.t} className="terra-card p-4">
            <p className="text-3xl font-black tabular-nums leading-none" style={{ color: x.c }}>{x.n}</p>
            <p className="text-xs font-bold mt-2" style={{ color: 'var(--text)' }}>{x.t}</p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>{x.p}</p>
          </div>
        ))}
      </div>

      {/* Lo que se parece */}
      {sugeridos && (
        <div className="terra-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>
                {sugeridos.length === 0 ? 'No se encontraron hallazgos parecidos'
                  : `${sugeridos.length} grupos de hallazgos que se parecen`}
              </h2>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                Se comparan los hallazgos abiertos sin asunto por su texto, su zona y su origen.
                Es una propuesta: revise antes de crear el asunto.
              </p>
            </div>
            <button onClick={() => setSugeridos(null)} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
              <X size={15} />
            </button>
          </div>
          {sugeridos.map((g, i) => (
            <div key={i} className="rounded-xl p-3" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                    {g.titulo.toUpperCase()}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                    {g.numeros.length} hallazgos · {g.fuerza}% de coincidencia
                    {g.zona ? ` · ${g.zona}` : ''}{g.responsable ? ` · ${g.responsable}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {g.numeros.map(n => (
                      <span key={n} className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
                <button onClick={() => crearAsuntoCon(g)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold flex-shrink-0"
                  style={{ background: '#6366F1', color: '#fff' }}>
                  <RadarIcon size={12} /> Crear asunto
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Lo que proponen los comités ──

          Un comité no escribe en la matriz: propone. Lo que decidió en su
          acta llega aquí con el mismo aviso de parecidos que los reportes,
          porque el COPASST puede pedir lo mismo que ya reportó un trabajador.
          Lo que se decida vuelve al acta, a la columna de la matriz. */}
      {solicitudes.length > 0 && (
        <div className="terra-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-black flex items-center gap-2" style={{ color: 'var(--text)' }}>
              <Users size={15} style={{ color: '#A855F7' }} />
              {solicitudes.length} {solicitudes.length === 1
                ? 'compromiso de comité esperando su revisión'
                : 'compromisos de comités esperando su revisión'}
            </h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Vienen de actas ya firmadas. Lo que apruebe queda con su número en el acta, en la
              columna «N° seguimiento Mt. Mejoras».
            </p>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {solicitudes.map(x => (
              <SolicitudComite key={x.id} solicitud={x} siguiente={siguiente}
                onListo={() => { cargarSolicitudes(); cargar() }}
                onError={setError} />
            ))}
          </div>
        </div>
      )}

      {/* ── Lo que llega de RePortal ── */}
      {pendientes.length > 0 && (
        <div className="terra-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-black flex items-center gap-2" style={{ color: 'var(--text)' }}>
              <Inbox size={15} style={{ color: '#F59E0B' }} />
              {pendientes.length} {pendientes.length === 1 ? 'reporte de RePortal sin pasar' : 'reportes de RePortal sin pasar'} a la matriz
            </h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Lo que reportó la gente y todavía no es un hallazgo. Al pasarlo se le da el siguiente
              número libre y se trae lo que escribió el trabajador; usted completa prioridad,
              responsable y fecha compromiso.
            </p>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {pendientes.map(r => (
              <div key={r.id} className="flex items-start gap-3 p-3 rounded-xl"
                style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-black" style={{ color: 'var(--text-faint)' }}>
                      {r.codigo ?? 'Sin código'}
                    </span>
                    {(r.tipos ?? []).map(t => (
                      <span key={t} className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                        {t}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text)' }}>{r.descripcion ?? 'Sin descripción'}</p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                    {corto(r.fecha)}{r.lugar ? ` · ${r.lugar}` : ''}{r.area ? ` · ${r.area}` : ''}
                  </p>
                  {/* Se parece a algo que ya está abierto: mejor adjuntarlo que duplicarlo. */}
                  {(r.parecidos ?? []).length > 0 && (
                    <div className="mt-2 p-2 rounded-lg"
                      style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }}>
                      <p className="text-[10px] font-black flex items-center gap-1" style={{ color: '#F59E0B' }}>
                        <AlertTriangle size={10} /> Revise si no es algo que ya está abierto
                      </p>
                      <div className="space-y-1.5 mt-1.5">
                        {(r.parecidos ?? []).map(pa => (
                          <div key={pa.numero} className="flex items-start gap-2">
                            <button onClick={() => adjuntar(r, pa.numero)} disabled={pasando === r.id}
                              className="text-[10px] font-bold px-2 py-1 rounded-lg flex-shrink-0 disabled:opacity-60"
                              style={{ background: '#F59E0B', color: '#111827' }}>
                              Adjuntar a {pa.numero}
                            </button>
                            <p className="text-[11px] min-w-0" style={{ color: 'var(--text-dim)' }}>
                              <span className="font-bold">{Math.round(pa.puntaje ?? 0)}%</span>
                              {' · '}{pa.descripcion ?? ''}
                              {pa.zona ? ` · ${pa.zona}` : ''}
                              {pa.responsable ? ` · ${pa.responsable}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <button onClick={() => pasarALaMatriz(r)} disabled={pasando === r.id}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold flex-shrink-0 disabled:opacity-60"
                  style={{ background: '#0EA5E9', color: '#fff' }}>
                  {pasando === r.id ? <Loader2 size={12} className="animate-spin" /> : <ArrowRightLeft size={12} />}
                  {(r.parecidos ?? []).length > 0 ? 'Crear uno nuevo' : 'Pasar a la matriz'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── La tabla ── */}
      <div className="terra-card overflow-hidden">
        <div className="p-4 flex items-center gap-2 flex-wrap" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="relative flex-1" style={{ minWidth: 200 }}>
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
            <input value={busca} onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por número, descripción, zona, propuesta…" className={`${inp} pl-8`} style={estilo} />
          </div>
          <select value={fEstado} onChange={e => setFEstado(e.target.value)} className={inp} style={{ ...estilo, width: 150 }}>
            <option value="">Todos los estados</option>
            {OPCIONES.estado.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={fZona} onChange={e => setFZona(e.target.value)} className={inp} style={{ ...estilo, width: 190 }}>
            <option value="">Todas las zonas</option>
            {zonas.map(z => <option key={z} value={z}>{z}</option>)}
          </select>
          <select value={fResponsable} onChange={e => setFResponsable(e.target.value)} className={inp} style={{ ...estilo, width: 170 }}>
            <option value="">Todos los responsables</option>
            {responsables.map(z => <option key={z} value={z}>{z}</option>)}
          </select>
          <select value={fAsunto} onChange={e => setFAsunto(e.target.value)} className={inp} style={{ ...estilo, width: 160 }}>
            <option value="">Con y sin asunto</option>
            <option value="sin">Sin asunto</option>
            <option value="con">Ya agrupados</option>
          </select>
        </div>

        {marcados.size > 0 && (
          <div className="px-4 py-2.5 flex items-center gap-3 flex-wrap"
            style={{ background: 'rgba(99,102,241,0.07)', borderBottom: '1px solid var(--border)' }}>
            <span className="text-xs font-bold" style={{ color: '#6366F1' }}>
              {marcados.size} seleccionados
            </span>
            <select className={inp} style={{ ...estilo, width: 280 }} defaultValue=""
              onChange={e => { if (e.target.value) agrupar(e.target.value, [...marcados]) }}>
              <option value="">Llevar a un asunto del Radar…</option>
              {asuntos.map(a => <option key={a.id} value={a.id}>{a.codigo} · {a.titulo}</option>)}
            </select>
            <button onClick={() => agrupar(null, [...marcados])}
              className="text-xs font-semibold px-3 py-2 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              Sacar del asunto
            </button>
            <button onClick={() => crearAsuntoCon({
              titulo: 'Nuevo asunto', zona: null, origen: null,
              responsable: registros.find(r => marcados.has(r.numero))?.responsable ?? null,
              numeros: [...marcados], prioridad: null, fuerza: 100,
            })}
              className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg"
              style={{ background: '#6366F1', color: '#fff' }}>
              <Layers size={12} /> Crear asunto con estos
            </button>
            {marcados.size >= 2 && (
              <button onClick={combinar}
                className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg"
                style={{ background: '#0EA5E9', color: '#fff' }}>
                <Merge size={12} /> Combinar en uno
              </button>
            )}
            <button onClick={() => setMarcados(new Set())} className="text-xs" style={{ color: 'var(--text-faint)' }}>
              Quitar selección
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="terra-table w-full">
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input type="checkbox"
                    checked={visibles.length > 0 && marcados.size === visibles.length}
                    onChange={e => setMarcados(e.target.checked ? new Set(visibles.map(r => r.numero)) : new Set())} />
                </th>
                <th>N°</th>
                <th>Hallazgo</th>
                <th>Zona</th>
                <th>Origen</th>
                <th>Prioridad</th>
                <th>Responsable</th>
                <th>Compromiso</th>
                <th>Estado</th>
                <th>Alerta</th>
                <th>Asunto</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(r => {
                const alerta = alertaDe(r)
                return (
                  <tr key={r.numero}
                    style={r.numero === ultimo ? { background: 'rgba(59,130,246,0.12)' } : undefined}>
                    <td>
                      <input type="checkbox" checked={marcados.has(r.numero)}
                        onChange={e => setMarcados(p => {
                          const n = new Set(p)
                          e.target.checked ? n.add(r.numero) : n.delete(r.numero)
                          return n
                        })} />
                    </td>
                    <td>
                      <span className="text-[11px] font-black tabular-nums" style={{ color: 'var(--text)' }}>{r.numero}</span>
                      {(r.editado_en_plataforma ?? []).length > 0 && (
                        <span className="block text-[9px]" style={{ color: '#0EA5E9' }} title="Corregido aquí; la próxima carga lo respeta">editado</span>
                      )}
                    </td>
                    <td>
                      <div className="max-w-[320px]">
                        {r.etiqueta && (
                          <p className="text-xs font-bold truncate" style={{ color: 'var(--primary)' }}>{r.etiqueta.toUpperCase()}</p>
                        )}
                        <p className="text-xs truncate" style={{ color: r.etiqueta ? 'var(--text-dim)' : 'var(--text)' }}>{r.descripcion ?? '—'}</p>
                        {r.propuesta && (
                          <p className="text-[10px] truncate" style={{ color: 'var(--text-faint)' }}>→ {r.propuesta}</p>
                        )}
                      </div>
                    </td>
                    <td><span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{r.zona ?? '—'}</span></td>
                    <td><span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{r.origen ?? '—'}</span></td>
                    <td><span className="text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>{r.prioridad ?? '—'}</span></td>
                    <td><span className="text-[11px]" style={{ color: r.responsable ? 'var(--text)' : '#F59E0B' }}>
                      {r.responsable ?? 'Sin asignar'}</span></td>
                    <td><span className="text-[11px]" style={{ color: diasAtraso(r) > 0 ? '#DC2626' : 'var(--text-dim)' }}>
                      {corto(r.fecha_compromiso)}</span></td>
                    <td>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{
                          background: r.estado === 'CERRADA' ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                          color: r.estado === 'CERRADA' ? '#10B981' : '#F59E0B',
                        }}>
                        {r.estado ?? '—'}
                      </span>
                    </td>
                    <td>
                      {alerta && (
                        <span className="text-[10px] font-bold" style={{ color: alerta.color }}>{alerta.label}</span>
                      )}
                    </td>
                    <td>
                      {r.asunto
                        ? <span className="text-[10px] font-bold" style={{ color: '#6366F1' }}>{r.asunto.codigo}</span>
                        : <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>sin asunto</span>}
                    </td>
                    <td>
                      <button onClick={() => abrirFila(r)} className="p-1.5 rounded-lg" style={{ color: 'var(--primary)' }}>
                        <ChevronRight size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {visibles.length === 0 && (
            <p className="text-sm text-center py-12" style={{ color: 'var(--text-faint)' }}>
              {registros.length === 0
                ? 'La matriz está vacía. Suba el PDF del Excel o registre el primer hallazgo.'
                : 'Ningún registro con esos filtros.'}
            </p>
          )}
        </div>
        {visibles.length > 0 && (
          <p className="px-4 py-2 text-[11px]" style={{ color: 'var(--text-faint)', borderTop: '1px solid var(--border-subtle)' }}>
            {visibles.length} de {registros.length} registros
          </p>
        )}
      </div>

      {(abierto || creando) && (
        <Ficha
          registro={abierto}
          nuevo={creando}
          siguiente={siguiente}
          asuntos={asuntos}
          cuentas={cuentas}
          onCerrar={() => { setAbierto(null); setCreando(false) }}
          onGuardado={() => { setAbierto(null); setCreando(false); cargar() }}
          onCerrarAsuntos={lista => { setAbierto(null); setCreando(false); setPorCerrar(lista); cargar() }}
          onError={setError} />
      )}

      {porCerrar.length > 0 && (
        <CerrarAsuntos lista={porCerrar}
          onListo={() => { setPorCerrar([]); cargar() }}
          onError={setError} />
      )}
    </div>
  )
}

/** La ficha de un hallazgo: todos los campos del Excel, en sus tres bloques. */
/**
 * Las otras áreas que participan. Se escogen con casillas de la misma lista
 * fija, sin repetir la principal.
 */
function Compartidos({ valor, principal, onCambio }: {
  valor: string[]; principal: string; onCambio: (v: string[]) => void
}) {
  const opciones = (OPCIONES.responsable ?? []).filter(o => o !== principal)
  return (
    <div className="rounded-lg p-2 grid sm:grid-cols-2 gap-1.5" style={{ border: '1px solid var(--border)', background: 'var(--bg)' }}>
      {opciones.map(o => (
        <label key={o} className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text)' }}>
          <input type="checkbox" checked={valor.includes(o)}
            onChange={e => onCambio(e.target.checked ? [...valor, o] : valor.filter(x => x !== o))} />
          {o}
        </label>
      ))}
    </div>
  )
}

/**
 * Un campo de lista, con su desplegable.
 *
 * Solo ofrece la lista fija de OPCIONES. Los valores que ya están escritos en
 * algunos registros (nombres de personas, variantes como «Mantenimiento» o
 * «Almacen/SST», orígenes de la importación vieja) no se suman a la lista. Si
 * un registro trae uno de esos, se muestra marcado como «no está en la lista»
 * para que se escoja otro, sin ofrecerlo a los demás registros.
 *
 * Responsable y origen ya no tienen «Otro…»: escribir libre era lo que llenaba
 * la lista de variantes. Si hace falta un valor nuevo, se agrega a OPCIONES.
 */
function Lista({ campo, valor, onCambio }: {
  campo: string; valor: string; onCambio: (v: string) => void
}) {
  const opciones = OPCIONES[campo] ?? []
  const fuera = !!valor && !opciones.includes(valor)
  return (
    <select value={valor} className={inp} style={estilo}
      onChange={e => onCambio(e.target.value)}>
      <option value="">Sin diligenciar</option>
      {fuera && <option value={valor}>{valor} (no está en la lista: escoja uno)</option>}
      {opciones.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  )
}

/**
 * Un compromiso de comité esperando revisión.
 *
 * Tres caminos, los mismos que con un reporte de RePortal: abrirlo como
 * hallazgo nuevo, sumarlo a uno que ya está abierto, o devolverlo diciendo por
 * qué. Lo que se decida vuelve al acta, con quién lo revisó y cuándo: un
 * número que aparece en un acta sin saber quién lo autorizó no es evidencia.
 */
function SolicitudComite({ solicitud, siguiente, onListo, onError }: {
  solicitud: any
  siguiente: string
  onListo: () => void
  onError: (e: string) => void
}) {
  const [trabajando, setTrabajando] = useState(false)
  const [rechazando, setRechazando] = useState(false)
  const [motivo, setMotivo] = useState('')

  async function decidir(cuerpo: any) {
    setTrabajando(true)
    const r = await fetch('/api/comites/solicitudes', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: solicitud.id, ...cuerpo }),
    })
    const d = await r.json().catch(() => ({}))
    setTrabajando(false)
    if (!r.ok) { onError(d.error ?? 'No se pudo'); return }
    onListo()
  }

  return (
    <div className="p-3 rounded-xl" style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(168,85,247,0.14)', color: '#A855F7' }}>
          {solicitud.comite ?? 'Comité'}
        </span>
        <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--text-faint)' }}>
          {solicitud.acta}
        </span>
        <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{corto(solicitud.fecha_acta)}</span>
      </div>
      <p className="text-xs mt-1" style={{ color: 'var(--text)' }}>{solicitud.accion}</p>
      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
        {[solicitud.responsable,
          solicitud.fecha_compromiso ? `para el ${corto(solicitud.fecha_compromiso)}` : null,
          solicitud.evidencia].filter(Boolean).join(' · ')}
      </p>

      {(solicitud.parecidos ?? []).length > 0 && (
        <div className="mt-2 p-2 rounded-lg"
          style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <p className="text-[10px] font-black flex items-center gap-1" style={{ color: '#F59E0B' }}>
            <AlertTriangle size={10} /> Revise si no es algo que ya está abierto
          </p>
          <div className="space-y-1.5 mt-1.5">
            {(solicitud.parecidos ?? []).map((pa: any) => (
              <div key={pa.numero} className="flex items-start gap-2">
                <button disabled={trabajando}
                  onClick={() => decidir({ decision: 'adjuntar', numero: pa.numero })}
                  className="text-[10px] font-bold px-2 py-1 rounded-lg flex-shrink-0 disabled:opacity-60"
                  style={{ background: '#F59E0B', color: '#111827' }}>
                  Sumar a {pa.numero}
                </button>
                <p className="text-[11px] min-w-0" style={{ color: 'var(--text-dim)' }}>
                  <span className="font-bold">{Math.round(pa.puntaje ?? 0)}%</span>
                  {' · '}{(pa.descripcion ?? '').slice(0, 110)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {rechazando ? (
        <div className="mt-2 space-y-2">
          <textarea rows={2} value={motivo} onChange={e => setMotivo(e.target.value)}
            placeholder="¿Por qué no pasa a la matriz? Esto queda en el acta."
            className={inp} style={{ ...estilo, resize: 'none' }} />
          <div className="flex gap-2">
            <button onClick={() => setRechazando(false)}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-lg"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              Cancelar
            </button>
            <button disabled={trabajando || !motivo.trim()}
              onClick={() => decidir({ decision: 'rechazar', motivo })}
              className="text-[11px] font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
              style={{ background: '#EF4444', color: '#fff' }}>
              Devolver al comité
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2 mt-2 flex-wrap">
          <button disabled={trabajando}
            onClick={() => decidir({ decision: 'aprobar', numero: siguiente })}
            className="text-[11px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 disabled:opacity-60"
            style={{ background: '#0EA5E9', color: '#fff' }}>
            {trabajando ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
            Abrir como {siguiente}
          </button>
          <button disabled={trabajando} onClick={() => setRechazando(true)}
            className="text-[11px] font-semibold px-3 py-1.5 rounded-lg"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            No pasa a la matriz
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * «Con esto se cerró el último hallazgo del asunto. ¿Lo cerramos?»
 *
 * Un asunto del Radar vive de sus hallazgos. Cuando se cierra el último, el
 * asunto se queda abierto sin nada debajo y en el informe sigue pidiéndole a
 * gerencia una decisión sobre algo que ya se resolvió. Nadie se acuerda de ir
 * al Radar a cerrarlo, así que se pregunta aquí, que es donde uno está.
 *
 * Lo que se escriba reemplaza la situación actual: es la frase con la que el
 * asunto queda cerrado y la que sale en «Lo resuelto en el año». Y si falta
 * vincular más hallazgos, se dice que no y el asunto sigue como estaba.
 */
function CerrarAsuntos({ lista, onListo, onError }: {
  lista: AsuntoSinPendientes[]
  onListo: () => void
  onError: (e: string) => void
}) {
  const [i, setI] = useState(0)
  const a = lista[i]
  const [texto, setTexto] = useState(a?.situacion ?? '')
  const [guardando, setGuardando] = useState(false)

  const siguiente = () => {
    if (i + 1 < lista.length) { setI(i + 1); setTexto(lista[i + 1].situacion ?? '') }
    else onListo()
  }

  async function cerrar() {
    setGuardando(true)
    const r = await fetch('/api/radar/asuntos', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: a.id, estado: 'cerrado', situacion: texto.trim() || a.situacion }),
    })
    setGuardando(false)
    if (!r.ok) { onError((await r.json().catch(() => ({}))).error ?? 'No se pudo cerrar el asunto'); return }
    siguiente()
  }

  if (!a) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-3"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <CheckCircle size={18} style={{ color: '#10B981' }} />
          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            Se cerró el último hallazgo de {a.codigo}
          </h3>
        </div>
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
          <strong>{a.titulo}</strong> ya no tiene hallazgos abiertos: sus {a.total}{' '}
          {a.total === 1 ? 'registro está cerrado' : 'registros están cerrados'}. Mientras siga
          abierto en el Radar, el informe le va a seguir pidiendo una decisión a gerencia.
        </p>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Cómo queda el asunto
          </label>
          <textarea rows={4} value={texto} onChange={e => setTexto(e.target.value)}
            placeholder="Con qué se resolvió. Esto reemplaza la situación actual y es lo que sale en «Lo resuelto en el año»."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        {lista.length > 1 && (
          <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
            Asunto {i + 1} de {lista.length}.
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button onClick={siguiente}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Todavía no, voy a vincular más
          </button>
          <button onClick={cerrar} disabled={guardando}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60"
            style={{ background: '#10B981', color: '#fff' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />}
            Cerrar {a.codigo}
          </button>
        </div>
      </div>
    </div>
  )
}

function Ficha({ registro, nuevo, siguiente, asuntos, cuentas, onCerrar, onGuardado, onCerrarAsuntos, onError }: {
  registro: Registro | null
  nuevo: boolean
  siguiente: string
  asuntos: AsuntoBreve[]
  /** Los asuntos que quedaron sin hallazgos abiertos tras guardar. */
  onCerrarAsuntos: (lista: AsuntoSinPendientes[]) => void
  cuentas: { id: string; nombre: string; cargo?: string | null }[]
  onCerrar: () => void
  onGuardado: () => void
  onError: (e: string) => void
}) {
  const vacio: any = { numero: siguiente, fecha: hoyCol(), estado: 'ABIERTA', prioridad: 'MEDIA' }
  const [f, setF] = useState<any>(registro ? { ...registro } : vacio)
  const [asunto, setAsunto] = useState(registro?.asunto?.id ?? '')
  const [guardando, setGuardando] = useState(false)
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))

  const editado = new Set(registro?.editado_en_plataforma ?? [])
  const grupos = [...new Set(COLUMNAS.map(c => c.grupo))]

  async function guardar() {
    setGuardando(true)
    const cuerpo: any = {}
    for (const c of COLUMNAS) if (c.campo !== 'numero') cuerpo[c.campo] = f[c.campo] ?? null
    cuerpo.nota_interna = f.nota_interna ?? null
    cuerpo.etiqueta = String(f.etiqueta ?? '').trim().toUpperCase() || null
    cuerpo.responsable_id = f.responsable_id || null
    cuerpo.responsables_compartidos = f.responsables_compartidos ?? []

    const r = nuevo
      ? await fetch('/api/radar/registros', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ numero: f.numero, ...cuerpo }),
        })
      : await fetch('/api/radar/registros', {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ numero: f.numero, ...cuerpo, asunto_id: asunto || null }),
        })
    setGuardando(false)
    const resp = await r.json().catch(() => ({}))
    if (!r.ok) { onError(resp.error ?? 'No se pudo guardar'); return }

    if (nuevo && asunto) {
      await fetch('/api/radar/registros', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero: f.numero, asunto_id: asunto }),
      })
    }

    // Si con este cierre algún asunto del Radar se quedó sin hallazgos
    // abiertos, se pregunta aquí mismo en vez de dejarlo abierto para siempre.
    if (resp.sinPendientes?.length) { onCerrarAsuntos(resp.sinPendientes); return }
    onGuardado()
  }

  const alerta = registro ? alertaDe(registro) : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-3xl rounded-2xl shadow-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
              {nuevo ? 'Nuevo hallazgo' : `Registro ${registro?.numero}`}
            </h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
              {nuevo
                ? 'Se agrega a la matriz con el consecutivo siguiente.'
                : <>
                    Abierto hace {diasAbierta(registro!) ?? 0} días
                    {alerta ? <> · <span style={{ color: alerta.color }}>{alerta.label}</span></> : null}
                    {registro?.origen_dato === 'plataforma' ? ' · creado aquí' : ' · viene del Excel'}
                  </>}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={15} />
          </button>
        </div>

        {/* La etiqueta es solo de la plataforma: no va a la matriz ni al Excel. */}
        <div>
          <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
            Etiqueta para reconocerlo en la lista
          </label>
          <input value={f.etiqueta ?? ''} onChange={e => set('etiqueta', e.target.value.toUpperCase())}
            maxLength={120} placeholder="Ej: Ausencia kit de derrames caseta de bombeo"
            className={inp} style={estilo} />
          <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
            Una frase corta o palabras clave. Se ve en la lista y sirve para buscar; no se escribe en el Excel.
          </p>
        </div>

        {grupos.map(g => (
          <div key={g}>
            <p className="text-[10px] font-black uppercase tracking-wider mb-2 pb-1"
              style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border-subtle)' }}>
              {g}
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {COLUMNAS.filter(c => c.grupo === g).map(c => {
                const esLargo = c.tipo === 'largo'
                const soloLectura = c.campo === 'numero' && !nuevo
                return (
                  <div key={c.campo} className={esLargo ? 'sm:col-span-2' : ''}>
                    <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                      {c.titulo}
                      {editado.has(c.campo) && (
                        <span className="ml-1.5 font-semibold" style={{ color: '#0EA5E9' }}>· corregido aquí</span>
                      )}
                    </label>
                    {c.campo === 'mes' ? (
                      <select value={f.mes ?? ''} onChange={e => set('mes', e.target.value)} className={inp} style={estilo}>
                        <option value="">{f.fecha ? mesDe(f.fecha) ?? '—' : '—'}</option>
                        {MESES.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    ) : c.tipo === 'lista' ? (
                      <Lista campo={c.campo} valor={f[c.campo] ?? ''}
                        onCambio={v => {
                          set(c.campo, v)
                          // Quien pasa a ser principal deja de estar también como compartido.
                          if (v) set('responsables_compartidos', (f.responsables_compartidos ?? []).filter((x: string) => x !== v))
                        }} />
                    ) : c.tipo === 'compartidos' ? (
                      <Compartidos valor={f.responsables_compartidos ?? []} principal={f.responsable ?? ''}
                        onCambio={v => set('responsables_compartidos', v)} />
                    ) : c.tipo === 'fecha' ? (
                      <input type="date" value={(f[c.campo] ?? '').slice(0, 10)}
                        onChange={e => set(c.campo, e.target.value)} className={inp} style={estilo} />
                    ) : esLargo ? (
                      <textarea rows={3} value={f[c.campo] ?? ''}
                        onChange={e => set(c.campo, e.target.value)}
                        className={inp} style={{ ...estilo, resize: 'none' }} />
                    ) : (
                      <input value={f[c.campo] ?? ''} readOnly={soloLectura}
                        onChange={e => set(c.campo, e.target.value)}
                        onBlur={e => {
                          // A mayúsculas al salir del campo, no en cada tecla:
                          // convirtiendo mientras se escribe, React vuelve a
                          // pintar el campo y el cursor se va al final del
                          // renglón en cada letra.
                          if (c.campo === 'zona' || c.campo === 'tarea') {
                            set(c.campo, e.target.value.toUpperCase())
                          }
                        }}
                        placeholder={c.campo === 'foto_antes' || c.campo === 'foto_despues'
                          ? 'La fotografía está en el registro de Excel' : ''}
                        className={inp} style={{ ...estilo, opacity: soloLectura ? 0.7 : 1 }} />
                    )}

                  </div>
                )
              })}
            </div>
          </div>
        ))}

        <div>
          <p className="text-[10px] font-black uppercase tracking-wider mb-2 pb-1"
            style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border-subtle)' }}>
            Radar
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Asunto al que pertenece
              </label>
              <select value={asunto} onChange={e => setAsunto(e.target.value)} className={inp} style={estilo}>
                <option value="">Sin asunto</option>
                {asuntos.map(a => <option key={a.id} value={a.id}>{a.codigo} · {a.titulo}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Cuenta de quien ejecuta (para que le llegue a «Mis acciones»)
              </label>
              <select value={f.responsable_id ?? ''} onChange={e => set('responsable_id', e.target.value)}
                className={inp} style={estilo}>
                <option value="">Solo el nombre escrito arriba</option>
                {cuentas.map(c => (
                  <option key={c.id} value={c.id}>{c.nombre}{c.cargo ? ` · ${c.cargo}` : ''}</option>
                ))}
              </select>
              <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                Sin cuenta, el hallazgo solo le aparece si el nombre escrito coincide exactamente
                con el de su usuario.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Nota interna (no va al Excel)
              </label>
              <input value={f.nota_interna ?? ''} onChange={e => set('nota_interna', e.target.value)}
                className={inp} style={estilo} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {!nuevo && registro && (
            <button onClick={async () => {
              const delExcel = registro.origen_dato !== 'plataforma'
              const aviso = delExcel
                ? `¿Borrar el registro ${registro.numero}?

Viene del Excel: si vuelve a subir el PDF de la matriz, regresa.`
                : `¿Borrar el registro ${registro.numero}?`
              if (!window.confirm(aviso)) return
              const r = await fetch(`/api/radar/registros?numero=${registro.numero}`, { method: 'DELETE' })
              if (r.ok) onGuardado()
              else onError((await r.json().catch(() => ({}))).error ?? 'No se pudo borrar')
            }} className="p-2 rounded-lg" title="Borrar" style={{ color: '#EF4444' }}>
              <Trash2 size={14} />
            </button>
          )}
          {!nuevo && registro?.asunto && (
            <Link href="/dashboard/gestion-sst/radar" className="text-[11px] font-bold flex items-center gap-1"
              style={{ color: '#6366F1' }}>
              <RadarIcon size={12} /> Ver en el Radar
            </Link>
          )}
          <div className="flex-1" />
          <button onClick={onCerrar} className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button onClick={guardar} disabled={guardando}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60"
            style={{ background: '#0EA5E9', color: '#fff' }}>
            {guardando && <Loader2 size={13} className="animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </div>
  )
}
