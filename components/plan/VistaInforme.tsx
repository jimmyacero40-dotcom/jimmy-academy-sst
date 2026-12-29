'use client'

import { useEffect, useState } from 'react'
import { Download, FileText, Loader2, AlertCircle } from 'lucide-react'
import { MESES } from '@/lib/plan-fechas'
import type { InformeRango } from '@/lib/plan-informe'
import { DEFINICIONES, notaEvaluadosSinAprobar } from '@/lib/plan-informe-nota'

// ── Vista Informe ─────────────────────────────────────────────────────────
// Lo impartido en un rango de fechas, con cobertura y cohesión. El rango se
// elige con las fechas o con un atajo (mes, trimestre, semestre, año).
// ──────────────────────────────────────────────────────────────────────────

interface Props {
  planId: string
  anio: number
  mesInicial: number
}

type Atajo = 'mes' | 'trimestre' | 'semestre' | 'anio'

const ATAJOS: { clave: Atajo; texto: string }[] = [
  { clave: 'mes', texto: 'Mes' },
  { clave: 'trimestre', texto: 'Trimestre' },
  { clave: 'semestre', texto: 'Semestre' },
  { clave: 'anio', texto: 'Año' },
]

function ultimoDia(anio: number, mes: number): number {
  return new Date(anio, mes, 0).getDate()
}

function rangoDeAtajo(atajo: Atajo, anio: number, mes: number): { desde: string; hasta: string } {
  const aaaa = (m: number) => String(m).padStart(2, '0')
  let mesDesde = 1
  let mesHasta = 12
  if (atajo === 'mes') { mesDesde = mes; mesHasta = mes }
  if (atajo === 'trimestre') { mesDesde = Math.floor((mes - 1) / 3) * 3 + 1; mesHasta = mesDesde + 2 }
  if (atajo === 'semestre') { mesDesde = mes <= 6 ? 1 : 7; mesHasta = mesDesde + 5 }
  return {
    desde: `${anio}-${aaaa(mesDesde)}-01`,
    hasta: `${anio}-${aaaa(mesHasta)}-${String(ultimoDia(anio, mesHasta)).padStart(2, '0')}`,
  }
}

function pct(v: number | null): string {
  return v === null ? '—' : `${Math.round(v * 100)}%`
}

