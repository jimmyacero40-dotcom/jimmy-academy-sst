'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Loader2, Check, AlertTriangle, Download, Save, Lock, Unlock,
  ChevronLeft, X, Info, CheckCheck,
} from 'lucide-react'
import { exportarInspeccion } from '@/lib/inspeccion-pdf'
import {
  MARCAS, criteriosDe, criteriosDeLaHoja, contar, contarTodo, loQueFalta, lugarDe, textoHallazgo,
  cumplimientoFirme, avance, esInventario, sinUsar, criteriosVigentes,
  esDoble, opcionesDe,
  type Inspeccion, type ItemInspeccion, type Marca,
} from '@/lib/inspecciones'
import { tipoDe } from '@/lib/recursos'
import PadFirma from '@/components/comites/PadFirma'

/** La ayuda que sale al dejar el cursor encima, o al tocarla en el celular. */
function Ayuda({ texto }: { texto: string }) {
  const [v, setV] = useState(false)
  return (
    <span className="relative inline-flex items-center">
      <button type="button" onMouseEnter={() => setV(true)} onMouseLeave={() => setV(false)}
        onClick={e => { e.preventDefault(); setV(x => !x) }}
        className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <Info size={9} style={{ color: 'var(--text-faint)' }} />
      </button>
      {v && (
        <span className="absolute left-5 top-0 z-30 w-56 rounded-lg p-2 text-[11px] font-normal leading-snug shadow-xl"
          style={{ background: 'var(--bg-card-hover)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
          {texto}
        </span>
      )}
    </span>
  )
}

/**
 * Diligenciar una inspección.
 *
 * En campo esto se abre en el celular, así que no es una tabla ancha: es una
 * tarjeta por elemento, y cada criterio una línea con sus tres botones. La
 * tabla de 17 columnas del papel no se puede tocar con el dedo.
 *
 * Lo que se marca se guarda al tocarlo, no al final: alguien que camina una
 * bodega con el celular en la mano pierde señal, y una hora de inspección que
 * se perdió por no haber apretado «Guardar» no se repite.
 */
/** Cómo está un insumo. Bueno cuenta como cumple; malo, como no cumple. */
const ESTADOS_INSUMO = [
  { id: 'bueno' as const, nombre: 'BUENO', color: '#10B981',
    ayuda: 'Está, sirve y no se ha vencido.' },
  { id: 'malo' as const, nombre: 'MALO', color: '#EF4444',
    ayuda: 'Falta, está dañado o ya se venció. Cuenta como no cumple.' },
]

export default function DiligenciarPage() {
  const params = useParams()
  const router = useRouter()
  const id = String(params?.id ?? '')

  const [ins, setIns] = useState<Inspeccion | null>(null)
  const [puedeEditar, setPuedeEditar] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [faltas, setFaltas] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  // El membrete del PDF. La hoja de la empresa lo lleva, así que el PDF
  // también: sin él el formato impreso no se parece al de siempre.
  const [empresa, setEmpresa] = useState<{ name: string; logo_url: string | null }>(
    { name: 'AgroVenture Capital', logo_url: null })
  // Las rúbricas guardadas, las mismas de la lista de asistencia. La hoja
  // lleva una raya de firma, y una raya en blanco en un soporte del SG-SST
  // es una inspección que nadie firmó.
  const [firmas, setFirmas] = useState<
    { id: string; nombre: string; cargo: string | null; imagen: string }[]>([])

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const r = await fetch(`/api/inspecciones?id=${id}`, { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo cargar'); return }
      setIns(d.inspeccion)
      setPuedeEditar(!!d.puedeEditar)
    } finally { setCargando(false) }
  }, [id])

  useEffect(() => { if (id) cargar() }, [id, cargar])

  useEffect(() => {
    fetch('/api/firmas-capacitador', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : [])
      .then(d => setFirmas(Array.isArray(d) ? d : []))
      .catch(() => { /* sin firmas la raya queda en blanco, para firmar a mano */ })

    fetch('/api/company-info', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.name) setEmpresa({ name: d.name, logo_url: d.logo_url ?? null }) })
      .catch(() => { /* sin membrete el PDF sale igual, con el nombre */ })
  }, [])

  /** El nombre de un criterio: el escrito arriba, si la hoja los deja en blanco. */
  const nombreDe = useCallback((cr: { id: string; titulo: string }) =>
    ins?.formato?.criterios_nombrables
      ? String(((ins?.items ?? [])[0]?.notas ?? {})['titulo.' + cr.id] ?? '') || '—'
      : cr.titulo, [ins])

  const criterios = useMemo(
    () => criteriosDeLaHoja(ins?.formato, ins?.items), [ins])
  /** Todas las columnas de la hoja, nombradas o no: es donde se nombran. */
  const criteriosTodos = useMemo(
    () => criteriosDe({ grupos: ins?.formato?.grupos ?? [] }), [ins])
  /**
   * La cédula trae de quién es: el nombre y el cargo salen del personal, para
   * no volver a escribir lo que ya está. Quedan escribibles: si la persona no
   * está registrada, o el cargo de ese día es otro, se corrige a mano.
   */
  const traerTrabajador = useCallback(async (it: ItemInspeccion, cedula: string) => {
    const datos: Record<string, string> = { ...(it.datos ?? {}), cedula }
    try {
      const r = await fetch('/api/inspecciones/trabajador?cedula='
        + encodeURIComponent(cedula))
      const persona = r.ok ? (await r.json()).persona : null
      if (persona) {
        if (persona.nombre) datos.nombre = persona.nombre
        if (persona.labor) datos.labor = persona.labor
      }
    } catch { /* sin red se queda lo escrito; el resto se llena a mano */ }
    setIns(prev => prev && ({ ...prev, items: (prev.items ?? []).map(x =>
      x.id === it.id ? { ...x, datos } : x) }))
    guardarItem(it.id, { datos })
  }, [])

  /** Si una columna en blanco todavía no tiene nombre, no se pregunta. */
  const sinNombrar = useCallback((cr: { id: string }) =>
    ins?.formato?.criterios_nombrables === true
    && !String(((ins?.items ?? [])[0]?.notas ?? {})['titulo.' + cr.id] ?? '').trim(),
    [ins])
  const cerrada = ins?.estado === 'cerrada'
  // Cuando el formato no se arma del inventario, lo que describe cada
  // renglón se escribe: la cédula, el nombre y la labor del trabajador.
  const [desplegados, setDesplegados] = useState<Set<string>>(new Set())
  const columnasEscritas = (ins?.formato?.tipo_recurso ? [] :
    (ins?.formato?.columnas_elemento ?? []).flatMap(b => b.columnas ?? []))
    .filter(col => col?.clave && col?.etiqueta)
  const editable = puedeEditar && !cerrada

  /**
   * Guarda en el servidor lo que se acaba de marcar, sin esperar al final.
   *
   * Los guardados de un mismo elemento van EN FILA, uno detrás de otro. Antes
   * salían todos a la vez y las respuestas volvían desordenadas: la respuesta
   * de la primera marca —que todavía no sabía de la segunda— llegaba después
   * y pisaba el estado. Eso es lo que se veía como un semáforo: la marca se
   * prendía y se apagaba sola.
   *
   * Si llega otra marca mientras hay una en vuelo, no se manda una segunda
   * petición: se guarda como la siguiente y se manda al volver. Cada cambio
   * lleva el estado completo del elemento, así que basta con la última.
   */
  const enVuelo = useRef<Set<string>>(new Set())
  const enEspera = useRef<Map<string, any>>(new Map())

  const guardarItem = useCallback(async function guardar(itemId: string, cambios: any) {
    // Lo que se escribió se pinta ya en la pantalla, antes de guardar. Si una
    // respuesta anterior llega después y trae el valor viejo, no lo pisa: la
    // pantalla lo conserva y la revisión de cierre lee lo mismo que se ve.
    setIns(prev => prev && ({
      ...prev,
      items: (prev.items ?? []).map((x: any) => x.id === itemId ? { ...x, ...cambios } : x),
    }))
    if (enVuelo.current.has(itemId)) { enEspera.current.set(itemId, cambios); return }
    enVuelo.current.add(itemId)
    setError(null)
    try {
      const r = await fetch('/api/inspecciones', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, items: [{ id: itemId, ...cambios }] }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo guardar lo que marcó'); return }
      // Lo que se escribió en pantalla manda: el servidor solo lo guarda, no
      // lo transforma. De la respuesta se toma lo que la pantalla no edita
      // —el código, el consecutivo, el estado—, pero todo lo diligenciado se
      // queda como está, para que una respuesta en camino no borre lo que se
      // acaba de marcar.
      //
      // Antes solo se protegían las marcas de criterio, y por eso en las
      // hojas de inventario —el botiquín, con sus cantidades y fechas— la
      // marca se prendía y se apagaba: la respuesta de la marca anterior
      // llegaba con el inventario viejo y pisaba la nueva.
      setIns(prev => {
        if (!prev) return d.inspeccion
        const DILIGENCIADO = [
          'respuestas', 'inventario', 'notas', 'datos',
          'plan', 'grupos_na', 'hallazgo',
        ] as const
        const locales = new Map(
          (prev.items ?? []).map((x: any) => [x.id, x]))
        return {
          ...d.inspeccion,
          items: (d.inspeccion.items ?? []).map((x: any) => {
            const mio = locales.get(x.id)
            if (!mio) return x
            const junto: any = { ...x }
            for (const campo of DILIGENCIADO) {
              if (mio[campo] !== undefined) junto[campo] = mio[campo]
            }
            return junto
          }),
        }
      })
    } finally {
      enVuelo.current.delete(itemId)
      const pendiente = enEspera.current.get(itemId)
      if (pendiente) { enEspera.current.delete(itemId); guardar(itemId, pendiente) }
    }
  }, [id])

  /** Marca un criterio. Volver a tocar la misma marca la quita. */
  function marcar(item: ItemInspeccion, criterioId: string, m: Marca) {
    if (!editable || !ins) return
    const actuales = { ...(item.respuestas ?? {}) }
    if (actuales[criterioId] === m) delete actuales[criterioId]
    else actuales[criterioId] = m

    // Se pinta ya y se guarda detrás: en campo nadie espera al servidor
    // entre un criterio y el siguiente.
    setIns(prev => prev && ({
      ...prev,
      items: (prev.items ?? []).map(x =>
        x.id === item.id ? { ...x, respuestas: actuales } : x),
    }))
    guardarItem(item.id, { respuestas: actuales })
  }

  /** Todo en C de un golpe, para el caso normal: el extintor está bien. */
  function todoC(item: ItemInspeccion) {
    if (!editable || !ins) return
    const actuales = { ...(item.respuestas ?? {}) }
    const inv = { ...(item.inventario ?? {}) }
    for (const c of criteriosVigentes(criterios, item.grupos_na)) {
      if (esInventario(c)) {
        if (!inv[c.id]?.estado) inv[c.id] = { ...(inv[c.id] ?? {}), estado: 'bueno' }
      } else if (!actuales[c.id]) actuales[c.id] = 'C'
    }
    setIns(prev => prev && ({
      ...prev,
      items: (prev.items ?? []).map(x =>
        x.id === item.id ? { ...x, respuestas: actuales, inventario: inv } : x),
    }))
    guardarItem(item.id, { respuestas: actuales, inventario: inv })
  }

  async function guardarCabeza(cambios: any) {
    if (!editable) return
    setError(null)
    const r = await fetch('/api/inspecciones', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...cambios }),
    })
    const d = await r.json()
    if (!r.ok) { setError(d?.error || 'No se pudo guardar'); return }
    setIns(d.inspeccion)
  }

  async function cerrar() {
    setGuardando(true); setError(null); setAviso(null); setFaltas([])
    try {
      const r = await fetch('/api/inspecciones', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, cerrar: true }),
      })
      const d = await r.json()
      if (!r.ok) {
        setError(d?.error || 'No se pudo cerrar')
        setFaltas(d?.faltas ?? [])
        return
      }
      setIns(d.inspeccion)
      // Al cerrar se vuelve a la lista: ahí se ve que quedó cerrada, con su aviso.
      sessionStorage.setItem('inspeccion-cerrada', String(d.inspeccion?.consecutivo ?? ins?.consecutivo ?? ''))
      router.push('/dashboard/inspecciones')
    } finally { setGuardando(false) }
  }

  async function reabrir() {
    if (!window.confirm(
      '¿Volver a abrir la inspección?\n\n'
      + 'Queda en borrador y se puede cambiar lo que se marcó. El PDF que ya '
      + 'haya bajado y firmado deja de coincidir con lo que diga la plataforma.'
    )) return
    setGuardando(true)
    try {
      const r = await fetch('/api/inspecciones', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, cerrar: false }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || 'No se pudo abrir'); return }
      setIns(d.inspeccion)
      setAviso('Quedó en borrador.')
    } finally { setGuardando(false) }
  }

  const campo = 'w-full px-3 py-2 rounded-lg text-sm outline-none'
  const estiloCampo = {
    background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)',
  }

  if (cargando) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={26} className="animate-spin mx-auto mb-3" style={{ color: 'var(--primary)' }} />
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Abriendo la inspección…</p>
      </div>
    )
  }
  if (!ins) {
    return (
      <div className="p-10 text-center">
        <p className="font-bold" style={{ color: 'var(--text)' }}>
          {error || 'Esa inspección no existe'}
        </p>
        <button onClick={() => router.push('/dashboard/inspecciones')}
          className="mt-3 text-sm font-bold" style={{ color: 'var(--primary)' }}>
          Volver a las inspecciones
        </button>
      </div>
    )
  }

  const items = ins.items ?? []
  const total = contarTodo(items, criterios)
  const pendientes = loQueFalta(items, criterios)
  const firme = cumplimientoFirme(total)
  const vaEn = avance(total)
  const def = tipoDe(ins.formato?.tipo_recurso ?? 'extintor')
  const camposInfo = (ins.formato?.campos_elemento ?? [])
    .map(c => def.campos.find(x => x.clave === c))
    .filter(Boolean) as { clave: string; etiqueta: string; unidad?: string }[]

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-24">
      <button onClick={() => router.push('/dashboard/inspecciones')}
        className="text-xs font-bold flex items-center gap-1 mb-3"
        style={{ color: 'var(--text-dim)' }}>
        <ChevronLeft size={13} /> Inspecciones
      </button>

      {/* ── El encabezado ───────────────────────────────────────────── */}
      <div className="rounded-2xl p-4 mb-4"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black font-mono" style={{ color: 'var(--text)' }}>
                {ins.consecutivo}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded"
                style={cerrada
                  ? { background: 'rgba(16,185,129,0.2)', color: '#34D399' }
                  : { background: 'rgba(245,158,11,0.2)', color: '#FBBF24' }}>
                {cerrada ? 'Cerrada' : 'Borrador'}
              </span>
            </div>
            <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--text)' }}>
              {ins.formato?.codigo} · {ins.formato?.nombre}
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              {lugarDe(ins) || 'Toda la empresa'}
              {' · '}{ins.fecha}{ins.hora ? ` ${ins.hora}` : ''}
            </p>
          </div>

          <div className="text-right shrink-0">
            {/* Mientras falte algo por marcar no se muestra porcentaje: se
                muestra cuánto se lleva. Un 100% con un criterio marcado hace
                creer que la hoja está lista. */}
            <p className="text-3xl font-black font-mono"
              style={{
                color: firme === null ? 'var(--text-faint)'
                  : firme >= 90 ? '#10B981'
                  : firme >= 70 ? '#F59E0B' : '#EF4444',
              }}>
              {firme === null ? `${vaEn.hechos}/${vaEn.total}` : `${firme}%`}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wide"
              style={{ color: firme === null ? '#F59E0B' : 'var(--text-faint)' }}>
              {firme === null ? 'sin terminar' : 'cumplimiento'}
            </p>
            <p className="text-[11px] mt-1 font-mono" style={{ color: 'var(--text-dim)' }}>
              C {total.c} · NC {total.nc} · NA {total.na}
              {total.faltan ? ` · faltan ${total.faltan}` : ''}
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4"
          style={{ borderTop: '1px solid var(--border)' }}>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Lugar
                <Ayuda texto="Lo que va en la casilla «Lugar» de la hoja. Si lo deja vacío se escribe la finca y el sitio; si escribe algo, manda lo que escribió." />
              </label>
              <input defaultValue={ins.lugar ?? ''} disabled={!editable}
                placeholder={[ins.finca_nombre, ins.sitio_nombre].filter(Boolean).join(' - ') || 'Escriba el lugar'}
                onBlur={e => guardarCabeza({ lugar: e.target.value })}
                className={campo} style={estiloCampo} />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Responsable de la inspección
              </label>
              <input defaultValue={ins.responsable_nombre ?? ''} disabled={!editable}
                onBlur={e => guardarCabeza({ responsable_nombre: e.target.value })}
                className={campo} style={estiloCampo} />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Cargo
              </label>
              <input defaultValue={ins.responsable_cargo ?? ''} disabled={!editable}
                onBlur={e => guardarCabeza({ responsable_cargo: e.target.value })}
                className={campo} style={estiloCampo} />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
                Responsable del lugar
                <Ayuda texto="Quién responde por el sitio. No es quien inspecciona: es a quien hay que avisarle lo que salió mal." />
              </label>
            <input defaultValue={ins.responsable_lugar ?? ''} disabled={!editable}
              onBlur={e => guardarCabeza({ responsable_lugar: e.target.value })}
              className={campo} style={estiloCampo} />
          </div>
        </div>

        {/* La segunda firma: el responsable del lugar firma ahí mismo, en el
            celular. Solo la pide la hoja que trae dos rayas para firmar. */}
        {(ins.formato?.cortes_f?.firmas?.length ?? 0) > 1 && (
          <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
            <p className="text-xs font-bold mb-2" style={{ color: 'var(--text-dim)' }}>
              {ins.formato?.cortes_f?.firmas?.[1]?.etiqueta ?? 'FIRMA DEL RESPONSABLE'}
            </p>
            {ins.firma_responsable_lugar ? (
              <div className="flex items-center gap-3 flex-wrap">
                <div className="rounded-xl p-2"
                  style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ins.firma_responsable_lugar} alt="firma del responsable del lugar"
                    className="h-16" />
                </div>
                <div>
                  <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    Firmado{ins.responsable_lugar ? ' por ' + ins.responsable_lugar : ''}.
                  </p>
                  {editable && (
                    <button
                      onClick={() => guardarCabeza({ firma_responsable_lugar: null })}
                      className="mt-1 text-[11px] font-bold"
                      style={{ color: '#F87171' }}>
                      Borrar y volver a firmar
                    </button>
                  )}
                </div>
              </div>
            ) : editable ? (
              <>
                <p className="text-[11px] mb-2" style={{ color: 'var(--text-faint)' }}>
                  Páselo al responsable del lugar para que firme con el dedo, o
                  suba la foto de su firma en papel.
                </p>
                <PadFirma onFirmar={f => guardarCabeza({ firma_responsable_lugar: f })} />
              </>
            ) : (
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                Sin firmar. La hoja sale con la raya en blanco, para firmarla a mano.
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-xl p-3 text-sm"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171' }}>
          <p className="font-bold">{error}</p>
          {faltas.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-xs">
              {faltas.map((f, i) => <li key={i}>· {f}</li>)}
            </ul>
          )}
        </div>
      )}
      {aviso && (
        <div className="mb-3 rounded-xl p-3 text-sm"
          style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', color: '#34D399' }}>
          {aviso}
        </div>
      )}

      {ins.formato?.indicaciones && (
        <p className="text-[11px] mb-3 px-1" style={{ color: 'var(--text-faint)' }}>
          <strong>Indicaciones:</strong> {ins.formato.indicaciones}
        </p>
      )}


      {/* ── Las columnas que se nombran al diligenciar ──────────────── */}
      {ins.formato?.criterios_nombrables && items[0] && (
        <div className="glass-card rounded-2xl p-3 mb-3">
          <p className="text-[11px] font-bold mb-2" style={{ color: 'var(--text-faint)' }}>
            Escriba de qué es cada columna: son los elementos que revisó.
          </p>
          <div className="grid gap-2"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))' }}>
            {criteriosTodos.map((cr, i) => (
              <label key={cr.id} className="block">
                <span className="text-[10px] font-mono"
                  style={{ color: 'var(--text-faint)' }}>{i + 1}</span>
                <input disabled={!editable}
                  defaultValue={String((items[0].notas ?? {})['titulo.' + cr.id] ?? '')}
                  onBlur={e => {
                    const it = items[0]
                    const notas = { ...(it.notas ?? {}), ['titulo.' + cr.id]: e.target.value }
                    setIns(prev => prev && ({ ...prev, items: (prev.items ?? []).map(x =>
                      x.id === it.id ? { ...x, notas } : x) }))
                    guardarItem(it.id, { notas })
                  }}
                  className="mt-0.5 w-full rounded-lg px-2 py-1.5 text-xs disabled:opacity-60"
                  style={{ background: 'var(--surface-2)',
                    border: '1px solid var(--border)', color: 'var(--text)' }} />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* ── El formato que es formulario, no tabla de criterios ─────── */}
      {ins.formato?.cortes_h && items[0] && (
        <div className="space-y-3">
          {ins.formato.cortes_h.secciones.map(sec => {
            const it = items[0]
            // Todo lo que se escribe en el formulario vive en las notas del
            // único renglón: los campos por su clave y las celdas de las
            // tablas como «plan.2.responsable».
            const puesto = (clave: string) => String((it.notas ?? {})[clave] ?? '')
            const escribir = (clave: string, texto: string) => {
              const notas = { ...(it.notas ?? {}), [clave]: texto }
              setIns(prev => prev && ({ ...prev, items: (prev.items ?? []).map(x =>
                x.id === it.id ? { ...x, notas } : x) }))
              guardarItem(it.id, { notas })
            }
            const marcar = (clave: string, opcion: string) =>
              escribir(clave, puesto(clave) === opcion ? '' : opcion)
            const enCelda = (clave: string, fila: number, col: string) =>
              `${clave}.${fila}.${col}`

            return (
              <div key={sec.id} className="glass-card rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5"
                  style={{ background: 'rgba(16,185,129,0.1)',
                    borderBottom: '1px solid var(--border)' }}>
                  <p className="text-xs font-black tracking-wide"
                    style={{ color: '#34D399' }}>{sec.titulo}</p>
                </div>
                <div className="p-3 space-y-3">
                  {sec.filas.map((fila, i) => {
                    if (fila.clase === 'casillas') {
                      return (
                        <div key={i} className="flex flex-wrap gap-2">
                          {fila.opciones.map(op => (
                            <button key={op.texto} disabled={!editable}
                              onClick={() => marcar(fila.clave, op.texto)}
                              className="px-3 py-2 rounded-lg text-[11px] font-bold disabled:opacity-60"
                              style={puesto(fila.clave) === op.texto
                                ? { background: 'rgba(16,185,129,0.25)', color: '#34D399',
                                    border: '1px solid #10B981' }
                                : { background: 'var(--surface-2)', color: 'var(--text-faint)',
                                    border: '1px solid var(--border)' }}>
                              {op.texto}
                            </button>
                          ))}
                        </div>
                      )
                    }
                    if (fila.clase === 'campos') {
                      const conNombre = fila.campos.filter(cp => cp.clave)
                      if (!conNombre.length) return null
                      return (
                        <div key={i} className="grid gap-3"
                          style={{ gridTemplateColumns:
                            `repeat(${Math.min(conNombre.length, 2)}, minmax(0, 1fr))` }}>
                          {conNombre.map(cp => (
                            <label key={cp.clave} className="block">
                              <span className="text-[10px] font-bold uppercase tracking-wide"
                                style={{ color: 'var(--text-faint)' }}>
                                {cp.etiqueta || 'Dato'}
                              </span>
                              <input defaultValue={puesto(cp.clave)} disabled={!editable}
                                onBlur={e => escribir(cp.clave, e.target.value)}
                                className="mt-1 w-full rounded-lg px-3 py-2 text-sm disabled:opacity-60"
                                style={{ background: 'var(--surface-2)',
                                  border: '1px solid var(--border)', color: 'var(--text)' }} />
                            </label>
                          ))}
                        </div>
                      )
                    }
                    if (fila.clase === 'franja') return null
                    return (
                      <div key={i} className="space-y-2">
                        {Array.from({ length: fila.renglones }, (_, r) => (
                          <div key={r} className="flex gap-2 items-start">
                            <span className="mt-2 text-[11px] font-mono w-5 text-right"
                              style={{ color: 'var(--text-faint)' }}>{r + 1}</span>
                            <div className="flex-1 grid gap-2"
                              style={{ gridTemplateColumns:
                                `repeat(${fila.columnas.length}, minmax(0, 1fr))` }}>
                              {fila.columnas.map(col => (
                                <input key={col.clave} disabled={!editable}
                                  placeholder={col.etiqueta}
                                  defaultValue={puesto(enCelda(fila.clave, r, col.clave))}
                                  onBlur={e =>
                                    escribir(enCelda(fila.clave, r, col.clave), e.target.value)}
                                  className="w-full rounded-lg px-3 py-2 text-sm disabled:opacity-60"
                                  style={{ background: 'var(--surface-2)',
                                    border: '1px solid var(--border)', color: 'var(--text)' }} />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Una tarjeta por elemento ────────────────────────────────── */}
      <div className="space-y-3">
        {(ins.formato?.cortes_h ? [] : items).map((it, i) => {
          const p = contar(it.respuestas,
            criteriosVigentes(criterios, it.grupos_na), it.inventario)
          const pFirme = cumplimientoFirme(p)
          const pVaEn = avance(p)
          // Un espacio que nadie tocó no es un descuido: es un espacio que
          // sobró. Al cerrar la inspección queda cerrado con una línea, como
          // se raya en papel, y no estorba para cerrar.
          const noUsado = sinUsar(it, criterios)
          // Un renglón en blanco no necesita ocupar toda la pantalla: se
          // muestra plegado hasta que alguien lo abra o escriba en él.
          const enBlanco = noUsado
            && !Object.values(it.datos ?? {}).some(v => String(v ?? '').trim())
          const plegado = enBlanco && !desplegados.has(it.id)
            && items.filter(x => sinUsar(x, criterios)
              && !Object.values(x.datos ?? {}).some(v => String(v ?? '').trim()))
              .findIndex(x => x.id === it.id) > 0
          return (
            <div key={it.id} className="rounded-2xl overflow-hidden"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              {/* Quién es este elemento: todo sale del inventario */}
              <div className="p-3 flex items-start justify-between gap-3 flex-wrap"
                style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-card-hover)' }}>
                <div className="min-w-0 flex-1">
                  {columnasEscritas.length > 0 ? (
                    // Lo que describe el renglón no sale del inventario: se
                    // escribe, como la cédula y el nombre del trabajador en
                    // la hoja de elementos de protección personal.
                    <div className="flex flex-wrap gap-2">
                      <span className="font-black font-mono text-sm self-center"
                        style={{ color: 'var(--text-faint)' }}>{i + 1}</span>
                      {columnasEscritas.map(col => (
                        // La llave lleva el valor para que el campo se
                        // refresque cuando la cédula trae el nombre y el cargo.
                        <label key={col.clave + ':' + String((it.datos ?? {})[col.clave] ?? '')}
                          className="min-w-[8rem]">
                          <span className="block text-[10px] mb-0.5"
                            style={{ color: 'var(--text-dim)' }}>{col.etiqueta}</span>
                          <input
                            defaultValue={String((it.datos ?? {})[col.clave] ?? '')}
                            disabled={!editable}
                            onBlur={e => {
                              const antes = String((it.datos ?? {})[col.clave] ?? '')
                              if (e.target.value === antes) return
                              if (col.clave === 'cedula') {
                                traerTrabajador(it, e.target.value); return
                              }
                              const datos = { ...(it.datos ?? {}), [col.clave]: e.target.value }
                              setIns(prev => prev && ({ ...prev, items: (prev.items ?? []).map(x =>
                                x.id === it.id ? { ...x, datos } : x) }))
                              guardarItem(it.id, { datos })
                            }}
                            className="w-full h-8 rounded-lg px-2 text-xs disabled:opacity-60"
                            style={{ background: 'var(--surface-2)',
                              border: '1px solid var(--border)', color: 'var(--text)' }} />
                        </label>
                      ))}
                    </div>
                  ) : (<>
                  <p className="font-black font-mono text-sm" style={{ color: 'var(--text)' }}>
                    {it.codigo ?? '(sin código)'}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                    {[it.sitio_nombre, it.ubicacion].filter(Boolean).join(' · ') || 'sin ubicación'}
                  </p></>)}
                  {camposInfo.length > 0 && (
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                      {camposInfo.map(c => {
                        const v = (it.datos ?? {})[c.clave]
                        if (v === undefined || v === null || v === '') return null
                        return `${c.etiqueta}: ${v}${c.unidad ? ' ' + c.unidad : ''}`
                      }).filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-lg font-black font-mono"
                      style={{
                        color: noUsado ? 'var(--text-faint)'
                          : pFirme === null ? '#F59E0B'
                          : pFirme === 100 ? '#10B981'
                          : pFirme >= 70 ? '#F59E0B' : '#EF4444',
                      }}>
                      {noUsado ? '—'
                        : pFirme === null ? `${pVaEn.hechos}/${pVaEn.total}` : `${pFirme}%`}
                    </p>
                    <p className="text-[10px] font-mono"
                      style={{ color: noUsado ? 'var(--text-faint)'
                        : p.faltan ? '#F59E0B' : 'var(--text-faint)' }}>
                      {noUsado ? 'sin usar' : p.faltan ? `faltan ${p.faltan}` : `${p.nc} NC`}
                    </p>
                  </div>
                  {plegado ? (
                    <button
                      onClick={() => setDesplegados(prev => new Set(prev).add(it.id))}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                      style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}>
                      Abrir
                    </button>
                  ) : editable && p.faltan > 0 && (
                    <button onClick={() => todoC(it)}
                      title="Marcar en C todo lo que falte de este elemento. Lo que ya marcó no se toca."
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1"
                      style={{ background: 'rgba(16,185,129,0.15)', color: '#34D399' }}>
                      <CheckCheck size={12} /> Todo C
                    </button>
                  )}
                </div>
              </div>

              {/* Los criterios, por grupo. Un renglón en blanco va plegado:
                  la hoja no tiene por qué ser un montón de espacios vacíos. */}
              {!plegado && (<>
              <div className="p-3 space-y-3">
                {(ins.formato?.grupos ?? []).map(g => {
                  // Un bloque entero se puede dar por no aplicable cuando el
                  // formato lo permite: una caseta sin productos químicos no
                  // tiene por qué responder ese bloque.
                  const fuera = (it.grupos_na ?? []).includes(g.id)
                  const marcarBloque = () => {
                    const actuales = new Set(it.grupos_na ?? [])
                    if (fuera) actuales.delete(g.id); else actuales.add(g.id)
                    const lista = [...actuales]
                    setIns(prev => prev && ({
                      ...prev,
                      items: (prev.items ?? []).map(x =>
                        x.id === it.id ? { ...x, grupos_na: lista } : x),
                    }))
                    guardarItem(it.id, { grupos_na: lista })
                  }
                  return (
                  <div key={g.id} style={{ opacity: fuera ? 0.45 : 1 }}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-[10px] font-black uppercase tracking-wider"
                        style={{ color: 'var(--text-faint)' }}>
                        {g.titulo}
                        {fuera && <span style={{ color: '#F59E0B' }}> · no aplica</span>}
                      </p>
                      {ins.formato?.aplica_por_grupo && editable && (
                        <button onClick={marcarBloque}
                          title={fuera
                            ? 'Volver a pedir este bloque.'
                            : 'Este bloque no aplica aquí: sus criterios no se '
                              + 'responden, no cuentan y la hoja los cierra con una línea.'}
                          className="text-[10px] font-bold px-2 h-6 rounded-lg shrink-0"
                          style={{
                            background: fuera ? 'rgba(245,158,11,0.15)' : 'var(--bg)',
                            color: fuera ? '#F59E0B' : 'var(--text-faint)',
                            border: '1px solid var(--border)',
                          }}>
                          {fuera ? 'Sí aplica' : 'No aplica'}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1" hidden={fuera}>
                      {g.criterios.map(crudo => {
                        // El criterio tal como lo cuenta el formato: el del
                        // grupo no sabe si se responde con dos casillas —B o
                        // M en los elementos de protección— ni con cuáles.
                        const cr = criterios.find(x => x.id === crudo.id) ?? crudo
                        // Una columna sin nombre no se pregunta: en el
                        // papel tampoco está. Se llena escribiéndolo arriba.
                        if (sinNombrar(cr)) return null
                        const m = it.respuestas?.[cr.id]

                        // De los insumos no se dice si «cumplen»: se anota
                        // cuántos hay, cuándo se vencen y si están buenos o
                        // malos, que es lo que pide la hoja y lo que sirve
                        // para reponer antes de que se venza.
                        if (g.respuesta === 'inventario') {
                          const r = it.inventario?.[cr.id] ?? {}
                          // Se pinta ya y se guarda detrás, igual que las
                          // marcas: antes esto solo mandaba el cambio y la
                          // casilla no se prendía hasta que volviera la
                          // respuesta, así que a veces parecía que el toque
                          // no había entrado.
                          const ponerInv = (cambio: any) => {
                            const inv = {
                              ...(it.inventario ?? {}),
                              [cr.id]: { ...r, ...cambio },
                            }
                            setIns(prev => prev && ({
                              ...prev,
                              items: (prev.items ?? []).map(x =>
                                x.id === it.id ? { ...x, inventario: inv } : x),
                            }))
                            guardarItem(it.id, { inventario: inv })
                          }
                          const vencido = r.vence && r.vence < new Date().toISOString().slice(0, 10)
                          return (
                            <div key={cr.id}
                              className="flex flex-wrap items-center gap-1.5 py-1 rounded-lg px-1"
                              style={{ background: vencido ? 'rgba(239,68,68,0.07)' : 'transparent' }}>
                              <div className="flex items-center gap-1.5 min-w-0 flex-1 basis-full sm:basis-auto">
                                <span className="text-xs truncate" style={{ color: 'var(--text)' }}>
                                  {nombreDe(cr)}
                                </span>
                                {vencido && (
                                  <span className="text-[9px] font-black px-1 rounded shrink-0"
                                    style={{ background: 'rgba(239,68,68,0.2)', color: '#F87171' }}>
                                    VENCIDO
                                  </span>
                                )}
                              </div>
                              <input type="number" min={0} inputMode="numeric"
                                defaultValue={r.cantidad ?? ''} disabled={!editable}
                                title="Cuántos hay"
                                onBlur={e => ponerInv({
                                  cantidad: e.target.value === '' ? null : Number(e.target.value),
                                })}
                                placeholder="Cant."
                                className="w-16 h-8 rounded-lg px-2 text-xs shrink-0"
                                style={estiloCampo} />
                              <input type="date"
                                defaultValue={r.vence ?? ''} disabled={!editable}
                                title="Cuándo se vence"
                                onWheel={e => (e.target as HTMLInputElement).blur()}
                                onBlur={e => ponerInv({ vence: e.target.value || null })}
                                className="h-8 rounded-lg px-2 text-xs shrink-0"
                                style={estiloCampo} />
                              <div className="flex gap-1 shrink-0">
                                {ESTADOS_INSUMO.map(op => {
                                  const puesta = r.estado === op.id
                                  return (
                                    <button key={op.id}
                                      onClick={() => ponerInv({ estado: puesta ? null : op.id })}
                                      disabled={!editable}
                                      title={op.ayuda}
                                      className="w-14 h-8 rounded-lg text-[11px] font-black disabled:opacity-60"
                                      style={{
                                        background: puesta ? op.color : 'var(--bg)',
                                        color: puesta ? '#fff' : 'var(--text-faint)',
                                        border: `1px solid ${puesta ? op.color : 'var(--border)'}`,
                                      }}>
                                      {op.nombre}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        }

                        return (
                          <div key={cr.id} className="py-0.5">
                           <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span className="text-xs truncate" style={{ color: 'var(--text)' }}>
                                {nombreDe(cr)}
                              </span>
                              {cr.ayuda && <Ayuda texto={cr.ayuda} />}
                            </div>
                            <div className="flex gap-1 shrink-0">
                              {/* Con columnas nombrables, el título es el que se
                          escribió arriba. */}
                      {(esDoble(cr)
                                // Dos casillas: la primera es la buena.
                                ? opcionesDe(cr).map((t, j) => ({
                                  id: (j === 0 ? 'C' : 'NC') as Marca,
                                  nombre: t,
                                  color: j === 0 ? '#10B981' : '#EF4444',
                                  ayuda: t,
                                }))
                                : MARCAS).map(op => {
                                const puesta = m === op.id
                                return (
                                  <button key={op.id}
                                    onClick={() => marcar(it, cr.id, op.id)}
                                    disabled={!editable}
                                    title={op.ayuda}
                                    className={`${esDoble(cr) ? 'px-2 min-w-[4.5rem]' : 'w-10'} `
                                      + 'h-8 rounded-lg text-[11px] font-black disabled:opacity-60'}
                                    style={{
                                      background: puesta ? op.color : 'var(--bg)',
                                      color: puesta ? '#fff' : 'var(--text-faint)',
                                      border: `1px solid ${puesta ? op.color : 'var(--border)'}`,
                                    }}>
                                    {op.nombre}
                                  </button>
                                )
                              })}
                            </div>
                           </div>
                           {(m === 'NC' || String(it.notas?.[cr.id] ?? '').trim()) && (
                             <NotaHallazgo
                               valor={it.notas?.[cr.id] ?? ''}
                               editable={editable}
                               requisito={(ins?.formato?.criterios_nombrables
                                 ? String(it.notas?.['titulo.' + cr.id] ?? '').trim() : '')
                                 || cr.titulo.replace(/\.\s*$/, '').trim()}
                               hallazgo={it.hallazgo ?? ''}
                               estilo={estiloCampo}
                               onGuardar={texto => guardarItem(it.id, {
                                 notas: { ...(it.notas ?? {}), [cr.id]: texto },
                               })} />
                           )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  )
                })}

                {/* El hallazgo: obligatorio si hay algún NC */}
                {(p.nc > 0 || String(it.hallazgo ?? '').trim()) && (
                  <div className="rounded-xl p-2.5"
                    style={{
                      background: 'rgba(239,68,68,0.07)',
                      border: '1px solid rgba(239,68,68,0.25)',
                    }}>
                    <label className="flex items-center gap-1.5 text-xs font-bold mb-1"
                      style={{ color: '#F87171' }}>
                      <AlertTriangle size={12} /> Qué se encontró
                      <Ayuda texto="Un NC sin decir qué se encontró no sirve para corregir nada. Esto es lo que después se pasa a la Matriz de Mejoras." />
                    </label>
                    <textarea defaultValue={it.hallazgo ?? ''} rows={2} disabled={!editable}
                      onBlur={e => guardarItem(it.id, { hallazgo: e.target.value })}
                      placeholder="El manómetro está en rojo y el precinto roto."
                      className={campo} style={estiloCampo} />
                  </div>
                )}

                {/* La evidencia ya no se fotografía: las fotos pesan y llenan
                    la plataforma. Lo que se vio se escribe en el hallazgo. La
                    que ya esté guardada se sigue viendo, y se puede quitar. */}
                {it.foto && (
                  <div className="relative w-16">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.foto} alt={`evidencia de ${it.codigo ?? 'este elemento'}`}
                      className="w-16 h-16 rounded-lg object-cover"
                      style={{ border: '1px solid var(--border)' }} />
                    {editable && (
                      <button onClick={() => guardarItem(it.id, { foto: null })}
                        title="Quitar la foto"
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-white"
                        style={{ background: '#EF4444' }}>
                        <X size={11} />
                      </button>
                    )}
                  </div>
                )}
              </div>
              </>)}
            </div>
          )
        })}
      </div>

      {/* ── La tabla que cierra el formato, como las acciones correctivas ── */}
      {ins.formato?.cortes_f?.tablaFinal && items[0] && (() => {
        const T = ins.formato.cortes_f.tablaFinal
        const it = items[0]
        const puesto = (f: number, col: string) =>
          String((it.notas ?? {})[`${T.id}.${f}.${col}`] ?? '')
        const escribir = (f: number, col: string, texto: string) => {
          const notas = { ...(it.notas ?? {}), [`${T.id}.${f}.${col}`]: texto }
          setIns(prev => prev && ({ ...prev, items: (prev.items ?? []).map(x =>
            x.id === it.id ? { ...x, notas } : x) }))
          guardarItem(it.id, { notas })
        }
        return (
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5"
              style={{ background: 'rgba(16,185,129,0.1)',
                borderBottom: '1px solid var(--border)' }}>
              <p className="text-xs font-black tracking-wide"
                style={{ color: '#34D399' }}>{T.titulo}</p>
              <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-dim)' }}>
                Va en su propia hoja, al final del formato. Lo que quede en
                blanco sale en blanco, para llenarlo a mano.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs" style={{ minWidth: 780 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {T.numerada != null && (
                      <th className="px-2 py-2 text-left font-bold"
                        style={{ color: 'var(--text-dim)', width: 40 }}>N°</th>
                    )}
                    {T.columnas.map(col => (
                      <th key={col.clave} className="px-2 py-2 text-left font-bold"
                        style={{ color: 'var(--text-dim)' }}>{col.etiqueta}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: T.renglones }, (_, i) => i + 1).map(f => (
                    <tr key={f} style={{ borderBottom: '1px solid var(--border)' }}>
                      {T.numerada != null && (
                        <td className="px-2 py-1.5 font-mono"
                          style={{ color: 'var(--text-dim)' }}>{f}</td>
                      )}
                      {T.columnas.map(col => (
                        <td key={col.clave} className="px-1 py-1">
                          <input
                            defaultValue={puesto(f, col.clave)}
                            disabled={!editable}
                            onBlur={e => {
                              if (e.target.value !== puesto(f, col.clave)) {
                                escribir(f, col.clave, e.target.value)
                              }
                            }}
                            className="w-full rounded-lg px-2 py-1.5 text-xs disabled:opacity-60"
                            style={{ background: 'var(--surface-2)',
                              border: '1px solid var(--border)', color: 'var(--text)' }} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })()}

      {/* ── Observaciones generales ─────────────────────────────────── */}
      <div className="rounded-2xl p-4 mt-4"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
          Observaciones adicionales
        </label>
        <textarea defaultValue={ins.observaciones ?? ''} rows={3} disabled={!editable}
          onBlur={e => guardarCabeza({ observaciones: e.target.value })}
          className={campo} style={estiloCampo} />

        {/* La firma que va al pie de la hoja */}
        <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <label className="flex items-center gap-1.5 text-xs font-bold mb-1"
            style={{ color: 'var(--text-dim)' }}>
            Firma de quien realiza la inspección
            <Ayuda texto="La rúbrica que va sobre la raya del formato. Son las mismas firmas guardadas que usan las listas de asistencia. Si la deja sin escoger, la raya sale en blanco para firmar a mano." />
          </label>
          <div className="flex items-center gap-3 flex-wrap">
            <select value={ins.firma_id ?? ''} disabled={!editable}
              onChange={e => guardarCabeza({ firma_id: e.target.value || null })}
              className={campo} style={{ ...estiloCampo, maxWidth: 320 }}>
              <option value="">Sin firma (la raya queda en blanco)</option>
              {firmas.map(f => (
                <option key={f.id} value={f.id}>
                  {f.nombre}{f.cargo ? ' - ' + f.cargo : ''}
                </option>
              ))}
            </select>
            {ins.firma_id && firmas.find(f => f.id === ins.firma_id) && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={firmas.find(f => f.id === ins.firma_id)!.imagen}
                alt="La firma escogida" className="h-12 rounded"
                style={{ background: '#fff', padding: '2px 8px' }} />
            )}
          </div>
        </div>
      </div>

      {/* ── La barra de abajo: lo que se hace con la inspección ─────── */}
      <div className="fixed bottom-0 left-0 right-0 lg:left-auto lg:right-auto lg:relative z-30
                      p-3 lg:p-0 lg:mt-4 flex gap-2 flex-wrap justify-end"
        style={{
          background: 'var(--bg)',
          borderTop: '1px solid var(--border)',
        }}>
        <button onClick={() => exportarInspeccion(ins, empresa.name, empresa.logo_url)}
          className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
          <Download size={15} /> Bajar el PDF
        </button>

        {editable && (
          <button onClick={cerrar} disabled={guardando || pendientes.length > 0}
            title={pendientes.length
              ? pendientes.slice(0, 3).join('  ')
              : 'Cerrar la inspección. Queda como soporte y deja de poder cambiarse.'}
            className="px-4 py-2.5 rounded-xl text-sm font-bold text-white flex items-center gap-2 disabled:opacity-50"
            style={{ background: 'var(--primary)' }}>
            {guardando ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />}
            {pendientes.length
              ? `Faltan ${pendientes.length} cosa(s)`
              : 'Cerrar la inspección'}
          </button>
        )}
        {cerrada && puedeEditar && (
          <button onClick={reabrir} disabled={guardando}
            className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
            <Unlock size={15} /> Volver a abrir
          </button>
        )}
      </div>

      {editable && pendientes.length > 0 && (
        <div className="rounded-xl p-3 mt-3 text-xs"
          style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', color: '#FBBF24' }}>
          <p className="font-bold mb-1 flex items-center gap-1.5">
            <Save size={12} /> Lo que marca se guarda solo. Para cerrarla falta:
          </p>
          <ul className="space-y-0.5">
            {pendientes.slice(0, 8).map((f, i) => <li key={i}>· {f}</li>)}
            {pendientes.length > 8 && <li>· y {pendientes.length - 8} más</li>}
          </ul>
        </div>
      )}

      {cerrada && (
        <p className="text-xs mt-3 flex items-center gap-1.5" style={{ color: '#34D399' }}>
          <Check size={13} /> Cerrada. Lo marcado ya no se puede cambiar sin volver a abrirla.
        </p>
      )}
    </div>
  )
}

/**
 * La nota de un no cumple: lo que pasó. Muestra mientras se escribe cómo va a
 * llegar a la Matriz de Mejoras, para corregir la redacción aquí mismo y no
 * después, en la revisión.
 */
function NotaHallazgo({ valor, editable, requisito, hallazgo, estilo, onGuardar }: {
  valor: string
  editable: boolean
  requisito: string
  hallazgo: string
  estilo: CSSProperties
  onGuardar: (texto: string) => void
}) {
  const [texto, setTexto] = useState(valor)
  useEffect(() => { setTexto(valor) }, [valor])
  const sale = textoHallazgo(requisito, texto, hallazgo)
  const hayAlgo = !!(texto.trim() || hallazgo.trim())
  return (
    <>
      <input value={texto} disabled={editable === false}
        onChange={e => setTexto(e.target.value)}
        onBlur={() => onGuardar(texto)}
        placeholder="Qué fue lo que no cumplió (va a la Matriz de Mejoras)"
        className="w-full h-7 rounded-lg px-2 text-[11px] mt-1"
        style={{ ...estilo, border: '1px solid rgba(239,68,68,0.3)' }} />
      <p className="text-[11px] mt-0.5 px-1" style={{ color: hayAlgo ? 'var(--text-faint)' : '#F87171' }}>
        {hayAlgo
          ? <>Así llegará a la matriz: <span style={{ color: 'var(--text)' }}>{sale}</span></>
          : 'Falta escribir qué pasó. Sin eso, a la matriz solo llega el nombre del requisito.'}
      </p>
    </>
  )
}
