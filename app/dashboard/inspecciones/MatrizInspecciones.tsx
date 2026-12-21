'use client'

import { useState, useEffect, useCallback } from 'react'
import { CalendarClock, ChevronDown, ChevronUp, Loader2, Save } from 'lucide-react'
import {
  ANIOS_MATRIZ, MESES, MESES_CORTOS, codigoDeFormato, pendientesDelMes, type FilaMatriz,
} from '@/lib/matriz-inspecciones'

type FormatoCorto = { id: string; codigo: string }
type InspeccionCorta = { formato_id: string; fecha: string; estado: 'borrador' | 'cerrada' }

/** Hoy y este mes en Colombia, que es la hora con la que trabaja la empresa. */
function hoyEnBogota(): { anio: number; mes: number } {
  const [anio, mes] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date()).split('-').map(Number)
  return { anio, mes }
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * La matriz de inspecciones: en qué meses toca cada una. Arriba, lo que le
 * toca a la empresa este mes y si ya se hizo. Abajo, el año completo.
 */
export default function MatrizInspecciones({ formatos, inspecciones, puedeEditar }: {
  formatos: FormatoCorto[]
  inspecciones: InspeccionCorta[]
  puedeEditar: boolean
}) {
  const hoy = hoyEnBogota()
  const [anio, setAnio] = useState<number>(
    (ANIOS_MATRIZ as readonly number[]).includes(hoy.anio) ? hoy.anio : ANIOS_MATRIZ[ANIOS_MATRIZ.length - 1])
  const [filas, setFilas] = useState<FilaMatriz[]>([])
  const [filasHoy, setFilasHoy] = useState<FilaMatriz[]>([])
  const [personalizada, setPersonalizada] = useState(false)
  const [quien, setQuien] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<Record<number, number[]> | null>(null)
  const [abierta, setAbierta] = useState(true)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(async (a: number) => {
    const r = await fetch(`/api/inspecciones/matriz?anio=${a}`, { cache: 'no-store' })
    const d = await r.json()
    if (!r.ok) throw new Error(d?.error || 'No se pudo leer la matriz')
    return d as { filas: FilaMatriz[]; personalizada: boolean; actualizado_por_nombre: string | null }
  }, [])

  useEffect(() => {
    setCargando(true)
    cargar(anio)
      .then(d => {
        setFilas(d.filas); setPersonalizada(d.personalizada); setQuien(d.actualizado_por_nombre)
        setBorrador(null); setError(null)
      })
      .catch(e => setError(e.message))
      .finally(() => setCargando(false))
  }, [anio, cargar])

  // El recordatorio siempre va con el año en curso, aunque se esté mirando otro.
  useEffect(() => {
    if (anio === hoy.anio) { setFilasHoy(filas); return }
    cargar(hoy.anio).then(d => setFilasHoy(d.filas)).catch(() => setFilasHoy([]))
  }, [anio, filas, cargar, hoy.anio])

  const mesesDe = (n: number): number[] =>
    borrador?.[n] ?? filas.find(f => f.n === n)?.meses ?? []

  const alternar = (n: number, mes: number) => setBorrador(prev => {
    const base = prev ?? Object.fromEntries(filas.map(f => [f.n, f.meses]))
    const actual: number[] = base[n] ?? []
    const nuevo = actual.includes(mes) ? actual.filter(m => m !== mes) : [...actual, mes].sort((a, b) => a - b)
    return { ...base, [n]: nuevo }
  })

  async function guardar() {
    setGuardando(true); setError(null); setAviso(null)
    try {
      const r = await fetch('/api/inspecciones/matriz', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anio, filas: filas.map(f => ({ n: f.n, meses: mesesDe(f.n) })) }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d?.error || 'No se pudo guardar la matriz')
      const nueva = await cargar(anio)
      setFilas(nueva.filas); setPersonalizada(nueva.personalizada); setQuien(nueva.actualizado_por_nombre)
      setBorrador(null)
      setAviso(`Matriz de ${anio} guardada.`)
    } catch (e: any) {
      setError(e?.message || 'No se pudo guardar la matriz')
    } finally { setGuardando(false) }
  }

  // Qué pasó con cada inspección de este mes: se busca por el formato que trae el Excel.
  const estadoDelMes = (f: FilaMatriz): { texto: string; color: string; fondo: string } => {
    const codigo = codigoDeFormato(f.formato)
    if (!codigo) return { texto: 'Sin formato', color: '#94A3B8', fondo: 'rgba(148,163,184,0.15)' }
    const formato = formatos.find(x => x.codigo === codigo)
    if (!formato) return { texto: 'Formato por cargar', color: '#94A3B8', fondo: 'rgba(148,163,184,0.15)' }
    const prefijo = `${hoy.anio}-${pad(hoy.mes)}`
    const delMes = inspecciones.filter(i => i.formato_id === formato.id && i.fecha.slice(0, 7) === prefijo)
    const cerradas = delMes.filter(i => i.estado === 'cerrada').length
    if (cerradas) return { texto: `Hecha (${cerradas})`, color: '#34D399', fondo: 'rgba(16,185,129,0.18)' }
    if (delMes.length) return { texto: 'En borrador', color: '#FBBF24', fondo: 'rgba(245,158,11,0.18)' }
    return { texto: 'Pendiente', color: '#F87171', fondo: 'rgba(239,68,68,0.15)' }
  }

  const delMes = pendientesDelMes(filasHoy, hoy.mes)
  const hechas = delMes.filter(f => estadoDelMes(f).texto.startsWith('Hecha')).length
  const cambios = borrador !== null

  return (
    <div className="mb-5 space-y-4">
      {/* Lo que toca este mes */}
      <section className="rounded-2xl p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <div className="flex items-start gap-3 flex-wrap">
          <CalendarClock size={20} style={{ color: 'var(--primary)' }} className="shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <h2 className="font-black text-sm" style={{ color: 'var(--text)' }}>
              Este mes le toca: {MESES[hoy.mes - 1]} de {hoy.anio}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              {delMes.length
                ? `${delMes.length} inspecciones programadas · ${hechas} hechas · ${delMes.length - hechas} por hacer`
                : 'Este mes no hay inspecciones programadas en la matriz.'}
            </p>
          </div>
        </div>
        {delMes.length > 0 && (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {delMes.map(f => {
              const e = estadoDelMes(f)
              return (
                <div key={f.n} className="flex items-center gap-2 rounded-lg px-3 py-2"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border-subtle)' }}>
                  <span className="text-[10px] font-mono w-5 shrink-0" style={{ color: 'var(--text-faint)' }}>{f.n}</span>
                  <span className="flex-1 min-w-0 text-xs font-semibold truncate" style={{ color: 'var(--text)' }} title={f.inspeccion}>
                    {f.inspeccion}
                  </span>
                  <span className="text-[10px] shrink-0" style={{ color: 'var(--text-faint)' }}>{f.frecuencia}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                    style={{ background: e.fondo, color: e.color }}>
                    {e.texto}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* La matriz del año */}
      <section className="rounded-2xl" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <button onClick={() => setAbierta(v => !v)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
          <div className="flex-1 min-w-0">
            <h2 className="font-black text-sm" style={{ color: 'var(--text)' }}>Matriz de inspecciones {anio}</h2>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {personalizada
                ? `Ajustada por la empresa${quien ? ` por ${quien}` : ''}.`
                : 'Tal como viene en el Excel «COMPONENTE INSPECCIONES AVC».'}
            </p>
          </div>
          <div className="flex gap-1">
            {ANIOS_MATRIZ.map(a => (
              <span key={a} onClick={e => { e.stopPropagation(); setAnio(a) }}
                className="text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                style={anio === a
                  ? { background: 'var(--primary)', color: '#fff' }
                  : { background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                {a}
              </span>
            ))}
          </div>
          {abierta ? <ChevronUp size={16} style={{ color: 'var(--text-faint)' }} /> : <ChevronDown size={16} style={{ color: 'var(--text-faint)' }} />}
        </button>

        {abierta && (
          <div className="px-4 pb-4">
            {error && <p className="text-xs mb-2" style={{ color: '#F87171' }}>{error}</p>}
            {aviso && <p className="text-xs mb-2" style={{ color: '#34D399' }}>{aviso}</p>}
            {cargando ? (
              <div className="py-8 text-center"><Loader2 size={18} className="animate-spin mx-auto" style={{ color: 'var(--primary)' }} /></div>
            ) : (
              <div className="overflow-x-auto rounded-xl" style={{ border: '1px solid var(--border-subtle)' }}>
                <table className="w-full text-xs" style={{ minWidth: 760 }}>
                  <thead>
                    <tr style={{ background: 'var(--bg)' }}>
                      <th className="px-2 py-2 text-left font-bold w-8" style={{ color: 'var(--text-faint)' }}>N°</th>
                      <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Inspección</th>
                      <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Frecuencia</th>
                      <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Formato</th>
                      {MESES_CORTOS.map((m, i) => (
                        <th key={m} className="px-1 py-2 text-center font-bold w-9"
                          style={{ color: anio === hoy.anio && i + 1 === hoy.mes ? 'var(--primary)' : 'var(--text-faint)' }}>
                          {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map(f => (
                      <tr key={f.n} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                        <td className="px-2 py-2 font-mono" style={{ color: 'var(--text-faint)' }}>{f.n}</td>
                        <td className="px-2 py-2 font-semibold" style={{ color: 'var(--text)' }} title={f.aplicado_a}>{f.inspeccion}</td>
                        <td className="px-2 py-2" style={{ color: 'var(--text-dim)' }}>{f.frecuencia}</td>
                        <td className="px-2 py-2 font-mono whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{codigoDeFormato(f.formato) ?? '—'}</td>
                        {MESES_CORTOS.map((_, i) => {
                          const mes = i + 1
                          const marcado = mesesDe(f.n).includes(mes)
                          const resalta = anio === hoy.anio && mes === hoy.mes
                          const celda = marcado
                            ? <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'var(--primary)' }} />
                            : null
                          return (
                            <td key={mes} className="text-center p-0"
                              style={{ background: resalta ? 'rgba(59,130,246,0.08)' : undefined }}>
                              {puedeEditar ? (
                                <button onClick={() => alternar(f.n, mes)}
                                  title={`${marcado ? 'Quitar' : 'Poner'} ${MESES[mes - 1]} en la inspección ${f.n}`}
                                  className="w-full h-9 flex items-center justify-center">
                                  {celda}
                                </button>
                              ) : (
                                <div className="h-9 flex items-center justify-center">{celda}</div>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {puedeEditar && (
              <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
                <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  Toque un mes para ponerlo o quitarlo. Los textos, la frecuencia y el formato vienen del Excel y no se cambian aquí.
                </p>
                <div className="flex gap-2">
                  {cambios && (
                    <button onClick={() => { setBorrador(null); setError(null) }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={{ border: '1px solid var(--border)', color: 'var(--text-dim)', background: 'var(--bg)' }}>
                      Descartar cambios
                    </button>
                  )}
                  <button onClick={guardar} disabled={!cambios || guardando}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-40"
                    style={{ background: 'var(--primary)' }}>
                    {guardando ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                    Guardar matriz
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
