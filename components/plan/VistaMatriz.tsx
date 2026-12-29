'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { CalendarDays, Download } from 'lucide-react'
import { MESES_CORTOS } from '@/lib/plan-fechas'
import {
  construirMatriz, fuenteDe, porcentaje, RESPONSABLE_TEXTO,
  type FilaMatriz, type CeldaMes,
} from '@/lib/plan-matriz'
import { PERIODICIDAD_NOMBRE } from './tipos'
import type { PlanItem, Cobertura, Tema } from './tipos'

// ── Vista Matriz ──────────────────────────────────────────────────────────
// La matriz del plan, como la hoja de Excel. En cada mes puede haber dos
// marcas: P (propuesta, asignada a ese mes) y E (ejecutada, ya programada o
// hecha). Una actividad propuesta y ejecutada lleva las dos.
//
// En un mes:
//   · vacío → clic propone la actividad ahí, sin abrir nada;
//   · solo P sin fecha → la × la quita; el calendario abre un selector para
//     ponerle día aquí mismo, o lleva a la ficha para asignar personas;
//   · con E o ya programada → clic abre la actividad;
//   · con un tema armado en la Biblioteca → clic crea el tema en ese mes.
//
// Abajo, la Biblioteca entera que todavía no tiene propuestas: un clic en un
// mes la propone ahí. Frecuencia, recursos y responsable se cambian en la
// propia fila y valen para todos los meses de esa actividad.
// ──────────────────────────────────────────────────────────────────────────

interface Campos { periodicity?: string; recursos?: string | null; responsable?: string | null }

interface Props {
  items: PlanItem[]
  cobertura: Cobertura
  temas: Tema[]
  anio: number
  planId: string
  armado: boolean
  seleccionado: string | null
  onAbrirItem: (item: PlanItem) => void
  onProponer: (trainingId: number, mes: number, targets: FilaMatriz['targets']) => void
  onCrearConArmado: (mes: number) => void
  onEditarFila: (itemIds: string[], campos: Campos) => Promise<boolean>
  onQuitarPropuesta: (item: PlanItem) => void
  onProgramarRapido: (item: PlanItem, fecha: string) => void
}

const ANCHO_ACTIVIDAD = 240
const ANCHO_FRECUENCIA = 112
const ANCHO_RECURSOS = 150
const ANCHO_RESPONSABLE = 130
const ANCHO_FUENTE = 72
const ANCHO_MES = 48
const ANCHO_INDICADOR = 84

const ESTILO_P = { background: 'rgba(59,130,246,0.14)', color: 'var(--primary)', border: '1px dashed var(--primary)' }
const ESTILO_E = { background: 'rgba(16,185,129,0.18)', color: '#10B981', border: '1px solid #10B981' }

const CAMPO = 'text-[11px] py-1 px-1.5 rounded-md w-full'
const ESTILO_CAMPO = { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }

/** Sin fecha ni personas, una P se puede quitar. */
const TODOS = [{ target_type: 'all', target_id: null }]

function Marca({ celda }: { celda: CeldaMes }) {
  if (!celda.P && !celda.E) return <span style={{ color: 'var(--text-faint)', fontSize: 10 }}>·</span>
  return (
    <div className="flex items-center justify-center gap-0.5">
      {celda.P > 0 && (
        <span className="text-[10px] font-black rounded px-1" style={ESTILO_P}>
          P{celda.P > 1 ? celda.P : ''}
        </span>
      )}
      {celda.E > 0 && (
        <span className="text-[10px] font-black rounded px-1" style={ESTILO_E}>
          E{celda.E > 1 ? celda.E : ''}
        </span>
      )}
    </div>
  )
}

/** Una P se puede quitar si no tiene personas y no se ejecutó, tenga o no día. */
function quitable(item: PlanItem, cobertura: Cobertura): boolean {
  return !['en_curso', 'completada', 'cerrada'].includes(item.estado) && (cobertura[item.id]?.asignados ?? 0) === 0
}

function pct(v: number | null): string {
  return v === null ? '—' : `${Math.round(v * 100)}%`
}