export default function VistaInforme({ planId, anio, mesInicial }: Props) {
  const inicial = rangoDeAtajo('anio', anio, mesInicial)
  const [desde, setDesde] = useState(inicial.desde)
  const [hasta, setHasta] = useState(inicial.hasta)
  const [informe, setInforme] = useState<InformeRango | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!desde || !hasta) return
    let vigente = true
    setCargando(true); setError('')
    fetch(`/api/plans/${planId}/informe?desde=${desde}&hasta=${hasta}`)
      .then(async r => {
        const datos = await r.json().catch(() => ({}))
        if (!vigente) return
        if (!r.ok) { setError(datos.error || 'No se pudo generar el informe'); setInforme(null); return }
        setInforme(datos as InformeRango)
      })
      .catch(() => { if (vigente) setError('No hay conexión para generar el informe') })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [planId, desde, hasta])

  const t = informe?.total
  const indicadores = t ? [
    { nombre: 'Formaciones', valor: String(t.formaciones) },
    { nombre: 'Programados', valor: String(t.programados) },
    { nombre: 'Asistieron', valor: String(t.asistieron) },
    { nombre: 'Cobertura', valor: pct(t.cobertura) },
    { nombre: 'Evaluados', valor: String(t.evaluados) },
    { nombre: 'Aprobados', valor: String(t.aprobados) },
    { nombre: 'Cohesión', valor: pct(t.cohesion) },
  ] : []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2 justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
            Desde
            <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="terra-input text-xs py-1.5" />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
            Hasta
            <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="terra-input text-xs py-1.5" />
          </label>
          <div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {ATAJOS.map(a => (
              <button key={a.clave} type="button"
                onClick={() => { const r = rangoDeAtajo(a.clave, anio, mesInicial); setDesde(r.desde); setHasta(r.hasta) }}
                className="px-2.5 py-1.5 text-[11px] font-bold" style={{ color: 'var(--text-dim)' }}>
                {a.texto}
              </button>
            ))}
          </div>
        </div>
        {desde && hasta && (
          <div className="flex items-center gap-2">
            <button type="button" disabled={!informe || cargando}
              onClick={async () => {
                if (!informe) return
                const { exportarInformePDF } = await import('@/lib/plan-informe-pdf')
                await exportarInformePDF(informe, `Plan SST ${anio}`)
              }}
              className="flex items-center gap-1 rounded-lg font-bold disabled:opacity-40"
              style={{ padding: '6px 12px', fontSize: 11, background: 'var(--primary)', color: '#fff' }}>
              <FileText size={12} /> Descargar PDF
            </button>
            <a href={`/api/plans/${planId}/informe?desde=${desde}&hasta=${hasta}&formato=xlsx`} download
              className="terra-btn-outline flex items-center gap-1" style={{ padding: '6px 12px', fontSize: 11 }}>
              <Download size={12} /> Excel
            </a>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: 'rgba(239,68,68,0.1)', color: '#F87171' }}>
          <AlertCircle size={13} /> {error}
        </div>
      )}
      {cargando && (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-faint)' }}>
          <Loader2 size={13} className="animate-spin" /> Calculando…
        </div>
      )}

      {informe && !cargando && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {indicadores.map(i => (
              <div key={i.nombre} className="rounded-xl px-3 py-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{i.nombre}</div>
                <div className="text-lg font-black" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>{i.valor}</div>
              </div>
            ))}
          </div>
          <div className="text-[11px] leading-relaxed flex flex-col gap-0.5" style={{ color: 'var(--text-faint)' }}>
            {DEFINICIONES.map(d => <span key={d}>{d}</span>)}
            {notaEvaluadosSinAprobar(informe.total.evaluados, informe.total.aprobados) && (
              <span className="mt-1 font-semibold" style={{ color: 'var(--text)' }}>
                Por qué no coinciden: {notaEvaluadosSinAprobar(informe.total.evaluados, informe.total.aprobados)}
              </span>
            )}
          </div>

          <h3 className="text-xs font-black uppercase tracking-wider mt-2" style={{ color: 'var(--text)' }}>Por mes</h3>
          {informe.porMes.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No hay formaciones impartidas en este rango.</p>
          ) : (
            <TablaSimple cabeceras={['Mes', 'Formaciones', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión']}
              filas={informe.porMes.map(m => [MESES[m.mes - 1], m.formaciones, m.programados, m.asistieron, pct(m.cobertura), m.evaluados, m.aprobados, pct(m.cohesion)])} />
          )}

          <h3 className="text-xs font-black uppercase tracking-wider mt-2" style={{ color: 'var(--text)' }}>Formaciones impartidas</h3>
          {informe.formaciones.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ninguna con fecha dentro del rango.</p>
          ) : (
            <TablaSimple cabeceras={['Fecha', 'Formación', 'Población', 'Frecuencia', 'Responsable', 'Programados', 'Asistieron', 'Cobertura', 'Evaluados', 'Aprobados', 'Cohesión']}
              filas={informe.formaciones.map(f => [f.fecha, f.actividad, f.poblacion, f.frecuencia, f.responsable || '—', f.programados, f.asistieron, pct(f.cobertura), f.evaluados, f.aprobados, pct(f.cohesion)])} />
          )}
        </>
      )}
    </div>
  )
}

function TablaSimple({ cabeceras, filas }: { cabeceras: string[]; filas: (string | number)[][] }) {
  return (
    <div className="overflow-auto rounded-xl" style={{ border: '1px solid var(--border)' }}>
      <table className="text-[11px] w-full border-collapse">
        <thead>
          <tr style={{ background: 'var(--bg-card)' }}>
            {cabeceras.map(c => (
              <th key={c} className="px-2 py-1.5 text-left font-bold uppercase tracking-wider text-[9px] whitespace-nowrap"
                style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr key={i}>
              {fila.map((v, j) => (
                <td key={j} className="px-2 py-1.5 whitespace-nowrap" style={{ color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
