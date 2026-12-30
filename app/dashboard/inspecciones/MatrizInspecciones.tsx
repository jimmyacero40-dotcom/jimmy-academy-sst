'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { CalendarClock, ChevronDown, ChevronUp, Loader2, Save } from 'lucide-react'
import { CODIGO_OBC, RUTA_OBC } from '@/lib/obc'
import {
  ANIOS_MATRIZ, FRECUENCIAS, MESES, MESES_CORTOS, codigoDeFormato, inicioDe, mesesDeFrecuencia,
  pendientesDelMes, anioEnCurso, type FilaMatriz, type FrecuenciaId,
} from '@/lib/matriz-inspecciones'

type FormatoCorto = { id: string; codigo: string }
type InspeccionCorta = { formato_id: string; fecha: string; estado: 'borrador' | 'cerrada' }
type Edicion = Record<number, { meses: number[]; frecuencia_id: FrecuenciaId | null }>

/** Hoy y este mes en Colombia, que es la hora con la que trabaja la empresa. */
function hoyEnBogota(): { anio: number; mes: number } {
  const [anio, mes] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date()).split('-').map(Number)
  return { anio, mes }
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * La matriz de inspecciones: cada cuánto toca cada una y en qué meses. Arriba,
 * lo que le toca a la empresa este mes y si ya se hizo. Abajo, el año completo.
 * Lo que se cambia aquí es lo que después ven el inventario y las tarjetas.
 */
