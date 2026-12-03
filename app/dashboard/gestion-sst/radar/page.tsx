'use client'

/**
 * Radar: qué asuntos hay abiertos, desde cuándo, de quién son y en qué van.
 *
 * Está al nivel en que decide gerencia. Un asunto —«protección contra caídas
 * en reservorios»— agrupa los registros de la Matriz de Mejoras y los reportes
 * de RePortal que le pertenecen; nadie decide sobre R-115 suelto.
 *
 * El movimiento no se escribe, se calcula: se compara la matriz cada vez que
 * se sube y el registro que cambió deja su fecha. Así «lleva 20 días quieto»
 * significa que no pasó nada, y no que no hubo tiempo de redactar el informe.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Radar as RadarIcon, Loader2, AlertTriangle, Plus, X, Search, FileDown,
  Upload, Trash2, CheckCircle, Clock, Link2, Presentation, Flame,
} from 'lucide-react'
import {
  NIVELES, ESTADOS_ASUNTO, PRIORIDADES_ASUNTO, DIAS_QUIETO,
  alertasDe, ordenGerencial, ordenPorCodigo, topGerencial, dia, hoyCol,
  cerradoHace, cerradoReciente, movimientosDe,
  type Asunto, type Nivel, type EstadoAsunto, type Prioridad,
} from '@/lib/radar-asuntos'
import { Bloque, BarrasH, ColumnasAgrupadas, Circular, Cifra, TINTA, pct } from '@/components/panel/Graficos'
import { exportarRadarPDF } from './export-pdf'
import { exportarRadarPPTX } from './export-pptx'

interface Suelto {
  numero: string; descripcion: string | null; zona: string | null
  origen: string | null; prioridad: string | null; responsable: string | null
  estado: string | null; fecha: string | null; fecha_compromiso: string | null
}

const inp = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
const estilo = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }

/**
 * Escoger varios hallazgos de una vez para armar un asunto.
 *
 * Antes cada clic cerraba la lista y había que volver a escribir la búsqueda:
 * armar un asunto de seis hallazgos eran seis búsquedas. Ahora la lista se
 * queda abierta, lo escogido se marca, y si lo que salió sirve todo se agrega
 * de un golpe.
 */