export default function VistaMatriz({
  items, cobertura, temas, anio, planId, armado, seleccionado,
  onAbrirItem, onProponer, onCrearConArmado, onEditarFila, onQuitarPropuesta, onProgramarRapido,
}: Props) {
  const bloques = construirMatriz(items, cobertura)
  const porId = new Map(items.map(i => [i.id, i]))
  const conPropuesta = new Set(items.map(i => i.trainings.id))
  const sinProponer = temas.filter(t => !conPropuesta.has(t.id))
  const tablaAncho = ANCHO_ACTIVIDAD + ANCHO_FRECUENCIA + ANCHO_RECURSOS + ANCHO_RESPONSABLE + ANCHO_FUENTE
    + 12 * ANCHO_MES + 4 * ANCHO_INDICADOR

  const alClicarMes = (fila: FilaMatriz, mes: number) => {
    if (armado) { onCrearConArmado(mes); return }
    const celda = fila.meses[mes]
    const primera = celda.ids.map(id => porId.get(id)).find(Boolean)
    if (primera) { onAbrirItem(primera); return }
    onProponer(fila.trainingId, mes, fila.targets)
  }

  return (
    <div className="flex flex-col gap-2 h-full">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
          <span className="font-black text-sm" style={{ color: 'var(--text)', fontFamily: 'var(--font-display)' }}>
            Matriz {anio}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="text-[10px] font-black rounded px-1" style={ESTILO_P}>P</span> Propuesta
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="text-[10px] font-black rounded px-1" style={ESTILO_E}>E</span> Ejecutada
          </span>
          <span style={{ color: 'var(--text-faint)' }}>
            {armado
              ? 'Clic en un mes para crear el tema armado.'
              : 'Clic en un mes vacío para proponerlo. La × quita una P; el calendario le pone día.'}
          </span>
        </div>
        <a href={`/api/plans/${planId}/matriz-excel`} download
          className="terra-btn-outline flex items-center gap-1" style={{ padding: '6px 12px', fontSize: 11 }}>
          <Download size={12} /> Descargar Excel
        </a>
      </div>

      {bloques.length === 0 && sinProponer.length === 0 ? (
        <p className="text-xs py-10 text-center" style={{ color: 'var(--text-faint)' }}>
          Todavía no hay capacitaciones en la Biblioteca para este plan.
        </p>
      ) : (
        <div className="flex-1 overflow-auto rounded-xl" style={{ border: '1px solid var(--border)' }}>
          <table className="text-[11px] border-collapse" style={{ minWidth: tablaAncho }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)' }}>
                <Th ancho={ANCHO_ACTIVIDAD} sticky>Actividad / capacitación</Th>
                <Th ancho={ANCHO_FRECUENCIA}>Frecuencia</Th>
                <Th ancho={ANCHO_RECURSOS}>Recursos</Th>
                <Th ancho={ANCHO_RESPONSABLE}>Responsable</Th>
                <Th ancho={ANCHO_FUENTE}>Fuente</Th>
                {MESES_CORTOS.map(m => <Th key={m} ancho={ANCHO_MES} mes>{m}</Th>)}
                <Th ancho={ANCHO_INDICADOR}>Convocados</Th>
                <Th ancho={ANCHO_INDICADOR}>Asistentes</Th>
                <Th ancho={ANCHO_INDICADOR}>Cobertura</Th>
                <Th ancho={ANCHO_INDICADOR}>Cohesión</Th>
              </tr>
            </thead>
            <tbody>
              {bloques.map(bloque => (
                <Fragment key={bloque.poblacion}>
                  <tr>
                    <td colSpan={5 + 12 + 4} className="sticky left-0 px-2 py-1.5 font-black uppercase tracking-wider text-[10px]"
                      style={{ background: 'var(--bg-surface)', color: 'var(--text)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                      {bloque.poblacion}
                    </td>
                  </tr>
                  {bloque.filas.map(fila => (
                    <FilaTabla key={fila.clave} fila={fila}
                      seleccionado={seleccionado} armado={armado}
                      porId={porId} cobertura={cobertura} anio={anio}
                      onClicMes={alClicarMes}
                      onQuitar={onQuitarPropuesta} onAbrir={onAbrirItem}
                      onProgramar={onProgramarRapido}
                      onEditar={(campos) => onEditarFila(fila.itemIds, campos)} />
                  ))}
                  <tr>
                    <td className="sticky left-0 px-2 py-1 text-right text-[10px] font-bold uppercase"
                      style={{ background: 'var(--bg-card)', color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>
                      Total
                    </td>
                    <td colSpan={4} style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }} />
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(mes => {
                      const t = bloque.totales[mes]
                      return (
                        <td key={mes} title="Ejecutadas / propuestas" className="text-center text-[10px] font-bold"
                          style={{ background: 'var(--bg-card)', color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>
                          {t.E || t.P ? `${t.E}/${t.P}` : ''}
                        </td>
                      )
                    })}
                    <td className="text-center font-bold" style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>{bloque.C || ''}</td>
                    <td className="text-center font-bold" style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>{bloque.A || ''}</td>
                    <td className="text-center font-bold" style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>{pct(porcentaje(bloque.A, bloque.C))}</td>
                    <td className="text-center font-bold" style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>{pct(porcentaje(bloque.aprobados, bloque.evaluados))}</td>
                  </tr>
                </Fragment>
              ))}

              {sinProponer.length > 0 && (
                <Fragment>
                  <tr>
                    <td colSpan={5 + 12 + 4} className="sticky left-0 px-2 py-1.5 font-black uppercase tracking-wider text-[10px]"
                      style={{ background: 'var(--bg-surface)', color: 'var(--text-dim)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                      Biblioteca · sin proponer todavía ({sinProponer.length})
                    </td>
                  </tr>
                  {sinProponer.map(t => (
                    <FilaCatalogo key={t.id} tema={t}
                      onClicMes={mes => {
                        if (armado) onCrearConArmado(mes)
                        else onProponer(t.id, mes, TODOS)
                      }} />
                  ))}
                </Fragment>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Th({ children, ancho, sticky, mes }: { children: ReactNode; ancho: number; sticky?: boolean; mes?: boolean }) {
  return (
    <th className={`${sticky ? 'sticky left-0 z-10 text-left' : 'text-center'} px-1.5 py-1.5 font-bold uppercase tracking-wider text-[9px]`}
      style={{
        width: ancho, minWidth: ancho,
        color: mes ? 'var(--text-dim)' : 'var(--text-faint)',
        background: mes ? 'rgba(59,130,246,0.06)' : 'var(--bg-card)',
        borderBottom: '1px solid var(--border)',
      }}>
      {children}
    </th>
  )
}

function FilaTabla({
  fila, seleccionado, armado, porId, cobertura, anio, onClicMes, onQuitar, onAbrir, onProgramar, onEditar,
}: {
  fila: FilaMatriz
  seleccionado: string | null
  armado: boolean
  porId: Map<string, PlanItem>
  cobertura: Cobertura
  anio: number
  onClicMes: (fila: FilaMatriz, mes: number) => void
  onQuitar: (item: PlanItem) => void
  onAbrir: (item: PlanItem) => void
  onProgramar: (item: PlanItem, fecha: string) => void
  onEditar: (campos: Campos) => Promise<boolean>
}) {
  const [recursos, setRecursos] = useState(fila.recursos)
  const enEdicion = recursos !== fila.recursos
  const fuente = fuenteDe(fila.responsable)
  const estaSeleccionada = Object.values(fila.meses).some(c => c.ids.includes(seleccionado ?? ''))

  return (
    <tr style={{ background: estaSeleccionada ? 'rgba(59,130,246,0.06)' : undefined }}>
      <td className="sticky left-0 px-2 py-1.5 font-semibold" title={fila.actividad}
        style={{ background: 'var(--bg-surface)', color: 'var(--text)', borderBottom: '1px solid var(--border)', maxWidth: ANCHO_ACTIVIDAD }}>
        <span className="block truncate" style={{ maxWidth: ANCHO_ACTIVIDAD - 16 }}>{fila.actividad}</span>
      </td>
      <td className="px-1 py-1" style={{ borderBottom: '1px solid var(--border)' }}>
        <select aria-label={`Frecuencia de ${fila.actividad}`} value={fila.periodicidad}
          title="Mensual, trimestral, semestral o anual: completa los meses que faltan desde la primera marca de la fila"
          onChange={e => { void onEditar({ periodicity: e.target.value }) }}
          className={CAMPO} style={ESTILO_CAMPO}>
          {Object.entries(PERIODICIDAD_NOMBRE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </td>
      <td className="px-1 py-1" style={{ borderBottom: '1px solid var(--border)' }}>
        <input aria-label={`Recursos de ${fila.actividad}`} value={recursos} placeholder="Sala, multimedia…"
          onChange={e => setRecursos(e.target.value)}
          onBlur={() => {
            if (!enEdicion) return
            void onEditar({ recursos: recursos.trim() || null })
          }}
          className={CAMPO} style={ESTILO_CAMPO} />
      </td>
      <td className="px-1 py-1" style={{ borderBottom: '1px solid var(--border)' }}>
        <select aria-label={`Responsable de ${fila.actividad}`} value={fila.responsable ?? ''}
          onChange={e => { void onEditar({ responsable: e.target.value || null }) }}
          className={CAMPO} style={ESTILO_CAMPO}>
          <option value="">Sin definir</option>
          {Object.entries(RESPONSABLE_TEXTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </td>
      <td className="text-center text-[10px] font-bold" style={{ color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>
        {fuente ?? ''}
      </td>
      {Array.from({ length: 12 }, (_, i) => i + 1).map(mes => {
        const celda = fila.meses[mes]
        const vacia = !celda.P && !celda.E
        const propuestas = celda.ids.map(id => porId.get(id)).filter((x): x is PlanItem => Boolean(x))
        const soloPropuesta = !armado && celda.P > 0 && celda.E === 0 && propuestas.length === 1
        return (
          <td key={mes} className="p-0.5 text-center" style={{ borderBottom: '1px solid var(--border)' }}>
            {soloPropuesta ? (
              <PropuestaCelda
                actividad={fila.actividad}
                mes={MESES_CORTOS[mes - 1]}
                anio={anio}
                numeroMes={mes}
                celda={celda}
                dia={propuestas[0].scheduled_date ? Number(propuestas[0].scheduled_date.slice(8, 10)) : null}
                puedeQuitar={quitable(propuestas[0], cobertura)}
                onQuitar={() => onQuitar(propuestas[0])}
                onAbrir={() => onAbrir(propuestas[0])}
                onProgramar={fecha => onProgramar(propuestas[0], fecha)} />
            ) : (
              <button type="button" onClick={() => onClicMes(fila, mes)}
                aria-label={vacia
                  ? `Proponer ${fila.actividad} en ${MESES_CORTOS[mes - 1]}`
                  : `${fila.actividad}, ${MESES_CORTOS[mes - 1]}: ${[celda.P ? 'propuesta' : '', celda.E ? 'ejecutada' : ''].filter(Boolean).join(' y ')}`}
                className="w-full h-8 rounded-md flex items-center justify-center transition-colors hover:bg-white/5">
                <Marca celda={celda} />
              </button>
            )}
          </td>
        )
      })}
      <td className="text-center" style={{ color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>{fila.C || ''}</td>
      <td className="text-center" style={{ color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>{fila.A || ''}</td>
      <td className="text-center" style={{ color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>{pct(porcentaje(fila.A, fila.C))}</td>
      <td className="text-center" style={{ color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>{pct(porcentaje(fila.aprobados, fila.evaluados))}</td>
    </tr>
  )
}

/** Mes con solo P: la × la quita; el calendario pone día aquí o lleva a la ficha. */
function PropuestaCelda({
  actividad, mes, anio, numeroMes, celda, dia, puedeQuitar, onQuitar, onAbrir, onProgramar,
}: {
  actividad: string
  mes: string
  anio: number
  numeroMes: number
  celda: CeldaMes
  /** Día ya programado: sin él la P no dice que hubo una fecha. */
  dia: number | null
  puedeQuitar: boolean
  onQuitar: () => void
  onAbrir: () => void
  onProgramar: (fecha: string) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [fecha, setFecha] = useState('')
  const pad = (n: number) => String(n).padStart(2, '0')
  const ultimo = new Date(anio, numeroMes, 0).getDate()
  const minimo = `${anio}-${pad(numeroMes)}-01`
  const maximo = `${anio}-${pad(numeroMes)}-${pad(ultimo)}`

  return (
    <div className="relative h-8 flex items-center justify-center gap-0.5">
      {puedeQuitar ? (
        <button type="button" onClick={onQuitar}
          title="Quitar la propuesta de este mes"
          aria-label={`Quitar la propuesta de ${actividad} en ${mes}`}
          className="text-[10px] font-black rounded px-1 hover:opacity-70"
          style={ESTILO_P}>
          P{celda.P > 1 ? celda.P : ''}×
        </button>
      ) : (
        <span className="text-[10px] font-black rounded px-1" style={ESTILO_P}
          title={dia ? `Programada para el día ${dia}` : 'Propuesta sin día'}>
          P{celda.P > 1 ? celda.P : ''}
        </span>
      )}
      {dia && (
        <span className="text-[10px] font-bold" style={{ color: 'var(--text)' }} title={`Programada para el día ${dia}`}>
          {dia}
        </span>
      )}
      <button type="button" onClick={() => setAbierto(v => !v)}
        title="Ponerle día a esta propuesta"
        aria-label={`Programar ${actividad} en ${mes}`}
        aria-expanded={abierto}
        className="h-6 w-6 rounded flex items-center justify-center hover:bg-white/10"
        style={{ color: 'var(--primary)' }}>
        <CalendarDays size={13} />
      </button>

      {abierto && (
        <div className="absolute z-20 top-9 right-0 w-[200px] p-2 rounded-lg flex flex-col gap-1.5 text-left"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}>
          <span className="text-[10px] font-bold" style={{ color: 'var(--text)' }}>
            Día de {mes} para «{actividad}»
          </span>
          <input type="date" value={fecha} min={minimo} max={maximo}
            onChange={e => setFecha(e.target.value)}
            aria-label={`Día de ${mes} para ${actividad}`}
            className={CAMPO} style={ESTILO_CAMPO} />
          <div className="flex gap-1">
            <button type="button" disabled={!fecha}
              onClick={() => { onProgramar(fecha); setAbierto(false); setFecha('') }}
              className="flex-1 text-[10px] font-bold py-1 rounded-md disabled:opacity-40"
              style={{ background: 'var(--primary)', color: '#fff' }}>
              Programar
            </button>
            <button type="button" onClick={() => { setAbierto(false); onAbrir() }}
              className="flex-1 text-[10px] font-bold py-1 rounded-md"
              style={{ background: 'var(--bg-card)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
              Asignar personas
            </button>
          </div>
          <button type="button" onClick={() => setAbierto(false)}
            className="text-[10px] font-bold" style={{ color: 'var(--text-faint)' }}>
            Cerrar
          </button>
        </div>
      )}
    </div>
  )
}

/** Una capacitación de la Biblioteca que todavía no tiene propuestas. */
function FilaCatalogo({ tema, onClicMes }: { tema: Tema; onClicMes: (mes: number) => void }) {
  return (
    <tr>
      <td className="sticky left-0 px-2 py-1.5" title={tema.title}
        style={{ background: 'var(--bg-surface)', color: 'var(--text)', borderBottom: '1px solid var(--border)', maxWidth: ANCHO_ACTIVIDAD }}>
        <span className="block truncate" style={{ maxWidth: ANCHO_ACTIVIDAD - 16 }}>{tema.title}</span>
      </td>
      <td colSpan={4} className="px-2 text-[10px]" style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
        Sin propuestas todavía · clic en un mes para proponerla
      </td>
      {Array.from({ length: 12 }, (_, i) => i + 1).map(mes => (
        <td key={mes} className="p-0.5 text-center" style={{ borderBottom: '1px solid var(--border)' }}>
          <button type="button" onClick={() => onClicMes(mes)}
            aria-label={`Proponer ${tema.title} en ${MESES_CORTOS[mes - 1]}`}
            className="w-full h-8 rounded-md flex items-center justify-center transition-colors hover:bg-white/5">
            <span style={{ color: 'var(--text-faint)', fontSize: 10 }}>·</span>
          </button>
        </td>
      ))}
      <td colSpan={4} style={{ borderBottom: '1px solid var(--border)' }} />
    </tr>
  )
}
