'use client'

/**
 * Documentos SST: administración. Aquí el superadministrador carga el Word de
 * cada documento, decide qué ve el trabajador (publicado u oculto), corrige
 * el resumen y las fechas, y saca el QR para la cartelera.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import QRCode from 'qrcode'
import { BookOpen, ChevronDown, ChevronUp, Copy, Download, Link2, Loader2, QrCode, Save, Upload } from 'lucide-react'

interface Doc {
  id: string
  codigo: string
  titulo: string
  tipo: string
  area: string | null
  version: string
  fecha_elaboracion: string | null
  fecha_documento: string | null
  firma_fecha: string | null
  resumen: string[]
  activo: boolean
  orden: number
}

interface Borrador {
  titulo: string
  version: string
  fecha_elaboracion: string
  fecha_documento: string
  firma_fecha: string
  resumenTexto: string
  activo: boolean
  orden: string
}

interface Resultado { ok: boolean; texto: string; avisos: string[] }

const aBorrador = (d: Doc): Borrador => ({
  titulo: d.titulo,
  version: d.version,
  fecha_elaboracion: d.fecha_elaboracion ?? '',
  fecha_documento: d.fecha_documento ?? '',
  firma_fecha: d.firma_fecha ?? '',
  resumenTexto: d.resumen.join('\n'),
  activo: d.activo,
  orden: String(d.orden),
})

const campo = { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }
const RUTA_TRABAJADOR = '/dashboard/documentos-sst'

export default function DocumentosAdminPage() {
  const [lista, setLista] = useState<Doc[] | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ id: string; texto: string; ok: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [archivo, setArchivo] = useState<File | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  const [enlace, setEnlace] = useState('')
  const [qr, setQr] = useState('')
  const [estadoQr, setEstadoQr] = useState<string | null>(null)

  const cargar = () =>
    fetch('/api/documentos-admin')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('No se pudieron cargar los documentos'))))
      .then((d: Doc[]) => {
        setLista(d)
        setBorradores(Object.fromEntries(d.map(x => [x.id, aBorrador(x)])))
      })
      .catch(e => setError(e.message))

  useEffect(() => { cargar() }, [])

  // El QR apunta a la pantalla del trabajador. No lleva token ni clave: nunca vence.
  useEffect(() => {
    const url = `${window.location.origin}${RUTA_TRABAJADOR}`
    setEnlace(url)
    QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setEstadoQr('No se pudo generar el QR'))
  }, [])

  const copiarImagenQr = async () => {
    try {
      const blob = await (await fetch(qr)).blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setEstadoQr('Imagen copiada. Pégala en Word, en el correo o en el diseño de la cartelera.')
    } catch {
      setEstadoQr('Tu navegador no permite copiar la imagen. Usa «Descargar PNG».')
    }
  }

  const copiarEnlace = async () => {
    try {
      await navigator.clipboard.writeText(enlace)
      setEstadoQr('Enlace copiado.')
    } catch {
      setEstadoQr('No se pudo copiar el enlace. Selecciónalo y cópialo a mano.')
    }
  }

  const subirWord = async () => {
    if (!archivo) return
    setSubiendo(true)
    setResultado(null)
    const fd = new FormData()
    fd.append('archivo', archivo)
    const r = await fetch('/api/documentos-admin/subir', { method: 'POST', body: fd })
    const j = await r.json().catch(() => ({}))
    setSubiendo(false)
    if (!r.ok) {
      setResultado({ ok: false, texto: j.error ?? 'No se pudo subir el documento', avisos: j.avisos ?? [] })
      return
    }
    setResultado({
      ok: true,
      texto: j.accion === 'creado'
        ? `${j.codigo} cargado como documento nuevo. Queda oculto hasta que lo publiques.`
        : `${j.codigo} actualizado con el Word nuevo. Queda oculto hasta que lo vuelvas a publicar.`,
      avisos: j.avisos ?? [],
    })
    setArchivo(null)
    cargar()
  }

  const cambiar = (id: string, cambios: Partial<Borrador>) =>
    setBorradores(b => ({ ...b, [id]: { ...b[id], ...cambios } }))

  const guardar = async (d: Doc) => {
    const b = borradores[d.id]
    if (!b) return
    setGuardando(d.id)
    setMensaje(null)
    const r = await fetch('/api/documentos-admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: d.id,
        titulo: b.titulo,
        version: b.version,
        fecha_elaboracion: b.fecha_elaboracion || null,
        fecha_documento: b.fecha_documento || null,
        firma_fecha: b.firma_fecha || null,
        resumen: b.resumenTexto.split('\n'),
        activo: b.activo,
        orden: Number(b.orden) || 0,
      }),
    })
    const json = await r.json().catch(() => ({}))
    setGuardando(null)
    if (!r.ok) {
      setMensaje({ id: d.id, texto: json.error ?? 'No se pudo guardar', ok: false })
      return
    }
    setMensaje({ id: d.id, texto: 'Guardado', ok: true })
    cargar()
  }

  if (error) return <div className="p-6 text-sm" style={{ color: '#EF4444' }}>{error}</div>
  if (!lista) {
    return (
      <div className="p-6 flex items-center gap-2 text-sm" style={{ color: 'var(--text-dim)' }}>
        <Loader2 size={14} className="animate-spin" /> Cargando documentos…
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <BookOpen size={18} /> Documentos SST
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-dim)' }}>
          Lo que el trabajador ve en su portal. Un documento oculto deja de mostrarse, pero no se borra.
        </p>
        <Link href={RUTA_TRABAJADOR} className="text-xs font-semibold underline underline-offset-2"
          style={{ color: 'var(--primary)' }}>
          Ver la pantalla del trabajador
        </Link>
      </div>

      {/* QR para la cartelera */}
      <section className="terra-card p-4 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <QrCode size={15} /> QR para la cartelera
        </h2>
        <div className="flex flex-col md:flex-row gap-4 items-start">
          {qr ? (
            <img src={qr} alt="QR de Documentos SST" width={200} height={200}
              className="rounded-md bg-white p-2" style={{ width: 200, height: 200 }} />
          ) : (
            <div className="w-[200px] h-[200px] flex items-center justify-center text-xs" style={{ color: 'var(--text-faint)' }}>
              Generando…
            </div>
          )}
          <div className="space-y-2 text-xs" style={{ color: 'var(--text-dim)' }}>
            <p>Este QR no vence: siempre lleva a la misma dirección. Si el trabajador no ha iniciado sesión, el sistema le pide entrar y luego lo deja en Documentos SST.</p>
            <p className="break-all font-mono" style={{ color: 'var(--text)' }}>{enlace}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button onClick={copiarImagenQr} disabled={!qr}
                className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold disabled:opacity-60"
                style={{ background: '#243C2C', color: '#fff' }}>
                <Copy size={12} /> Copiar imagen
              </button>
              <a href={qr || undefined} download="QR-Documentos-SST.png" aria-disabled={!qr}
                className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                <Download size={12} /> Descargar PNG
              </a>
              <button onClick={copiarEnlace}
                className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                <Link2 size={12} /> Copiar enlace
              </button>
            </div>
            {estadoQr && <p style={{ color: 'var(--text)' }}>{estadoQr}</p>}
          </div>
        </div>
      </section>

      {/* Cargar Word */}
      <section className="terra-card p-4 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <Upload size={15} /> Cargar un documento desde Word
        </h2>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          Sube el .docx firmado. La plataforma saca el código, la versión, las fechas, el texto y la firma.
          Si el código ya existe, reemplaza el texto y la firma, y el documento queda oculto hasta que lo publiques.
          El resumen de inicio se escribe abajo, en la tarjeta del documento.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept=".docx"
            onChange={e => { setArchivo(e.target.files?.[0] ?? null); setResultado(null) }}
            className="text-xs" style={{ color: 'var(--text)' }} />
          <button onClick={subirWord} disabled={!archivo || subiendo}
            className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold disabled:opacity-60"
            style={{ background: '#243C2C', color: '#fff' }}>
            {subiendo ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            Subir y leer
          </button>
        </div>
        {resultado && (
          <div className="text-xs space-y-1" style={{ color: resultado.ok ? '#10B981' : '#EF4444' }}>
            <p>{resultado.texto}</p>
            {resultado.avisos.map((a, i) => (
              <p key={i} style={{ color: 'var(--text-dim)' }}>• {a}</p>
            ))}
          </div>
        )}
      </section>

      {/* Lista de documentos */}
      <section className="space-y-3">
        {lista.length === 0 && (
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No hay documentos cargados para esta empresa.</p>
        )}

        {lista.map(d => {
          const b = borradores[d.id] ?? aBorrador(d)
          const esAbierto = abierto === d.id
          return (
            <div key={d.id} className="terra-card overflow-hidden">
              <button onClick={() => setAbierto(esAbierto ? null : d.id)}
                className="w-full p-4 flex items-center gap-3 text-left">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{d.titulo}</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                    {d.codigo} · Versión {d.version}{d.area ? ` · ${d.area}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded"
                  style={d.activo
                    ? { background: '#10B98120', color: '#10B981' }
                    : { background: '#EF444420', color: '#EF4444' }}>
                  {d.activo ? 'Publicado' : 'Oculto'}
                </span>
                {esAbierto ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {esAbierto && (
                <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="grid gap-3 md:grid-cols-2 pt-3">
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Título
                      <input value={b.titulo} onChange={e => cambiar(d.id, { titulo: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Versión
                      <input value={b.version} onChange={e => cambiar(d.id, { version: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Fecha de elaboración (como aparece en el documento)
                      <input value={b.fecha_elaboracion} onChange={e => cambiar(d.id, { fecha_elaboracion: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Fecha del documento (como aparece en el texto)
                      <input value={b.fecha_documento} onChange={e => cambiar(d.id, { fecha_documento: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Sello de firma digital (ej. 2026.04.24 16:15:29 -05&apos;00&apos;)
                      <input value={b.firma_fecha} onChange={e => cambiar(d.id, { firma_fecha: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                    <label className="text-xs space-y-1" style={{ color: 'var(--text-dim)' }}>
                      Orden en la lista
                      <input type="number" value={b.orden} onChange={e => cambiar(d.id, { orden: e.target.value })}
                        className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                    </label>
                  </div>

                  <label className="text-xs flex items-center gap-2" style={{ color: 'var(--text)' }}>
                    <input type="checkbox" checked={b.activo} onChange={e => cambiar(d.id, { activo: e.target.checked })} />
                    Publicado (el trabajador lo ve)
                  </label>

                  <label className="text-xs space-y-1 block" style={{ color: 'var(--text-dim)' }}>
                    Resumen de inicio: una idea por línea. Lo que va antes de los dos puntos queda en negrita.
                    <textarea value={b.resumenTexto} onChange={e => cambiar(d.id, { resumenTexto: e.target.value })}
                      rows={6} className="w-full text-sm rounded-md px-2 py-1.5" style={campo} />
                  </label>

                  <div className="flex items-center gap-3">
                    <button onClick={() => guardar(d)} disabled={guardando === d.id}
                      className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold disabled:opacity-60"
                      style={{ background: '#243C2C', color: '#fff' }}>
                      {guardando === d.id ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      Guardar cambios
                    </button>
                    {mensaje?.id === d.id && (
                      <span className="text-xs" style={{ color: mensaje.ok ? '#10B981' : '#EF4444' }}>{mensaje.texto}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </section>
    </div>
  )
}