function EscogerRegistros({ sueltos, escogidos, onCambio, conFichas = true }: {
  sueltos: { numero: string; descripcion?: string | null; zona?: string | null }[]
  escogidos: string[]
  onCambio: (n: string[]) => void
  /** Falso cuando quien llama ya muestra lo escogido a su manera. */
  conFichas?: boolean
}) {
  const [busca, setBusca] = useState('')

  const candidatos = useMemo(() => {
    const q = busca.trim().toLowerCase()
    // Sin búsqueda se muestran los primeros: así se ve que hay de dónde
    // escoger, en vez de un recuadro vacío que parece roto.
    const base = q
      ? sueltos.filter(x => x.numero.toLowerCase().includes(q)
          || (x.descripcion ?? '').toLowerCase().includes(q)
          || (x.zona ?? '').toLowerCase().includes(q))
      : sueltos
    return base.slice(0, 40)
  }, [busca, sueltos])

  const alternar = (n: string) =>
    onCambio(escogidos.includes(n) ? escogidos.filter(x => x !== n) : [...escogidos, n])

  const faltantes = candidatos.filter(c => !escogidos.includes(c.numero)).map(c => c.numero)

  return (
    <div>
      {conFichas && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {escogidos.map(n => (
            <span key={n} className="text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1"
              style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1' }}>
              {n}
              <button onClick={() => alternar(n)} style={{ color: 'inherit' }}><X size={10} /></button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input value={busca} onChange={e => setBusca(e.target.value)}
          placeholder="Buscar por número, zona o texto del hallazgo…" className={inp} style={estilo} />
        {faltantes.length > 1 && (
          <button onClick={() => onCambio([...new Set([...escogidos, ...faltantes])])}
            className="px-3 py-2 rounded-lg text-[11px] font-bold flex-shrink-0"
            style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.4)', color: '#6366F1' }}>
            Agregar los {faltantes.length} que se ven
          </button>
        )}
      </div>

      <div className="mt-1.5 space-y-1 max-h-60 overflow-y-auto pr-1">
        {candidatos.map(c => {
          const puesto = escogidos.includes(c.numero)
          return (
            <button key={c.numero} onClick={() => alternar(c.numero)}
              className="w-full text-left text-[11px] px-3 py-2 rounded-lg flex items-start gap-2"
              style={{
                background: puesto ? 'rgba(99,102,241,0.08)' : 'var(--bg)',
                border: `1px solid ${puesto ? 'rgba(99,102,241,0.4)' : 'var(--border-subtle)'}`,
              }}>
              <span className="flex-shrink-0 mt-0.5 w-3.5 h-3.5 rounded flex items-center justify-center"
                style={{ border: `1.5px solid ${puesto ? '#6366F1' : 'var(--border)'}`,
                         background: puesto ? '#6366F1' : 'transparent', color: '#fff', fontSize: 9 }}>
                {puesto ? '✓' : ''}
              </span>
              <span style={{ color: 'var(--text)' }}>
                <strong>{c.numero}</strong>
                {c.zona ? <span style={{ color: 'var(--text-faint)' }}> · {c.zona}</span> : null}
                {' · '}{(c.descripcion ?? '').slice(0, 110)}
              </span>
            </button>
          )
        })}
        {!candidatos.length && (
          <p className="text-[11px] px-1" style={{ color: 'var(--text-faint)' }}>
            No hay hallazgos sueltos que coincidan.
          </p>
        )}
      </div>
    </div>
  )
}

export default function RadarPage() {
  const [asuntos, setAsuntos] = useState<Asunto[]>([])
  const [sueltos, setSueltos] = useState<Suelto[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'abiertos' | 'decision' | 'quietos' | 'vencidos' | 'resueltos' | 'todos'>('abiertos')
  /** Por número es como se lee el Radar; por urgencia, como se atiende. */
  const [orden, setOrden] = useState<'codigo' | 'urgencia'>('codigo')
  const [abierto, setAbierto] = useState<Asunto | null>(null)
  const [creando, setCreando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [empresa, setEmpresa] = useState('')

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/radar/asuntos')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setAsuntos(d.asuntos ?? [])
      setSueltos(d.sueltos ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
    fetch('/api/companies').then(r => r.ok ? r.json() : [])
      .then((d: any[]) => setEmpresa(d?.[0]?.name ?? '')).catch(() => {})
  }, [cargar])

  // ── Lo que mide el radar ──
  const vivos = useMemo(() => asuntos.filter(a => a.estado !== 'cerrado'), [asuntos])
  const cerrados = useMemo(() => asuntos.filter(a => a.estado === 'cerrado'), [asuntos])
  const porDecidir = useMemo(() => vivos.filter(a => a.nivel === 'decision'), [vivos])
  const quietos = useMemo(() => vivos.filter(a => (a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO), [vivos])
  const conVencidas = useMemo(() => vivos.filter(a => a.registros_vencidos > 0), [vivos])
  const criticos = useMemo(() => vivos.filter(a => a.prioridad === 'inmediata'), [vivos])

  const porNivel = useMemo(() => (Object.keys(NIVELES) as Nivel[]).map(n => ({
    nombre: NIVELES[n].corto,
    valor: vivos.filter(a => a.nivel === n).length,
  })), [vivos])

  const porResponsable = useMemo(() => {
    const m = new Map<string, { abiertos: number; quietos: number }>()
    for (const a of vivos) {
      const k = (a.responsable || 'Sin asignar').toUpperCase()
      const v = m.get(k) ?? { abiertos: 0, quietos: 0 }
      v.abiertos++
      if ((a.dias_sin_movimiento ?? 0) >= DIAS_QUIETO) v.quietos++
      m.set(k, v)
    }
    return [...m.entries()].map(([nombre, v]) => ({ nombre, ...v })).sort((x, y) => y.abiertos - x.abiertos)
  }, [vivos])

  const esperaMedia = useMemo(() => {
    const d = porDecidir.map(a => a.dias_esperando ?? 0).filter(Boolean)
    return d.length ? Math.round(d.reduce((s, x) => s + x, 0) / d.length) : 0
  }, [porDecidir])

  const top5 = useMemo(() => topGerencial(asuntos, 5), [asuntos])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    let lista = asuntos
    if (filtro === 'abiertos') lista = vivos
    else if (filtro === 'decision') lista = porDecidir
    else if (filtro === 'quietos') lista = quietos
    else if (filtro === 'vencidos') lista = conVencidas
    else if (filtro === 'resueltos') lista = cerrados
    if (q) lista = lista.filter(a => [a.titulo, a.codigo, a.responsable, a.decision_requerida]
      .some(x => (x ?? '').toLowerCase().includes(q)))
    return [...lista].sort(orden === 'codigo' ? ordenPorCodigo : ordenGerencial)
  }, [asuntos, vivos, porDecidir, quietos, conVencidas, cerrados, filtro, busca, orden])

  async function subirMatriz(archivo: File) {
    setSubiendo(true); setError(null)
    try {
      const fd = new FormData()
      fd.append('archivo', archivo)
      const r = await fetch('/api/radar/matriz', { method: 'POST', body: fd })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo leer')
      const dice = `Matriz leída: ${d.leidos} registros · ${d.nuevos} nuevos · ${d.movidos} con cambios · ${d.abiertos} abiertos.`
      window.alert(dice)
      await cargar()
    } catch (e: any) { setError(e.message) }
    setSubiendo(false)
  }

  if (cargando) return (
    <div className="flex flex-col items-center justify-center py-32 gap-3">
      <Loader2 size={26} className="animate-spin" style={{ color: 'var(--primary)' }} />
      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Reuniendo los asuntos…</p>
    </div>
  )

  return (
    <div className="p-4 sm:p-6 w-full space-y-5">

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.25)' }}>
            <RadarIcon size={18} style={{ color: '#6366F1' }} />
          </div>
          <div>
            <h1 className="text-2xl font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
              Radar
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              Qué asuntos hay abiertos, desde cuándo, de quién son y en qué van
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            {subiendo ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            {subiendo ? 'Leyendo…' : 'Subir matriz (PDF)'}
            <input type="file" accept="application/pdf" className="hidden" disabled={subiendo}
              onChange={e => { const f = e.target.files?.[0]; if (f) subirMatriz(f); e.currentTarget.value = '' }} />
          </label>
          <button onClick={() => exportarRadarPDF(asuntos, empresa)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <FileDown size={13} /> PDF
          </button>
          <button onClick={() => exportarRadarPPTX(asuntos, empresa)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg-card)' }}>
            <Presentation size={13} /> Informe a gerencia
          </button>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold"
            style={{ background: '#6366F1', color: '#fff' }}>
            <Plus size={14} /> Nuevo asunto
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#EF4444' }}>
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {asuntos.length === 0 && (
        <div className="terra-card p-8 text-center">
          <RadarIcon size={30} className="mx-auto mb-3" style={{ color: 'var(--text-faint)' }} />
          <p className="font-bold" style={{ color: 'var(--text)' }}>Todavía no hay asuntos</p>
          <p className="text-xs mt-1 max-w-lg mx-auto" style={{ color: 'var(--text-dim)' }}>
            Los asuntos se arman desde la <strong>Matriz de Mejoras</strong>: allí se agrupan los
            hallazgos que son el mismo tema. Aquí llega ya agrupado, que es como lo mira gerencia:
            nadie decide sobre un hallazgo suelto, decide sobre el tema.
          </p>
        </div>
      )}

      {asuntos.length > 0 && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <Cifra valor={vivos.length} de={asuntos.length} color={TINTA.dato}
              titulo="Asuntos abiertos"
              pie={`${cerrados.length} cerrados · ${pct(cerrados.length, asuntos.length)} % del total`} />
            <Cifra valor={porDecidir.length} color={porDecidir.length ? TINTA.vencido : TINTA.hecho}
              titulo="Esperando decisión de gerencia"
              pie={esperaMedia ? `${esperaMedia} días de espera en promedio` : 'Ninguno esperando'} />
            <Cifra valor={quietos.length} color={quietos.length ? TINTA.curso : TINTA.hecho}
              titulo={`Sin movimiento (${DIAS_QUIETO}+ días)`}
              pie="Medido por hechos, no por informes" />
            <Cifra valor={criticos.length} color={criticos.length ? TINTA.vencido : TINTA.hecho}
              titulo="Críticos abiertos"
              pie={`${conVencidas.length} con acciones vencidas`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Bloque titulo="Qué espera cada asunto de gerencia"
              pregunta="Asuntos abiertos por nivel de atención">
              <ColumnasAgrupadas alto={170}
                series={[{ nombre: 'Asuntos abiertos', color: TINTA.dato }]}
                grupos={porNivel.map(n => ({ nombre: n.nombre, valores: [n.valor] }))} />
            </Bloque>

            <Bloque titulo="De quién son" pregunta="Abiertos por responsable, y cuántos están quietos">
              <ColumnasAgrupadas alto={170}
                series={[
                  { nombre: 'Abiertos', color: TINTA.dato },
                  { nombre: `Quietos ${DIAS_QUIETO}+ días`, color: TINTA.curso },
                ]}
                grupos={porResponsable.slice(0, 6).map(r => ({
                  nombre: r.nombre.split(' ').slice(0, 2).join(' '),
                  valores: [r.abiertos, r.quietos],
                }))} />
            </Bloque>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Bloque titulo="Cuánto llevan esperando los que necesitan decisión"
              pregunta="Días desde que se pidió la decisión a gerencia">
              <BarrasH color={TINTA.vencido}
                filas={porDecidir
                  .map(a => ({ nombre: `${a.codigo ?? ''} ${a.titulo}`.trim().slice(0, 42), valor: a.dias_esperando ?? 0 }))
                  .sort((x, y) => y.valor - x.valor).slice(0, 8)} />
            </Bloque>
            <Bloque titulo="Cómo va el cierre" pregunta="Sobre el total de asuntos del Radar">
              <Circular centro={`${pct(cerrados.length, asuntos.length)} %`}
                pie={`${asuntos.length} asuntos · corte al ${dia(hoyCol())}`}
                partes={[
                  { etiqueta: 'cerrados', valor: cerrados.length, color: TINTA.hecho },
                  { etiqueta: 'en gestión o con avance', valor: vivos.filter(a => a.estado === 'en_gestion' || a.estado === 'avance').length, color: TINTA.curso },
                  { etiqueta: 'esperando definición o decisión', valor: vivos.filter(a => a.estado.startsWith('pendiente')).length, color: TINTA.vencido },
                ]} />
            </Bloque>
          </div>
        </>
      )}

      {/* ── Los cinco que gerencia tiene que atender ──

          Veintidós temas no se atienden en un comité. Esto es la respuesta a
          «¿por dónde empiezo?», con el porqué escrito al lado para que el
          orden no sea un veredicto que nadie puede discutir. */}
      {top5.length > 0 && (
        <div className="terra-card p-5 mb-4">
          <div className="flex items-center gap-2">
            <Flame size={16} style={{ color: '#DC2626' }} />
            <h2 className="text-sm font-black" style={{ color: 'var(--text)' }}>
              Lo que Gerencia debe atender primero
            </h2>
          </div>
          <p className="text-[11px] mt-0.5 mb-3" style={{ color: 'var(--text-dim)' }}>
            Los cinco más urgentes de los {vivos.length} abiertos, por lo que esperan, lo que
            tienen vencido y lo que llevan quietos.
          </p>

          <div className="space-y-2">
            {top5.map(({ asunto: a, porque }, i) => {
              const nivel = NIVELES[a.nivel]
              return (
                <button key={a.id} onClick={() => setAbierto(a)}
                  className="w-full text-left flex items-start gap-3 p-3 rounded-xl"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                  <span className="flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black"
                    style={{ background: i === 0 ? '#DC2626' : 'var(--bg-card)',
                             color: i === 0 ? '#fff' : 'var(--text-dim)',
                             border: i === 0 ? 'none' : '1px solid var(--border)' }}>
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-black font-mono" style={{ color: 'var(--text-faint)' }}>
                        {a.codigo}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: `${nivel.color}1F`, color: nivel.color }}>
                        {nivel.corto}
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                        {a.responsable || 'Sin responsable'}
                      </span>
                    </div>
                    <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--text)' }}>{a.titulo}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                      Porque {porque.join(', ')}.
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ── La lista de asuntos ── */}
      {asuntos.length > 0 && (
        <div className="terra-card overflow-hidden">
          <div className="p-4 flex items-center gap-3 flex-wrap" style={{ borderBottom: '1px solid var(--border)' }}>
            <div className="relative flex-1" style={{ minWidth: 220 }}>
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
              <input value={busca} onChange={e => setBusca(e.target.value)}
                placeholder="Buscar por asunto, código o responsable…" className={`${inp} pl-8`} style={estilo} />
            </div>
            <select value={orden} onChange={e => setOrden(e.target.value as any)}
              className={inp} style={{ ...estilo, width: 170 }}>
              <option value="codigo">Por número (RAD-01…)</option>
              <option value="urgencia">Por urgencia</option>
            </select>
            <div className="flex gap-1 p-1 rounded-xl flex-wrap" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {([
                ['abiertos', `Abiertos (${vivos.length})`],
                ['decision', `Esperando decisión (${porDecidir.length})`],
                ['quietos', `Quietos (${quietos.length})`],
                ['vencidos', `Con vencidas (${conVencidas.length})`],
                ['resueltos', `Resueltos (${cerrados.length})`],
                ['todos', 'Todos'],
              ] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFiltro(k)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                  style={{ background: filtro === k ? 'var(--primary)' : 'transparent', color: filtro === k ? '#fff' : 'var(--text-dim)' }}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {visibles.map(a => {
              const nivel = NIVELES[a.nivel]
              const alertas = alertasDe(a)
              return (
                <button key={a.id} onClick={() => setAbierto(a)}
                  className="w-full text-left p-4 flex items-start gap-3 hover:bg-white/[0.02]">
                  <span className="text-base leading-none mt-0.5">{nivel.punto}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-black tabular-nums" style={{ color: 'var(--text-faint)' }}>
                        {a.codigo ?? '—'}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: `${PRIORIDADES_ASUNTO[a.prioridad].color}1A`, color: PRIORIDADES_ASUNTO[a.prioridad].color }}>
                        {PRIORIDADES_ASUNTO[a.prioridad].label.toUpperCase()}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: ESTADOS_ASUNTO[a.estado].color }}>
                        {ESTADOS_ASUNTO[a.estado].label}
                      </span>
                    </div>
                    <p className="text-sm font-bold mt-1" style={{ color: 'var(--text)' }}>{a.titulo}</p>
                    {a.decision_requerida && (
                      <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-dim)' }}>
                        <strong style={{ color: nivel.color }}>{nivel.corto}:</strong> {a.decision_requerida}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                      <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                        {a.responsable || 'Sin responsable'} · abierto hace {a.dias_abierto ?? 0} días
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                        {a.total_registros} {a.total_registros === 1 ? 'registro' : 'registros'}
                        {a.registros_abiertos > 0 ? ` · ${a.registros_abiertos} sin cerrar` : ' · todos cerrados'}
                        {a.reportes.length ? ` · ${a.reportes.length} de RePortal` : ''}
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                        último movimiento {dia(a.ultimo_movimiento_real)}
                      </span>
                      {/* En lo cerrado, cuándo se cerró es el dato que importa.
                          Lo de esta semana se marca: es lo que sale con lámina
                          propia en el informe a gerencia. */}
                      {a.estado === 'cerrado' && cerradoHace(a) !== null && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                          style={cerradoReciente(a)
                            ? { background: 'rgba(16,185,129,0.14)', color: '#10B981' }
                            : { color: 'var(--text-faint)' }}>
                          {cerradoReciente(a)
                            ? `resuelto esta semana · ${dia(a.fecha_cierre ?? a.ultimo_movimiento_real)}`
                            : `cerrado hace ${cerradoHace(a)} días`}
                        </span>
                      )}
                    </div>
                    {alertas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {alertas.map(al => (
                          <span key={al.clave} className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: `${al.color}18`, color: al.color }}>
                            {al.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
            {visibles.length === 0 && (
              <p className="text-sm text-center py-10" style={{ color: 'var(--text-faint)' }}>
                No hay asuntos con ese filtro.
              </p>
            )}
          </div>
        </div>
      )}

      {abierto && (
        <Detalle asunto={abierto} sueltos={sueltos}
          onCerrar={() => setAbierto(null)}
          onGuardado={() => { setAbierto(null); cargar() }}
          onError={setError} />
      )}
      {creando && (
        <Nuevo sueltos={sueltos} onCerrar={() => setCreando(false)}
          onListo={() => { setCreando(false); cargar() }} />
      )}
    </div>
  )
}

/** El detalle de un asunto: lo que se presenta y lo que se le pide a gerencia. */
function Detalle({ asunto, sueltos, onCerrar, onGuardado, onError }: {
  asunto: Asunto
  sueltos: Suelto[]
  onCerrar: () => void
  onGuardado: () => void
  onError: (e: string) => void
}) {
  const [f, setF] = useState({
    titulo: asunto.titulo,
    nivel: asunto.nivel as Nivel,
    estado: asunto.estado as EstadoAsunto,
    prioridad: asunto.prioridad as Prioridad,
    responsable: asunto.responsable ?? '',
    situacion: asunto.situacion ?? '',
    gestion_sst: asunto.gestion_sst ?? '',
    decision_requerida: asunto.decision_requerida ?? '',
    espera_desde: asunto.espera_desde ?? '',
  })
  const [registros, setRegistros] = useState<string[]>(asunto.registros.map(r => r.numero))
  const [guardando, setGuardando] = useState(false)
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }))
  const movimientos = useMemo(() => movimientosDe(asunto), [asunto])


  async function guardar() {
    setGuardando(true)
    const r = await fetch('/api/radar/asuntos', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: asunto.id, ...f, espera_desde: f.espera_desde || null, registros }),
    })
    setGuardando(false)
    if (!r.ok) { onError((await r.json().catch(() => ({}))).error ?? 'No se pudo guardar'); return }
    onGuardado()
  }

  const alertas = alertasDe(asunto)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-2xl rounded-2xl shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-black" style={{ color: 'var(--text-faint)' }}>
              {asunto.codigo} · abierto hace {asunto.dias_abierto} días · último movimiento {dia(asunto.ultimo_movimiento_real)}
            </p>
            <input value={f.titulo} onChange={e => set('titulo', e.target.value)}
              className="text-base font-bold mt-1 w-full bg-transparent outline-none" style={{ color: 'var(--text)' }} />
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={15} />
          </button>
        </div>

        {alertas.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {alertas.map(a => (
              <span key={a.clave} className="text-[11px] font-bold px-2.5 py-1 rounded-full"
                style={{ background: `${a.color}18`, color: a.color }}>{a.label}</span>
            ))}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
              Qué espera de gerencia
            </label>
            <select value={f.nivel} onChange={e => set('nivel', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(NIVELES) as Nivel[]).map(n => (
                <option key={n} value={n}>{NIVELES[n].punto} {NIVELES[n].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Estado</label>
            <select value={f.estado} onChange={e => set('estado', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(ESTADOS_ASUNTO) as EstadoAsunto[]).map(e2 => (
                <option key={e2} value={e2}>{ESTADOS_ASUNTO[e2].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Prioridad</label>
            <select value={f.prioridad} onChange={e => set('prioridad', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(PRIORIDADES_ASUNTO) as Prioridad[]).map(p => (
                <option key={p} value={p}>{PRIORIDADES_ASUNTO[p].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Responsable</label>
            <input value={f.responsable} onChange={e => set('responsable', e.target.value)}
              onBlur={e => set('responsable', e.target.value.toUpperCase())}
              placeholder="GERENCIA, MANTENIMIENTO, SST…" className={inp} style={estilo} />
          </div>
          {f.nivel === 'decision' && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
                Esperando decisión desde
              </label>
              <input type="date" value={f.espera_desde} max={hoyCol()}
                onChange={e => set('espera_desde', e.target.value)} className={inp} style={estilo} />
              <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>
                De aquí sale el cronómetro que ve gerencia. Si se deja vacío, cuenta desde que se abrió el asunto.
              </p>
            </div>
          )}
        </div>

        {/* Lo que se movió, sacado de la matriz. No lo escribe nadie: si un
            registro se cerró allá, aquí aparece con su fecha y con lo que
            quedó de evidencia. Es la respuesta a «cambié algo en la matriz,
            ¿el Radar se enteró?». */}
        {movimientos.length > 0 && (
          <div className="p-3 rounded-xl"
            style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.25)' }}>
            <p className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: '#10B981' }}>
              <CheckCircle size={11} /> Lo que se movió en la matriz, últimos 30 días
            </p>
            <div className="space-y-1.5 mt-2">
              {movimientos.map(m => (
                <div key={m.numero + m.fecha} className="flex items-start gap-2">
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded flex-shrink-0"
                    style={m.cerrado
                      ? { background: 'rgba(16,185,129,0.16)', color: '#10B981' }
                      : { background: 'var(--bg-card)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                    {m.numero}
                  </span>
                  <p className="text-[11px] min-w-0" style={{ color: 'var(--text-dim)' }}>
                    <strong style={{ color: m.cerrado ? '#10B981' : 'var(--text)' }}>
                      {m.cerrado ? 'se cerró' : 'se movió'} el {dia(m.fecha)}
                    </strong>
                    {m.que ? ` · ${m.que.slice(0, 180)}` : ''}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-[10px] mt-2" style={{ color: 'var(--text-faint)' }}>
              Esto sale solo de la matriz. Lo de abajo es lo que usted redacta para el comité.
            </p>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Situación actual
          </label>
          <textarea rows={3} value={f.situacion} onChange={e => set('situacion', e.target.value)}
            placeholder="Cómo está hoy el asunto. Esto solo cambia cuando cambia la situación, no cada semana."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Qué ha hecho SST
          </label>
          <textarea rows={3} value={f.gestion_sst} onChange={e => set('gestion_sst', e.target.value)}
            placeholder="Lo verificado, cotizado, registrado y solicitado. Es lo que responde cuando preguntan por qué lleva tanto."
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Qué necesitamos de gerencia
          </label>
          <textarea rows={3} value={f.decision_requerida} onChange={e => set('decision_requerida', e.target.value)}
            placeholder="La petición concreta: autorizar, ordenar, priorizar, aprobar presupuesto…"
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        {/* Los registros que lo componen: de ahí sale el movimiento. */}
        <div>
          <p className="text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Registros de la matriz ({registros.length})
          </p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {registros.map(n => {
              const r = asunto.registros.find(x => x.numero === n)
              const cerrado = r?.estado === 'CERRADA'
              return (
                <span key={n} className="text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1"
                  style={{
                    background: cerrado ? 'rgba(16,185,129,0.1)' : 'var(--bg)',
                    border: `1px solid ${cerrado ? 'rgba(16,185,129,0.3)' : 'var(--border)'}`,
                    color: cerrado ? '#10B981' : 'var(--text)',
                  }}
                  title={r?.descripcion ?? ''}>
                  {cerrado ? <CheckCircle size={10} /> : <Clock size={10} />} {n}
                  <button onClick={() => setRegistros(p => p.filter(x => x !== n))} style={{ color: 'var(--text-faint)' }}>
                    <X size={10} />
                  </button>
                </span>
              )
            })}
            {registros.length === 0 && (
              <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                Sin registros: el movimiento no se podrá calcular solo.
              </span>
            )}
          </div>
          <EscogerRegistros sueltos={sueltos} escogidos={registros}
            onCambio={setRegistros} conFichas={false} />
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={async () => {
              if (!window.confirm('¿Borrar este asunto? Los registros y reportes no se borran, solo dejan de estar agrupados.')) return
              const r = await fetch(`/api/radar/asuntos?id=${asunto.id}`, { method: 'DELETE' })
              if (r.ok) onGuardado()
            }}
            className="p-2 rounded-lg" title="Borrar asunto" style={{ color: '#EF4444' }}>
            <Trash2 size={14} />
          </button>
          <div className="flex-1" />
          <button onClick={onCerrar} className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button onClick={guardar} disabled={guardando}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60"
            style={{ background: '#6366F1', color: '#fff' }}>
            {guardando && <Loader2 size={13} className="animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </div>
  )
}

/** Abrir un asunto nuevo. */
function Nuevo({ sueltos, onCerrar, onListo }: {
  sueltos: Suelto[]
  onCerrar: () => void
  onListo: () => void
}) {
  const [f, setF] = useState({
    titulo: '', nivel: 'seguimiento', prioridad: 'media', estado: 'en_gestion',
    responsable: '', decision_requerida: '', gestion_sst: '', situacion: '', fecha_apertura: hoyCol(),
  })
  const [registros, setRegistros] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }))

  async function crear() {
    setGuardando(true); setError(null)
    const r = await fetch('/api/radar/asuntos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, registros }),
    })
    setGuardando(false)
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? 'No se pudo crear'); return }
    onListo()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
      <div className="w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-3 max-h-[88vh] overflow-y-auto"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>Nuevo asunto</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Un tema, no un hallazgo: lo que gerencia puede decidir de una sola vez.
            </p>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }}>
            <X size={15} />
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Asunto *</label>
          <input value={f.titulo} onChange={e => set('titulo', e.target.value)} autoFocus
            placeholder="Ej.: Protección contra caídas y seguridad en reservorios"
            className={inp} style={estilo} />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
              Qué espera de gerencia
            </label>
            <select value={f.nivel} onChange={e => set('nivel', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(NIVELES) as Nivel[]).map(n => (
                <option key={n} value={n}>{NIVELES[n].punto} {NIVELES[n].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Prioridad</label>
            <select value={f.prioridad} onChange={e => set('prioridad', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(PRIORIDADES_ASUNTO) as Prioridad[]).map(p => (
                <option key={p} value={p}>{PRIORIDADES_ASUNTO[p].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Estado</label>
            <select value={f.estado} onChange={e => set('estado', e.target.value)} className={inp} style={estilo}>
              {(Object.keys(ESTADOS_ASUNTO) as EstadoAsunto[]).map(e2 => (
                <option key={e2} value={e2}>{ESTADOS_ASUNTO[e2].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>Responsable</label>
            <input value={f.responsable} onChange={e => set('responsable', e.target.value)}
              onBlur={e => set('responsable', e.target.value.toUpperCase())}
              placeholder="GERENCIA, MANTENIMIENTO…" className={inp} style={estilo} />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Qué necesitamos de gerencia
          </label>
          <textarea rows={2} value={f.decision_requerida} onChange={e => set('decision_requerida', e.target.value)}
            className={inp} style={{ ...estilo, resize: 'none' }} />
        </div>

        <div>
          <label className="block text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-dim)' }}>
            Registros de la matriz que lo componen ({registros.length})
          </label>
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {registros.map(n => (
              <span key={n} className="text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                {n}
                <button onClick={() => setRegistros(p => p.filter(x => x !== n))} style={{ color: 'var(--text-faint)' }}>
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
          <EscogerRegistros sueltos={sueltos} escogidos={registros} onCambio={setRegistros} />
        </div>

        {error && <p className="text-xs" style={{ color: '#EF4444' }}>{error}</p>}

        <div className="flex gap-2 pt-1">
          <button onClick={onCerrar} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            Cancelar
          </button>
          <button onClick={crear} disabled={guardando || !f.titulo.trim()}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
            style={{ background: '#6366F1', color: '#fff' }}>
            {guardando ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Crear asunto
          </button>
        </div>
      </div>
    </div>
  )
}
