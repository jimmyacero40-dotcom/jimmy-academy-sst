'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Paperclip, Trash2, Upload, Loader2 } from 'lucide-react'
import { Modal, CLASES_CAMPO, ESTILO_CAMPO } from './Dialogos'
import {
  ETIQUETA_RESULTADO, errorDeRespuesta, puntajeDe, type CriterioCatalogo, type Resultado,
} from '@/lib/autoevaluacion'

interface RespuestaFila {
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

interface Borrador {
  resultado: Resultado | null
  justificacion: string
  observaciones: string
  plan_accion: string
  plan_responsable: string
  plan_fecha: string
  plan_observaciones: string
}

const borradorDe = (r: RespuestaFila | undefined): Borrador => ({
  resultado: r?.resultado ?? null,
  justificacion: r?.justificacion ?? '',
  observaciones: r?.observaciones ?? '',
  plan_accion: r?.plan_accion ?? '',
  plan_responsable: r?.plan_responsable ?? '',
  plan_fecha: r?.plan_fecha ?? '',
  plan_observaciones: r?.plan_observaciones ?? '',
})

const RESULTADOS: { valor: Resultado; color: string }[] = [
  { valor: 'cumple', color: '#10B981' },
  { valor: 'no_cumple', color: '#EF4444' },
  { valor: 'no_aplica', color: '#94A3B8' },
]

/**
 * Ficha de un criterio: lo que debe demostrar, cómo se verifica, la calificación,
 * las evidencias y, si no cumple, el plan de acción. Guarda sola los cambios del
 * criterio; las evidencias se suben y se quitan de inmediato.
 */
export default function FichaCriterio({
  evaluacionId, criterio, respuesta, cerrada, onCambio, onAnterior, onSiguiente, onCerrar,
}: {
  evaluacionId: string
  criterio: CriterioCatalogo
  respuesta: RespuestaFila | undefined
  cerrada: boolean
  onCambio: () => void
  onAnterior?: () => void
  onSiguiente?: () => void
  onCerrar: () => void
}) {
  const [b, setB] = useState<Borrador>(() => borradorDe(respuesta))
  const [guardado, setGuardado] = useState<Borrador>(() => borradorDe(respuesta))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [documentos, setDocumentos] = useState<{ codigo: string; titulo: string }[] | null>(null)
  const [buscaDoc, setBuscaDoc] = useState('')
  const [subiendo, setSubiendo] = useState(false)

  const sucio = JSON.stringify(b) !== JSON.stringify(guardado)
  const puntaje = puntajeDe(criterio.valor, b.resultado)
  const planActivo = b.resultado === 'no_cumple'
  const evidencias = respuesta?.evidencias ?? []

  const pedirDocumentos = async () => {
    if (documentos) return
    const r = await fetch('/api/documentos-controlados', { cache: 'no-store' })
    const d = await r.json().catch(() => [])
    setDocumentos(Array.isArray(d) ? d : [])
  }

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB(s => ({ ...s, [k]: v }))

  const guardar = async () => {
    const e = errorDeRespuesta({ resultado: b.resultado, justificacion: b.justificacion, plan_fecha: b.plan_fecha })
    if (e) { setError(e); return false }
    setGuardando(true); setError(null); setAviso(null)
    try {
      const r = await fetch(`/api/autoevaluacion/${evaluacionId}/criterios/${criterio.codigo}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resultado: b.resultado,
          justificacion: b.justificacion,
          observaciones: b.observaciones,
          plan_accion: b.plan_accion,
          plan_responsable: b.plan_responsable,
          plan_fecha: b.plan_fecha || null,
          plan_observaciones: b.plan_observaciones,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return false }
      setGuardado(b)
      setAviso('Guardado')
      onCambio()
      return true
    } catch {
      setError('Sin conexión. Lo escrito sigue aquí; intente guardar de nuevo.')
      return false
    } finally {
      setGuardando(false)
    }
  }

  const subirArchivo = async (archivo: File | undefined) => {
    if (!archivo) return
    setSubiendo(true); setError(null)
    try {
      const form = new FormData()
      form.append('archivo', archivo)
      const r = await fetch(`/api/autoevaluacion/${evaluacionId}/criterios/${criterio.codigo}/evidencias`, { method: 'POST', body: form })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo subir el archivo'); return }
      onCambio()
    } finally {
      setSubiendo(false)
    }
  }

  const relacionarDocumento = async (codigo: string) => {
    setError(null)
    const r = await fetch(`/api/autoevaluacion/${evaluacionId}/criterios/${criterio.codigo}/evidencias`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo_documento: codigo }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo relacionar el documento'); return }
    setBuscaDoc('')
    onCambio()
  }

  const quitarEvidencia = async (eid: string) => {
    if (!window.confirm('¿Quitar esta evidencia de este criterio? Si es un archivo subido, se borra del archivo de la autoevaluación.')) return
    const r = await fetch(`/api/autoevaluacion/${evaluacionId}/criterios/${criterio.codigo}/evidencias?eid=${eid}`, { method: 'DELETE' })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      setError(d.error ?? 'No se pudo quitar')
      return
    }
    onCambio()
  }

  const abrirArchivo = async (eid: string) => {
    const r = await fetch(`/api/autoevaluacion/${evaluacionId}/evidencia-url?eid=${eid}`, { cache: 'no-store' })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.url) { setError(d.error ?? 'No se pudo abrir el archivo'); return }
    window.open(d.url, '_blank', 'noopener')
  }

  const documentosFiltrados = useMemo(() => {
    if (!documentos) return []
    const q = buscaDoc.trim().toLowerCase()
    const yaUsados = new Set(evidencias.filter(e => e.tipo === 'documento').map(e => e.codigo))
    return documentos
      .filter(d => !yaUsados.has(d.codigo))
      .filter(d => !q || `${d.codigo} ${d.titulo}`.toLowerCase().includes(q))
      .slice(0, 8)
  }, [documentos, buscaDoc, evidencias])

  const pedirCerrar = () => {
    if (sucio && !window.confirm('Hay cambios sin guardar en este criterio. ¿Cerrar de todos modos?')) return
    onCerrar()
  }

  const bloqueado = cerrada

  return (
    <Modal titulo={`${criterio.codigo} · ${criterio.item}`} onCerrar={pedirCerrar} ancho="max-w-2xl">
      <div className="space-y-4 text-xs" style={{ color: 'var(--text)' }}>
        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]" style={{ color: 'var(--text-faint)' }}>
          <span>{criterio.ciclo} · {criterio.estandar}</span>
          <span className="font-bold" style={{ color: 'var(--text-dim)' }}>Vale {criterio.valor} {criterio.valor === 1 ? 'punto' : 'puntos'}</span>
        </div>

        <section>
          <h3 className="text-[11px] font-black uppercase tracking-wide mb-1" style={{ color: 'var(--text-dim)' }}>¿Qué se debe demostrar?</h3>
          <p className="whitespace-pre-line leading-relaxed">{criterio.criterio}</p>
        </section>
        <section>
          <h3 className="text-[11px] font-black uppercase tracking-wide mb-1" style={{ color: 'var(--text-dim)' }}>¿Cómo se verifica?</h3>
          <p className="whitespace-pre-line leading-relaxed" style={{ color: 'var(--text-dim)' }}>{criterio.modo_verificacion}</p>
        </section>

        <section className="rounded-xl p-3 space-y-3" style={{ border: '1px solid var(--border)', background: 'var(--bg)' }}>
          <div>
            <span className="block text-[11px] font-black uppercase tracking-wide mb-2" style={{ color: 'var(--text-dim)' }}>Resultado</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {RESULTADOS.map(o => {
                const activo = b.resultado === o.valor
                return (
                  <button key={o.valor} type="button" disabled={bloqueado}
                    onClick={() => set('resultado', activo ? null : o.valor)}
                    aria-pressed={activo}
                    className="px-3 py-2.5 rounded-lg text-left text-xs font-bold disabled:opacity-60"
                    style={activo
                      ? { background: o.color, color: '#fff', border: `1px solid ${o.color}` }
                      : { background: 'var(--bg-card)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                    {ETIQUETA_RESULTADO[o.valor]}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[11px]" style={{ color: 'var(--text-faint)' }}>
              {b.resultado === null && 'Sin calificar. Mientras esté así, la autoevaluación no se puede cerrar.'}
              {b.resultado !== null && (puntaje === null ? '' : <>Puntaje de este criterio: <strong style={{ color: 'var(--text)' }}>{puntaje.toLocaleString('es-CO', { maximumFractionDigits: 2 })}</strong> de {criterio.valor}.</>)}
            </p>
          </div>

          {b.resultado === 'no_aplica' && (
            <label className="block">
              <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Justificación de «No aplica» (obligatoria)</span>
              <textarea value={b.justificacion} onChange={e => set('justificacion', e.target.value)} disabled={bloqueado}
                rows={2} maxLength={2000} placeholder="Por qué este criterio no aplica a la empresa"
                className={CLASES_CAMPO} style={ESTILO_CAMPO} />
            </label>
          )}
        </section>

        <section className="space-y-2">
          <label className="block">
            <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Observaciones del evaluador</span>
            <textarea value={b.observaciones} onChange={e => set('observaciones', e.target.value)} disabled={bloqueado}
              rows={3} maxLength={4000} placeholder="Qué se encontró, qué evidencia se revisó"
              className={CLASES_CAMPO} style={ESTILO_CAMPO} />
          </label>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wide" style={{ color: 'var(--text-dim)' }}>Evidencias</span>
            <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{evidencias.length} relacionada(s)</span>
          </div>

          {evidencias.length === 0 && (
            <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Todavía no hay evidencias para este criterio.</p>
          )}
          <ul className="space-y-1.5">
            {evidencias.map((e: any) => (
              <li key={e.id} className="flex items-center gap-2 rounded-lg px-2.5 py-2" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                {e.tipo === 'documento' ? <FileText size={13} style={{ color: '#0EA5E9' }} /> : <Paperclip size={13} style={{ color: '#6366F1' }} />}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{e.tipo === 'documento' ? `${e.codigo} · ${e.titulo}` : e.nombre}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    {e.tipo === 'documento' ? 'Documento de AgroSafe' : 'Archivo subido'}
                  </div>
                </div>
                {e.tipo === 'archivo' && (
                  <button type="button" onClick={() => abrirArchivo(e.id)} className="px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1"
                    style={{ color: '#0EA5E9', border: '1px solid rgba(14,165,233,0.35)' }}>
                    <ExternalLink size={11} /> Abrir
                  </button>
                )}
                {!bloqueado && (
                  <button type="button" onClick={() => quitarEvidencia(e.id)} aria-label="Quitar evidencia"
                    className="w-7 h-7 rounded-md flex items-center justify-center" style={{ color: '#EF4444', border: '1px solid rgba(239,68,68,0.3)' }}>
                    <Trash2 size={12} />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {!bloqueado && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-lg p-2.5 space-y-1.5" style={{ border: '1px dashed var(--border)' }}>
                <span className="block text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>Relacionar un documento existente</span>
                {documentos === null ? (
                  <button type="button" onClick={pedirDocumentos} className="text-[11px] font-bold underline" style={{ color: '#0EA5E9' }}>
                    Buscar en Documentos SST
                  </button>
                ) : (
                  <>
                    <input value={buscaDoc} onChange={e => setBuscaDoc(e.target.value)} placeholder="Código o nombre del documento"
                      className={CLASES_CAMPO} style={ESTILO_CAMPO} />
                    <ul className="space-y-1 max-h-40 overflow-y-auto">
                      {documentosFiltrados.map(d => (
                        <li key={d.codigo}>
                          <button type="button" onClick={() => relacionarDocumento(d.codigo)}
                            className="w-full text-left px-2 py-1.5 rounded-md text-[11px]" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                            <strong>{d.codigo}</strong> · {d.titulo}
                          </button>
                        </li>
                      ))}
                      {documentosFiltrados.length === 0 && <li className="text-[11px]" style={{ color: 'var(--text-faint)' }}>No hay documentos con ese texto.</li>}
                    </ul>
                  </>
                )}
              </div>
              <label className="rounded-lg p-2.5 flex flex-col gap-1.5 cursor-pointer" style={{ border: '1px dashed var(--border)' }}>
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>Subir un archivo nuevo</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: '#0EA5E9' }}>
                  {subiendo ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                  {subiendo ? 'Subiendo…' : 'Elegir archivo'}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>PDF, Word, Excel o imagen, hasta 10 MB</span>
                <input type="file" className="sr-only" disabled={subiendo}
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                  onChange={e => { subirArchivo(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            </div>
          )}
        </section>

        {(planActivo || b.plan_accion || b.plan_responsable || b.plan_fecha) && (
          <section className="rounded-xl p-3 space-y-2" style={{ border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.04)' }}>
            <div className="text-[11px] font-black uppercase tracking-wide" style={{ color: '#EF4444' }}>Plan de acción</div>
            {!planActivo && <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Este plan solo se usa cuando el criterio no cumple.</p>}
            <label className="block">
              <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Acción requerida</span>
              <textarea value={b.plan_accion} onChange={e => set('plan_accion', e.target.value)} disabled={bloqueado} rows={2} maxLength={2000}
                className={CLASES_CAMPO} style={ESTILO_CAMPO} />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Responsable</span>
                <input value={b.plan_responsable} onChange={e => set('plan_responsable', e.target.value)} disabled={bloqueado} maxLength={200}
                  className={CLASES_CAMPO} style={ESTILO_CAMPO} />
              </label>
              <label className="block">
                <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Fecha objetivo</span>
                <input type="date" value={b.plan_fecha} onChange={e => set('plan_fecha', e.target.value)} disabled={bloqueado}
                  className={CLASES_CAMPO} style={ESTILO_CAMPO} />
              </label>
            </div>
            <label className="block">
              <span className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-dim)' }}>Observaciones del plan</span>
              <textarea value={b.plan_observaciones} onChange={e => set('plan_observaciones', e.target.value)} disabled={bloqueado} rows={2} maxLength={2000}
                className={CLASES_CAMPO} style={ESTILO_CAMPO} />
            </label>
          </section>
        )}

        {error && <p className="text-[11px] font-semibold" style={{ color: '#EF4444' }}>{error}</p>}
        {aviso && !error && <p className="text-[11px] font-semibold" style={{ color: '#10B981' }}>{aviso}</p>}
        {bloqueado && <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>La autoevaluación está cerrada: esta ficha solo se puede consultar.</p>}

        <div className="flex items-center justify-between gap-2 pt-2 flex-wrap" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={onAnterior} disabled={!onAnterior} className="px-2.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <ChevronLeft size={13} /> Anterior
            </button>
            <button type="button" onClick={onSiguiente} disabled={!onSiguiente} className="px-2.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
              style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              Siguiente <ChevronRight size={13} />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={pedirCerrar} className="px-3 py-2 rounded-lg text-xs font-bold" style={{ border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              Cancelar
            </button>
            {!bloqueado && (
              <button type="button" onClick={guardar} disabled={guardando || !sucio}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40" style={{ background: '#0EA5E9' }}>
                {guardando ? 'Guardando…' : sucio ? 'Guardar criterio' : 'Guardado'}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
