'use client'

/**
 * Cuánto espacio queda, y el botón para liberar lo que ya no sirve.
 *
 * La idea es poder decidir con tiempo —ampliar el plan, o dar de baja lo que
 * ya está descargado— en vez de enterarse el día que la plataforma no pueda
 * guardar una inspección más.
 */

import { useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  HardDrive, Trash2, AlertTriangle, RefreshCw, Loader2, CheckCircle, Info,
} from 'lucide-react'
import { enTamano, type Medida } from '@/lib/espacio'

export default function AlmacenamientoPage() {
  const [medida, setMedida] = useState<Medida | null>(null)
  const [sobran, setSobran] = useState<{ cuantos: number; pesan: number; bodegas: string[] } | null>(null)
  const [cargando, setCargando] = useState(true)
  const [revisando, setRevisando] = useState(false)
  const [limpiando, setLimpiando] = useState(false)
  const [hecho, setHecho] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)

  const medir = useCallback(async (conDetalle = false) => {
    try {
      const r = await fetch('/api/almacenamiento' + (conDetalle ? '?detalle=1' : ''))
      const d = await r.json()
      if (!r.ok) { setError(d.error ?? 'No se pudo medir'); return }
      setMedida(d.medida)
      if (conDetalle) setSobran(d.sobran)
      setError(null)
    } catch { setError('No se pudo conectar') }
  }, [])

  useEffect(() => { medir().finally(() => setCargando(false)) }, [medir])

  const revisar = async () => {
    setRevisando(true); setHecho(null)
    await medir(true)
    setRevisando(false)
  }

  const liberar = async () => {
    setLimpiando(true); setConfirmar(false); setError(null)
    try {
      const r = await fetch('/api/almacenamiento',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const d = await r.json()
      if (!r.ok) { setError(d.error ?? 'No se pudo liberar'); setLimpiando(false); return }
      setHecho(d.borrados
        ? `Se quitaron ${d.borrados} archivo${d.borrados > 1 ? 's' : ''} y quedaron libres ${enTamano(d.liberado)}.`
        : 'No había nada que quitar: todo lo guardado se está usando.')
      if (d.detenidas?.length) {
        setError('No se tocó ' + d.detenidas.map((x: any) =>
          `«${x.bodega}» (sobraban ${x.sobran} de ${x.de})`).join(', ')
          + '. Es demasiado de una vez: puede que algo haya dejado de reconocer las'
          + ' direcciones, y un archivo borrado no vuelve. Mejor revisarlo antes.')
      }
      setSobran(null)
      await medir()
    } catch { setError('No se pudo conectar') }
    setLimpiando(false)
  }

  const barra = (titulo: string, a: Medida['base'], pie: string) => {
    const pct = Math.min(100, a.parte * 100)
    const color = pct >= 90 ? '#F87171' : pct >= 70 ? '#FBBF24'
      : pct >= 50 ? '#60A5FA' : 'var(--sst)'
    return (
      <div>
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>{titulo}</span>
          <span className="text-sm font-mono font-bold" style={{ color }}>
            {pct < 1 ? '<1' : Math.round(pct)}%
          </span>
        </div>
        <div className="h-2.5 rounded-full overflow-hidden"
          style={{ background: 'var(--surface-2, rgba(148,163,184,0.15))' }}>
          <motion.div initial={{ width: 0 }} animate={{ width: Math.max(1.5, pct) + '%' }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="h-full rounded-full" style={{ background: color }} />
        </div>
        <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-dim)' }}>
          {enTamano(a.ocupa)} de {enTamano(a.tope)} · {pie}
        </p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <h1 className="text-2xl font-black mb-1 flex items-center gap-2"
          style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
          <HardDrive size={22} /> Almacenamiento
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
          Cuánto espacio lleva ocupado la plataforma y qué se puede liberar
        </p>
      </motion.div>

      {cargando && (
        <div className="terra-card p-8 flex items-center justify-center gap-2"
          style={{ color: 'var(--text-dim)' }}>
          <Loader2 size={16} className="animate-spin" /> Midiendo…
        </div>
      )}

      {medida && (
        <>
          {medida.aviso && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-xl px-4 py-3 mb-5 flex items-start gap-3"
              style={{
                background: medida.aviso.nivel === 'grave' ? 'rgba(239,68,68,0.1)'
                  : medida.aviso.nivel === 'alto' ? 'rgba(245,158,11,0.1)'
                  : 'rgba(59,130,246,0.1)',
                border: '1px solid ' + (medida.aviso.nivel === 'grave' ? 'rgba(239,68,68,0.3)'
                  : medida.aviso.nivel === 'alto' ? 'rgba(245,158,11,0.3)'
                  : 'rgba(59,130,246,0.3)'),
              }}>
              <AlertTriangle size={17} className="shrink-0 mt-0.5"
                style={{ color: medida.aviso.nivel === 'grave' ? '#F87171'
                  : medida.aviso.nivel === 'alto' ? '#FBBF24' : '#60A5FA' }} />
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  {medida.aviso.titulo}
                </p>
                <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
                  {medida.aviso.que}
                </p>
              </div>
            </motion.div>
          )}

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            className="terra-card p-5 mb-5 space-y-5">
            {barra('Base de datos', medida.base,
              'las inspecciones, los reportes, el personal y todo lo que se escribe')}
            {barra('Archivos', medida.archivos,
              `${medida.archivos_cuantos} archivos: fotos, portadas e imágenes`)}
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }} className="terra-card overflow-hidden mb-5">
            <div className="px-5 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>En qué se va</p>
            </div>
            <div className="p-5 space-y-2.5">
              {medida.modulos.map(m => (
                <div key={m.nombre} className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px]" style={{ color: 'var(--text)' }}>{m.nombre}</span>
                  <span className="flex-1 border-b border-dotted"
                    style={{ borderColor: 'var(--border)' }} />
                  <span className="text-[12px] font-mono" style={{ color: 'var(--text-dim)' }}>
                    {m.filas.toLocaleString('es-CO')} reg · {enTamano(m.ocupa)}
                  </span>
                </div>
              ))}
              {medida.bodegas.map(b => (
                <div key={b.nombre} className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px]" style={{ color: 'var(--text)' }}>
                    Archivos · {b.nombre}
                  </span>
                  <span className="flex-1 border-b border-dotted"
                    style={{ borderColor: 'var(--border)' }} />
                  <span className="text-[12px] font-mono" style={{ color: 'var(--text-dim)' }}>
                    {b.cuantos} arch · {enTamano(b.ocupa)}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }} className="terra-card overflow-hidden">
            <div className="px-5 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>Liberar espacio</p>
            </div>
            <div className="p-5">
              <p className="text-[12px] mb-3 flex items-start gap-2" style={{ color: 'var(--text-dim)' }}>
                <Info size={14} className="shrink-0 mt-0.5" />
                <span>
                  Cuando se elimina una inspección, una lista de asistencia o cualquier
                  otro registro, lo suyo se va con él de una vez. Lo que puede quedar
                  suelto son imágenes de algo que ya se borró o que se reemplazó por
                  otra. Eso se recoge solo cada noche; aquí se puede hacer ahora mismo.
                </span>
              </p>

              {sobran && (
                <div className="rounded-xl px-4 py-3 mb-3"
                  style={{ background: 'rgba(148,163,184,0.08)', border: '1px solid var(--border)' }}>
                  {sobran.cuantos > 0 ? (
                    <p className="text-[13px]" style={{ color: 'var(--text)' }}>
                      Sobran <strong>{sobran.cuantos}</strong> archivo{sobran.cuantos > 1 ? 's' : ''}
                      {' '}que ya no usa nadie: <strong>{enTamano(sobran.pesan)}</strong>
                      {sobran.bodegas.length > 0 && ` (en ${sobran.bodegas.join(', ')})`}.
                    </p>
                  ) : (
                    <p className="text-[13px]" style={{ color: 'var(--text)' }}>
                      No sobra nada: todo lo guardado se está usando.
                    </p>
                  )}
                </div>
              )}

              {hecho && (
                <div className="rounded-xl px-4 py-3 mb-3 flex items-center gap-2 text-[13px]"
                  style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#6EE7B7' }}>
                  <CheckCircle size={15} /> {hecho}
                </div>
              )}

              {error && (
                <div className="rounded-xl px-4 py-3 mb-3 text-[12px]"
                  style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171' }}>
                  {error}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button onClick={revisar} disabled={revisando || limpiando}
                  className="px-4 py-2 rounded-xl text-[13px] font-bold flex items-center gap-2 disabled:opacity-50"
                  style={{ background: 'var(--surface-2, rgba(148,163,184,0.12))', color: 'var(--text)', border: '1px solid var(--border)' }}>
                  {revisando ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Revisar qué sobra
                </button>
                {sobran && sobran.cuantos > 0 && (
                  <button onClick={() => setConfirmar(true)} disabled={limpiando}
                    className="px-4 py-2 rounded-xl text-[13px] font-bold flex items-center gap-2 disabled:opacity-50"
                    style={{ background: 'rgba(239,68,68,0.12)', color: '#F87171', border: '1px solid rgba(239,68,68,0.3)' }}>
                    {limpiando ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    Liberar {enTamano(sobran.pesan)}
                  </button>
                )}
              </div>

              <p className="text-[11px] mt-3" style={{ color: 'var(--text-faint)' }}>
                Medido el {new Date(medida.medido_en).toLocaleString('es-CO')}.
              </p>
            </div>
          </motion.div>
        </>
      )}

      {/* La confirmación: un archivo borrado no vuelve. No se cierra al picar
          el fondo, como el resto de los diálogos. */}
      {confirmar && sobran && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }}>
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
            className="terra-card w-full max-w-md p-5">
            <p className="text-base font-black mb-2" style={{ color: 'var(--text)' }}>
              ¿Quitar {sobran.cuantos} archivo{sobran.cuantos > 1 ? 's' : ''}?
            </p>
            <p className="text-[13px] mb-4" style={{ color: 'var(--text-dim)' }}>
              Son {enTamano(sobran.pesan)} que ya no aparecen en ninguna parte de la
              plataforma. Se borran de verdad y <strong>no se pueden recuperar</strong>.
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmar(false)}
                className="px-4 py-2 rounded-xl text-[13px] font-bold"
                style={{ background: 'var(--surface-2, rgba(148,163,184,0.12))', color: 'var(--text)', border: '1px solid var(--border)' }}>
                Cancelar
              </button>
              <button onClick={liberar}
                className="px-4 py-2 rounded-xl text-[13px] font-bold"
                style={{ background: '#EF4444', color: '#fff' }}>
                Sí, quitarlos
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
