'use client'

/**
 * Documentos SST: las políticas y el reglamento del sistema de gestión, tal
 * como están en el documento controlado. El trabajador los lee en pantalla;
 * no hay botón de descargar ni de imprimir.
 */

import { useEffect, useState } from 'react'
import { BookOpen, ChevronLeft, Loader2 } from 'lucide-react'

interface DocResumen {
  codigo: string
  titulo: string
  tipo: string
  area: string | null
  version: string
  fecha_elaboracion: string | null
  fecha_documento: string | null
  firma_fecha: string | null
  resumen: string[]
  orden: number
}

interface Bloque { tipo: 'titulo' | 'parrafo'; texto: string }

interface DocCompleto extends DocResumen {
  firma_nombre: string | null
  firma_imagen: string | null
  contenido: Bloque[]
}

/** «Tema: texto» se muestra con el tema en negrita. */
function Idea({ texto }: { texto: string }) {
  const i = texto.indexOf(':')
  if (i < 0) return <span>{texto}</span>
  return (
    <span>
      <strong style={{ color: 'var(--text)' }}>{texto.slice(0, i + 1)}</strong>
      {texto.slice(i + 1)}
    </span>
  )
}

export default function DocumentosSSTPage() {
  const [lista, setLista] = useState<DocResumen[] | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [doc, setDoc] = useState<DocCompleto | null>(null)
  const [cargandoDoc, setCargandoDoc] = useState(false)
  const [verCompleto, setVerCompleto] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/documentos-controlados')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('No se pudieron cargar los documentos'))))
      .then(setLista)
      .catch(e => setError(e.message))
  }, [])

  useEffect(() => {
    if (!abierto) { setDoc(null); return }
    setDoc(null)
    setVerCompleto(false)
    setCargandoDoc(true)
    fetch(`/api/documentos-controlados/${encodeURIComponent(abierto)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('No se pudo abrir el documento'))))
      .then(setDoc)
      .catch(e => setError(e.message))
      .finally(() => setCargandoDoc(false))
  }, [abierto])

  if (error) {
    return <div className="p-6 text-sm" style={{ color: '#EF4444' }}>{error}</div>
  }

  if (!lista) {
    return (
      <div className="p-6 flex items-center gap-2 text-sm" style={{ color: 'var(--text-dim)' }}>
        <Loader2 size={14} className="animate-spin" /> Cargando documentos…
      </div>
    )
  }

  // ── Lista de documentos ──
  if (!abierto) {
    return (
      <div className="p-4 md:p-6 space-y-4 max-w-4xl">
        <div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Documentos SST</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
            Políticas y reglamento del sistema de gestión de seguridad y salud en el trabajo. Son consulta permanente.
          </p>
        </div>

        {lista.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>Todavía no hay documentos publicados.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {lista.map(d => (
              <button key={d.codigo} onClick={() => setAbierto(d.codigo)}
                className="terra-card text-left p-4 flex gap-3 items-start transition-all hover:opacity-90">
                <BookOpen size={18} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--primary)' }} />
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-snug" style={{ color: 'var(--text)' }}>{d.titulo}</div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>
                    {d.codigo} · Versión {d.version}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  // ── Un documento ──
  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <button onClick={() => setAbierto(null)}
        className="text-xs flex items-center gap-1 font-semibold" style={{ color: 'var(--text-dim)' }}>
        <ChevronLeft size={14} /> Volver a Documentos SST
      </button>

      {cargandoDoc || !doc ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-dim)' }}>
          <Loader2 size={14} className="animate-spin" /> Abriendo el documento…
        </div>
      ) : (
        <>
          <div>
            <h1 className="text-lg font-bold" style={{ color: 'var(--text)' }}>{doc.titulo}</h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
              Código {doc.codigo} · Versión {doc.version}{doc.area ? ` · Área ${doc.area}` : ''}
              {doc.fecha_elaboracion ? ` · Elaborado: ${doc.fecha_elaboracion}` : ''}
              {doc.fecha_documento ? ` · Fecha del documento: ${doc.fecha_documento}` : ''}
            </p>
          </div>

          <div className="terra-card p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
              Trabaja estos aspectos
            </div>
            <ul className="space-y-2 text-sm" style={{ color: 'var(--text-dim)' }}>
              {doc.resumen.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span style={{ color: 'var(--primary)' }}>•</span>
                  <Idea texto={r} />
                </li>
              ))}
            </ul>

            <button onClick={() => setVerCompleto(v => !v)}
              className="text-sm font-semibold underline underline-offset-2" style={{ color: 'var(--primary)' }}>
              {verCompleto ? 'Ocultar el documento completo' : 'Para conocerla completa, da clic aquí'}
            </button>
          </div>

          {verCompleto && (
            <div className="doc-protegido terra-card p-5 space-y-3 text-sm leading-relaxed" style={{ color: 'var(--text-dim)', userSelect: 'none', WebkitUserSelect: 'none' }}
              onCopy={e => e.preventDefault()}
              onCut={e => e.preventDefault()}
              onDragStart={e => e.preventDefault()}
              onContextMenu={e => e.preventDefault()}>
              {/* Al imprimir la página, el documento no sale. */}
              <style>{'@media print { .doc-protegido { display: none !important; } }'}</style>
              {doc.contenido.map((b, i) =>
                b.tipo === 'titulo'
                  ? <p key={i} className="font-bold pt-2" style={{ color: 'var(--text)' }}>{b.texto}</p>
                  : <p key={i}>{b.texto}</p>
              )}

              <div className="pt-6 mt-4 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
                {doc.firma_imagen && (
                  <div className="rounded-lg inline-block p-2" style={{ background: '#fff' }}>
                    <img src={doc.firma_imagen} alt="Firma del representante legal" style={{ maxHeight: 80 }} />
                  </div>
                )}
                {doc.firma_nombre && <div className="text-xs" style={{ color: 'var(--text)' }}>{doc.firma_nombre}</div>}
                {doc.firma_fecha && (
                  <div className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Firmado digitalmente · {doc.firma_fecha}</div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