export default function MatrizInspecciones({ formatos, inspecciones, observaciones, puedeEditar }: {
  formatos: FormatoCorto[]
  inspecciones: InspeccionCorta[]
  /** Las observaciones de comportamiento (FR32): no pasan por el motor de inspecciones. */
  observaciones: { fecha: string }[]
  puedeEditar: boolean
}) {
  const hoy = hoyEnBogota()
  const [anio, setAnio] = useState<number>(
    (ANIOS_MATRIZ as readonly number[]).includes(hoy.anio) ? hoy.anio : ANIOS_MATRIZ[ANIOS_MATRIZ.length - 1])
  const [filas, setFilas] = useState<FilaMatriz[]>([])
  const [filasHoy, setFilasHoy] = useState<FilaMatriz[]>([])
  const [personalizada, setPersonalizada] = useState(false)
  const [quien, setQuien] = useState<string | null>(null)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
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
        setEdicion(null); setError(null)
      })
      .catch(e => setError(e.message))
      .finally(() => setCargando(false))
  }, [anio, cargar])

  // El recordatorio siempre va con el año en curso, aunque se esté mirando otro.
  useEffect(() => {
    if (anio === hoy.anio) { setFilasHoy(filas); return }
    cargar(hoy.anio).then(d => setFilasHoy(d.filas)).catch(() => setFilasHoy([]))
  }, [anio, filas, cargar, hoy.anio])

  // Lo que se ve: lo cambiado, o si no, lo guardado.
  const actual = (n: number) => edicion?.[n] ?? (() => {
    const f = filas.find(x => x.n === n)
    return { meses: f?.meses ?? [], frecuencia_id: f?.frecuencia_id ?? null }
  })()
  const base = (): Edicion => edicion ?? Object.fromEntries(filas.map(f => [f.n, { meses: f.meses, frecuencia_id: f.frecuencia_id }]))

  const alternarMes = (n: number, mes: number) => setEdicion(() => {
    const b = base()
    const meses = b[n].meses.includes(mes)
      ? b[n].meses.filter(m => m !== mes)
      : [...b[n].meses, mes].sort((x, y) => x - y)
    return { ...b, [n]: { ...b[n], meses } }
  })

  // Al cambiar la frecuencia, los meses se recalculan desde el primero que tenía;
  // después se puede ajustar mes por mes.
  const cambiarFrecuencia = (n: number, id: FrecuenciaId) => setEdicion(() => {
    const b = base()
    return { ...b, [n]: { frecuencia_id: id, meses: mesesDeFrecuencia(id, inicioDe(b[n].meses)) } }
  })

  async function guardar() {
    setGuardando(true); setError(null); setAviso(null)
    try {
      const r = await fetch('/api/inspecciones/matriz', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anio,
          filas: filas.map(f => ({ n: f.n, meses: actual(f.n).meses, frecuencia_id: actual(f.n).frecuencia_id })),
        }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d?.error || 'No se pudo guardar la matriz')
      const nueva = await cargar(anio)
      setFilas(nueva.filas); setPersonalizada(nueva.personalizada); setQuien(nueva.actualizado_por_nombre)
      setEdicion(null)
      setAviso(`Matriz de ${anio} guardada. El inventario y las tarjetas ya siguen esta programación.`)
    } catch (e: any) {
      setError(e?.message || 'No se pudo guardar la matriz')
    } finally { setGuardando(false) }
  }

  // Qué pasó con cada inspección de este mes: se busca por el formato que trae el Excel.
  const estadoDelMes = (f: FilaMatriz): { texto: string; color: string; fondo: string } => {
    const codigo = codigoDeFormato(f.formato)
    if (!codigo) return { texto: 'Sin formato', color: '#94A3B8', fondo: 'rgba(148,163,184,0.15)' }
    if (codigo === CODIGO_OBC) {
      const prefijoObc = `${hoy.anio}-${pad(hoy.mes)}`
      const hechas = observaciones.filter(o => o.fecha.slice(0, 7) === prefijoObc).length
      if (hechas) return { texto: `Hecha (${hechas})`, color: '#34D399', fondo: 'rgba(16,185,129,0.18)' }
      return { texto: 'Pendiente', color: '#F87171', fondo: 'rgba(239,68,68,0.15)' }
    }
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
  const cambios = edicion !== null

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
              const esObc = codigoDeFormato(f.formato) === CODIGO_OBC
              const Contenedor: any = esObc ? Link : 'div'
              return (
                <Contenedor key={f.n} {...(esObc ? { href: RUTA_OBC, title: 'Abrir la observación de comportamiento' } : {})}
                  className="flex items-center gap-2 rounded-lg px-3 py-2"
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
                </Contenedor>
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
                : anio > 2027
                  ? 'Proyectada con la programación de 2027. Cambie lo que aplique a este año.'
                  : 'Tal como viene en el Excel «COMPONENTE INSPECCIONES AVC».'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1 justify-end">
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
                <table className="w-full text-xs" style={{ minWidth: 860 }}>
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
                    {filas.map(f => {
                      const a = actual(f.n)
                      return (
                        <tr key={f.n} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                          <td className="px-2 py-2 font-mono" style={{ color: 'var(--text-faint)' }}>{f.n}</td>
                          <td className="px-2 py-2 font-semibold" style={{ color: 'var(--text)' }} title={f.aplicado_a}>{f.inspeccion}</td>
                          <td className="px-2 py-2" style={{ color: 'var(--text-dim)' }}>
                            {puedeEditar ? (
                              <select value={a.frecuencia_id ?? ''} onChange={e => cambiarFrecuencia(f.n, e.target.value as FrecuenciaId)}
                                className="rounded-md px-1.5 py-1 text-xs"
                                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                                {!a.frecuencia_id && <option value="">{f.frecuencia}</option>}
                                {FRECUENCIAS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                              </select>
                            ) : f.frecuencia}
                          </td>
                          <td className="px-2 py-2 font-mono whitespace-nowrap" style={{ color: 'var(--text-dim)' }}>{codigoDeFormato(f.formato) ?? '—'}</td>
                          {MESES_CORTOS.map((_, i) => {
                            const mes = i + 1
                            const marcado = a.meses.includes(mes)
                            const resalta = anio === hoy.anio && mes === hoy.mes
                            const punto = marcado
                              ? <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'var(--primary)' }} />
                              : null
                            return (
                              <td key={mes} className="text-center p-0"
                                style={{ background: resalta ? 'rgba(59,130,246,0.08)' : undefined }}>
                                {puedeEditar ? (
                                  <button onClick={() => alternarMes(f.n, mes)}
                                    title={`${marcado ? 'Quitar' : 'Poner'} ${MESES[mes - 1]} en la inspección ${f.n}`}
                                    className="w-full h-9 flex items-center justify-center">
                                    {punto}
                                  </button>
                                ) : (
                                  <div className="h-9 flex items-center justify-center">{punto}</div>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {puedeEditar && (
              <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
                <p className="text-[11px] max-w-xl" style={{ color: 'var(--text-faint)' }}>
                  Cambiar la frecuencia recalcula los meses; después puede tocar un mes para ponerlo o quitarlo.
                  Al guardar, el inventario y las tarjetas de ese año siguen esta matriz. Los textos y el formato vienen del Excel.
                </p>
                <div className="flex gap-2">
                  {cambios && (
                    <button onClick={() => { setEdicion(null); setError(null) }}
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
