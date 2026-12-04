'use client'

/**
 * Lo del comité dentro de la Matriz de Mejoras.
 *
 * El comité ve aquí lo que SST le aprobó de sus actas y lo que entró por sus
 * actividades, y escribe qué se ha hecho. No cambia estados ni fechas: el
 * cierre lo hace SST, después de verificar.
 */

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ClipboardList, Loader2, AlertTriangle, Send, CheckCircle } from 'lucide-react'

const COLOR: Record<string, string> = {
  'ABIERTA': '#F59E0B', 'EN PROCESO': '#3B82F6', 'CERRADA': '#10B981', 'NO VIABLE': '#64748B',
}
const dia = (f?: string | null) => {
  if (!f) return null
  const d = new Date(String(f).slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? null : d.toLocaleDateString('es-CO')
}

export default function MatrizDelComite() {
  const [registros, setRegistros] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [escribiendo, setEscribiendo] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/mi-comite/matriz')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar')
      setRegistros(d.registros ?? [])
      setError(null)
    } catch (e: any) { setError(e.message) }
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function enviar(numero: string) {
    setGuardando(true)
    const r = await fetch('/api/mi-comite/matriz', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numero, avance: texto }),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return }
    setEscribiendo(null); setTexto(''); cargar()
  }

  if (cargando) return (
    <div className="flex justify-center py-32">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
    </div>
  )

  const abiertos = registros.filter(r => r.estado !== 'CERRADA' && r.estado !== 'NO VIABLE')
  const cerrados = registros.filter(r => r.estado === 'CERRADA' || r.estado === 'NO VIABLE')

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <ClipboardList size={22} style={{ color: '#A855F7' }} /> Lo del comité en la matriz
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
          Lo que SST aprobó de sus actas. Escriba aquí qué se ha hecho; el cierre lo hace SST
          después de verificar.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl flex items-center gap-2 text-sm"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444' }}>
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {!registros.length && (
        <div className="p-8 rounded-2xl text-center"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Todavía no hay hallazgos del comité en la matriz. Lo que el comité acuerde en un acta
            llega aquí cuando SST lo revisa y lo aprueba.
          </p>
        </div>
      )}

      {[['Abiertos', abiertos], ['Cerrados por SST', cerrados]].map(([titulo, lista]: any) => (
        !lista.length ? null : (
          <div key={titulo} className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider"
              style={{ color: 'var(--text-faint)' }}>{titulo} · {lista.length}</p>

            {lista.map((r: any, i: number) => (
              <motion.div key={r.numero} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.3) }}
                className="p-4 rounded-2xl"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="text-xs font-mono font-black" style={{ color: '#6366F1' }}>
                    {r.numero}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{ background: `${COLOR[r.estado] ?? '#64748B'}22`, color: COLOR[r.estado] ?? '#64748B' }}>
                    {r.estado ?? 'SIN ESTADO'}
                  </span>
                  {r.acta_origen && (
                    <span className="text-[10px] font-mono" style={{ color: 'var(--text-faint)' }}>
                      del acta {r.acta_origen}
                    </span>
                  )}
                  {r.zona && (
                    <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>· {r.zona}</span>
                  )}
                </div>

                <p className="text-sm" style={{ color: 'var(--text)' }}>{r.descripcion}</p>

                <p className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>
                  {[r.responsable, dia(r.fecha_compromiso) ? `para el ${dia(r.fecha_compromiso)}` : null,
                    r.prioridad].filter(Boolean).join(' · ')}
                </p>

                {r.observaciones && (
                  <div className="mt-2 p-2 rounded-lg text-[11px] whitespace-pre-wrap"
                    style={{ background: 'var(--bg)', color: 'var(--text-dim)' }}>
                    {r.observaciones}
                  </div>
                )}

                {r.estado !== 'CERRADA' && r.estado !== 'NO VIABLE' && (
                  escribiendo === r.numero ? (
                    <div className="mt-2 space-y-2">
                      <textarea rows={3} value={texto} onChange={e => setTexto(e.target.value)}
                        placeholder="Qué se ha hecho, qué falta, con qué evidencia."
                        className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                        style={{ background: 'var(--bg)', border: '1px solid var(--border)',
                          color: 'var(--text)', resize: 'none' }} />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => { setEscribiendo(null); setTexto('') }}
                          className="text-xs font-bold px-3 py-2" style={{ color: 'var(--text-faint)' }}>
                          Cancelar
                        </button>
                        <button disabled={!texto.trim() || guardando}
                          onClick={() => enviar(r.numero)}
                          className="text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 disabled:opacity-40"
                          style={{ background: '#A855F7', color: '#fff' }}>
                          {guardando ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                          Enviar el avance
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => { setEscribiendo(r.numero); setTexto('') }}
                      className="text-[11px] font-bold mt-2" style={{ color: '#A855F7' }}>
                      Escribir un avance
                    </button>
                  )
                )}

                {(r.estado === 'CERRADA' || r.estado === 'NO VIABLE') && (
                  <p className="text-[11px] mt-2 flex items-center gap-1.5" style={{ color: '#10B981' }}>
                    <CheckCircle size={11} />
                    {r.estado === 'CERRADA' ? 'Cerrado por SST' : 'SST lo declaró no viable'}
                    {dia(r.fecha_ejecucion) ? ` el ${dia(r.fecha_ejecucion)}` : ''}
                  </p>
                )}
              </motion.div>
            ))}
          </div>
        )
      ))}
    </div>
  )
}
