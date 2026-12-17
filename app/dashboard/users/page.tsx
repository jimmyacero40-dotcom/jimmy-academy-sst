'use client'

import { QrPreRegistro } from '@/components/QrPreRegistro'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import CorreccionRapida from '@/components/CorreccionRapida'
import { proponer } from '@/lib/correccion-nombres'
import { useAnchosColumnas, ManijaColumna, type ColumnaAncho } from '@/components/anchos-columnas'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useRol } from '@/lib/usar-rol'
import { motion, AnimatePresence } from 'framer-motion'
import * as XLSX from 'xlsx'
import {
  Users, Search, MoreVertical, CheckCircle,
  Building2, X, Edit2, Trash2, Download, ChevronDown,
  UserPlus, FileSpreadsheet, AlertCircle, Loader2,
  Layers, UserCheck, Tag, Eye, BookOpen, UserX, QrCode, Check, GraduationCap, Wand2, Columns3, Briefcase, CalendarDays,
  ArrowRightLeft,
} from 'lucide-react'

type UserStatus = 'activo' | 'inactivo' | 'pendiente' | 'rechazado'

interface AppUser {
  id: string
  name: string
  /** Lo que se escribe para entrar: documento o correo. */
  email: string
  /** Correo de contacto, dato aparte del usuario. */
  correo: string
  empresa: string
  area_id: string
  area_name: string
  role: string
  cargo: string
  /** De la ficha, cuando existe: sirven para saber dónde parte el apellido. */
  nombres: string
  apellidos: string
  sede: string
  fechaIngreso: string
  cedula: string
  status: UserStatus
  /** Nulo en quienes no vienen del enlace público de pre-registro. */
  estadoRegistro: 'pendiente' | 'aprobado' | 'rechazado' | null
  motivoRechazo: string | null
  createdAt: string
  photo_url?: string | null
  groups: { id: string; name: string; color?: string }[]
}

interface Area  { id: string; name: string; color?: string }
interface Group { id: string; name: string; color?: string }

/**
 * fecha_ingreso es un DATE (YYYY-MM-DD), no un instante. Pasarlo por new Date()
 * lo interpreta como medianoche UTC y en Colombia se mostraría el día anterior.
 */
function fmtFechaIngreso(fecha: string) {
  const [y, m, d] = fecha.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

const AVATAR_COLORS = ['#06B6D4','#0891B2','#6BA644','#10B981','#F59E0B','#8595AD']

function getInitials(name: string) {
  return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}
function colorForUser(id: string) {
  const sum = id.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]
}

/** Columnas de la tabla de personas, con el ancho con que nacen. */
const COLUMNAS_PERSONAS: ColumnaAncho[] = [
  { id: 'sel',     ancho: 4,  min: 3 },
  { id: 'nombre',  ancho: 18, min: 8 },
  { id: 'cedula',  ancho: 8,  min: 5 },
  { id: 'cargo',   ancho: 9,  min: 5 },
  { id: 'area',    ancho: 8,  min: 5 },
  { id: 'sede',    ancho: 8,  min: 5 },
  { id: 'grupos',  ancho: 8,  min: 5 },
  { id: 'ingreso', ancho: 9,  min: 7 },
  { id: 'estado',  ancho: 9,  min: 5 },
  { id: 'correo',  ancho: 11, min: 5 },
  { id: 'acciones', ancho: 8, min: 6 },
]

const EMPTY_FORM = {
  name: '', email: '', correo: '', password: '', empresa: '', area_id: '', cargo: '', cedula: '',
  // Sede y fecha de ingreso viven en el perfil, pero se piden aquí: dejarlas
  // para después obligaba a volver a buscar a la persona en la lista.
  sede: '', fechaIngreso: '',
  status: 'activo' as UserStatus, emailManual: false, passwordManual: false, selectedGroups: [] as string[],
}

/*
 * Aquí había una función que le inventaba un correo a cada trabajador —
 * apellido.nombre@jimmyacademy.com— cuando no tenía uno. Ese dominio no
 * existe: no le llega nada a nadie, y en las consultas aparecía como si la
 * persona tuviera correo. Ya no se usaba, pero dejó 32 escritos en la base.
 *
 * El correo se queda vacío hasta que alguien escriba uno de verdad. Para
 * entrar a la plataforma el trabajador usa su documento, no el correo.
 */

/** Una fila del Excel, con las mismas columnas que muestra la tabla. */
interface FilaImportada {
  name: string; cedula: string; cargo: string; area: string
  sede: string; fechaIngreso: string; email: string; clave: string
}

/**
 * Las fechas de Excel llegan como número de serie o como texto. Se normaliza a
 * YYYY-MM-DD sin pasar por new Date() con zona horaria, que correría un día.
 */
function normalizarFecha(valor: string): string {
  const v = valor.trim()
  if (!v) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return esFechaReal(v) ? v : ''

  const partes = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (partes) {
    let [, a, b, y] = partes
    if (y.length === 2) y = `20${y}`
    // Excel puede entregar la fecha en formato de EE.UU. (mes primero). Si el
    // primer número no puede ser un mes pero el segundo sí, están invertidos.
    let dia = a, mes = b
    if (Number(b) > 12 && Number(a) <= 12) { dia = b; mes = a }
    const iso = `${y}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
    return esFechaReal(iso) ? iso : ''
  }

  // Número de serie de Excel: días desde el 30/12/1899.
  const serie = Number(v)
  if (Number.isFinite(serie) && serie > 0) {
    const iso = new Date(Date.UTC(1899, 11, 30) + serie * 86400000).toISOString().slice(0, 10)
    return esFechaReal(iso) ? iso : ''
  }
  return ''
}

/** Descarta cosas como 2026-15-01 o 2026-02-31 antes de mandarlas a la base. */
function esFechaReal(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d || m < 1 || m > 12) return false
  const fecha = new Date(Date.UTC(y, m - 1, d))
  return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d
}

const COLUMNAS_PLANTILLA = [
  'NOMBRE DE TRABAJADOR', 'CEDULA', 'CARGO', 'AREA', 'SEDE', 'FECHA DE INGRESO', 'CORREO', 'CONTRASEÑA',
] as const

function parseExcel(buffer: ArrayBuffer): FilaImportada[] {
  const wb = XLSX.read(buffer, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: false })
  return rows.map(row => {
    const col = (...keys: string[]) => {
      for (const k of keys) {
        const found = Object.keys(row).find(rk => rk.trim().toLowerCase() === k.toLowerCase())
        if (found !== undefined && String(row[found]).trim() !== '') return String(row[found]).trim()
      }
      return ''
    }
    return {
      name:         col('nombre de trabajador', 'nombre', 'name', 'nombres', 'trabajador'),
      cedula:       col('cedula', 'cc', 'documento', 'identificacion', 'nro documento'),
      cargo:        col('cargo', 'puesto'),
      // "empresa" se acepta por compatibilidad con las plantillas antiguas, donde
      // esa columna alimentaba el área.
      area:         col('area', 'área', 'proceso', 'empresa'),
      sede:         col('sede', 'centro de trabajo', 'centro_trabajo'),
      fechaIngreso: normalizarFecha(col('fecha de ingreso', 'fecha_ingreso', 'ingreso')),
      email:        col('correo', 'email', 'correo electronico'),
      // Si la columna viene vacía se usa la cédula como clave inicial.
      clave:        col('contraseña', 'contrasena', 'clave', 'password'),
    }
  }).filter(u => u.name !== '')
}

function downloadTemplate() {
  const ejemplos = [
    ['JUAN PEREZ GOMEZ',   '12345678', 'OPERARIO',        'CAMPO',          'CASA DE TEJA',  '2026-01-15', '', ''],
    ['MARIA LOPEZ TORRES', '87654321', 'SUPERVISORA SST', 'ADMINISTRATIVA', 'LA ESMERALDA',  '2026-02-01', 'maria.lopez@empresa.com', 'Clave2026'],
  ]
  const ws = XLSX.utils.aoa_to_sheet([[...COLUMNAS_PLANTILLA], ...ejemplos])
  ws['!cols'] = [{ wch: 34 }, { wch: 14 }, { wch: 24 }, { wch: 20 }, { wch: 20 }, { wch: 18 }, { wch: 30 }, { wch: 16 }]
  const wb2 = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb2, ws, 'Trabajadores')
  XLSX.writeFile(wb2, 'plantilla_trabajadores.xlsx')
}

// ── Compact filter input ─────────────────────────────────────────────────────
function FilterInput({ value, onChange, placeholder }: {
  value: string; onChange: (v: string) => void; placeholder: string
}) {
  return (
    <div className="relative mt-1.5">
      <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-faint)' }} />
      <input
        type="text" value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-6 pr-2 py-1 text-[11px] rounded-md outline-none transition-colors"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          color: 'var(--text)',
          colorScheme: 'dark',
        }}
        onFocus={e => e.currentTarget.style.borderColor = 'var(--primary-border)'}
        onBlur={e => e.currentTarget.style.borderColor = 'var(--border)'}
      />
      {value && (
        <button onClick={() => onChange('')} className="absolute right-1.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }}>
          <X size={10} />
        </button>
      )}
    </div>
  )
}

/** '2026-10' → 'octubre 2026', para el filtro de fecha de ingreso. */
function nombreDelMes(ym: string): string {
  const [a, m] = ym.split('-')
  const nombre = new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('es-CO', { month: 'long' })
  return `${nombre} ${a}`
}

/**
 * Un filtro de la barra superior. Antes cada filtro vivía dentro del título de
 * su columna: el encabezado quedaba cargado, se partía en dos renglones y al
 * angostar una columna el filtro se volvía inservible. Arriba se leen todos de
 * una pasada y las columnas quedan para lo suyo, que es ordenar.
 */
function FiltroBarra({ value, onChange, options, placeholder, icono: Icono }: {
  value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]; placeholder: string
  icono?: React.ComponentType<{ size?: string | number; style?: React.CSSProperties }>
}) {
  const activo = !!value
  return (
    <div className="relative">
      {Icono && (
        <Icono size={12} style={{
          position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
          pointerEvents: 'none', color: activo ? 'var(--primary)' : 'var(--text-faint)',
        }} />
      )}
      <select value={value} onChange={e => onChange(e.target.value)}
        className={`text-xs rounded-lg py-2 pr-7 appearance-none cursor-pointer outline-none transition-all ${Icono ? 'pl-7' : 'pl-3'}`}
        style={{
          background: activo ? 'var(--primary-dim)' : 'var(--bg-card)',
          border: `1px solid ${activo ? 'var(--primary-border)' : 'var(--border)'}`,
          color: activo ? 'var(--primary)' : 'var(--text-dim)',
          maxWidth: 190,
        }}>
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: activo ? 'var(--primary)' : 'var(--text-faint)' }} />
    </div>
  )
}

// ── Compact filter select ────────────────────────────────────────────────────
function FilterSelect({ value, onChange, options, placeholder }: {
  value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]; placeholder: string
}) {
  return (
    <div className="relative mt-1.5">
      <select
        value={value} onChange={e => onChange(e.target.value)}
        className="w-full pl-2 pr-6 py-1 text-[11px] rounded-md outline-none transition-colors appearance-none cursor-pointer"
        style={{
          background: value ? 'rgba(59,130,246,0.08)' : 'var(--bg-card)',
          border: `1px solid ${value ? 'rgba(59,130,246,0.3)' : 'var(--border)'}`,
          color: value ? 'var(--primary)' : 'var(--text-faint)',
          colorScheme: 'dark',
        }}>
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: value ? 'var(--primary)' : 'var(--text-faint)' }} />
    </div>
  )
}

// ── Groups cell with popover ─────────────────────────────────────────────────
function GroupsCell({ u, groups, cellSaving, groupPopover, setGroupPopover, autoSaveGroups }: {
  u: AppUser
  groups: Group[]
  cellSaving: string | null
  groupPopover: string | null
  setGroupPopover: (id: string | null) => void
  autoSaveGroups: (userId: string, groupIds: string[]) => void
}) {
  const available = groups.filter(g => !u.groups.find(ug => ug.id === g.id))
  const MAX_VISIBLE = 2
  const visible = u.groups.slice(0, MAX_VISIBLE)
  const overflow = u.groups.slice(MAX_VISIBLE)

  return (
    <div className="flex flex-wrap gap-1 items-center">
      {visible.map(g => (
        <span key={g.id}
          className="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap"
          style={{ background: 'rgba(59,130,246,0.1)', color: '#93C5FD', border: '1px solid rgba(59,130,246,0.2)' }}>
          {g.name}
          <button
            onMouseDown={e => { e.preventDefault(); autoSaveGroups(u.id, u.groups.filter(x => x.id !== g.id).map(x => x.id)) }}
            disabled={cellSaving === u.id}
            className="ml-0.5 opacity-40 hover:opacity-90 transition-opacity leading-none">×</button>
        </span>
      ))}

      {overflow.length > 0 && (
        <span title={overflow.map(g => g.name).join(', ')}
          className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded-full font-semibold cursor-help"
          style={{ background: 'var(--bg-card)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}>
          +{overflow.length}
        </span>
      )}

      {/* Add group button + popover */}
      {available.length > 0 && (
        <div className="relative">
          <button
            onMouseDown={e => { e.preventDefault(); setGroupPopover(groupPopover === u.id ? null : u.id) }}
            disabled={cellSaving === u.id}
            title="Agregar grupo"
            className="w-5 h-5 rounded-full text-[11px] font-bold leading-none flex items-center justify-center transition-all hover:scale-110"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-faint)' }}>
            +
          </button>

          {groupPopover === u.id && (
            <div className="absolute left-0 top-6 z-50 rounded-xl shadow-2xl overflow-hidden"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)', minWidth: 200 }}>
              <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-faint)', borderBottom: '1px solid var(--border)' }}>
                Agregar al grupo
              </div>
              <div className="py-1 max-h-48 overflow-y-auto">
                {available.map(g => (
                  <button key={g.id}
                    onMouseDown={e => {
                      e.preventDefault()
                      autoSaveGroups(u.id, [...u.groups.map(x => x.id), g.id])
                      setGroupPopover(null)
                    }}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-left transition-colors"
                    style={{ color: 'var(--text)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: 'var(--primary)' }} />
                    {g.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {u.groups.length === 0 && groupPopover !== u.id && (
        <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>—</span>
      )}
      {cellSaving === u.id && <Loader2 size={10} className="animate-spin" style={{ color: 'var(--primary)' }} />}
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────────────────
type CampoOrden = 'name' | 'cedula' | 'status' | 'area_name' | 'cargo' | 'sede' | 'fechaIngreso'

/**
 * Estas tres vivían dentro de UsersPage. Al declararse en cada render, React
 * las veía como componentes distintos cada vez y desmontaba el encabezado
 * entero: por eso el buscador perdía el foco a la primera letra. Declaradas
 * aquí, su identidad no cambia y el <input> sobrevive al filtrado.
 */
/**
 * Celda que se edita en la tabla y guarda al salir del campo.
 *
 * Antes cada celda era un <input> sin estado, con `defaultValue` y una `key`
 * que incluía el valor guardado. Dos problemas:
 *
 *  - La fecha guardaba en `onChange`, y un <input type="date"> dispara ese
 *    evento con cada tramo que se escribe. Al teclear el año 2026 se guardaba
 *    el año 0002 apenas iba por la segunda cifra, la tabla se recargaba, la
 *    `key` cambiaba, React desmontaba el campo y el cursor se perdía. De ahí
 *    que tocara escribir dígito por dígito y que quedaran fechas absurdas.
 *  - Al recargar la lista por cualquier motivo, la `key` cambiaba y se perdía
 *    lo que se estuviera escribiendo.
 *
 * Aquí el valor es estado propio; solo se guarda al salir del campo o con
 * Enter, y se vuelve a sincronizar con el dato de afuera únicamente cuando el
 * campo no está en uso.
 */
/**
 * Un año de dos cifras o uno que no existe no se guarda. No debería llegar
 * ninguno ahora que la fecha se guarda al salir del campo, pero un dedo
 * equivocado no tiene por qué dejar a alguien ingresando en el año 20.
 */
function fechaRazonable(v: string): string | null {
  if (!v) return null
  const anio = Number(v.slice(0, 4))
  if (!Number.isFinite(anio) || anio < 1900 || anio > 2100) return null
  return v
}

function CeldaEditable({ valor, onGuardar, deshabilitado, tipo = 'text', className = '', style, placeholder }: {
  valor: string
  onGuardar: (v: string) => void
  deshabilitado?: boolean
  tipo?: 'text' | 'date'
  className?: string
  style?: React.CSSProperties
  placeholder?: string
}) {
  const [texto, setTexto] = useState(valor)
  const enUso = useRef(false)

  useEffect(() => {
    if (!enUso.current) setTexto(valor)
  }, [valor])

  const guardar = () => {
    const v = tipo === 'date' ? texto : texto.trim()
    if (v !== valor) onGuardar(v)
  }

  return (
    <input
      type={tipo}
      value={texto}
      disabled={deshabilitado}
      placeholder={placeholder}
      onFocus={() => { enUso.current = true }}
      onChange={e => setTexto(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') { setTexto(valor); enUso.current = false; (e.target as HTMLInputElement).blur() }
      }}
      onBlur={() => { enUso.current = false; guardar() }}
      className={className}
      style={style}
    />
  )
}

function TH({ children, className = '', manija }: {
  children: React.ReactNode; className?: string; manija?: React.ReactNode
}) {
  return (
    // `position: relative` para que la manija del ancho se pueda pegar al
    // borde derecho de esta celda y no al de la tabla.
    <th className={`px-3 py-0 align-middle ${className}`}
      style={{ overflow: 'hidden', position: 'relative' }}>
      <div className="py-3.5 min-w-0">{children}</div>
      {manija}
    </th>
  )
}

function SortIcon({ field, sortField, sortDir }: { field: CampoOrden; sortField: CampoOrden | null; sortDir: string }) {
  const active = sortField === field
  return (
    <span className="inline-flex flex-col ml-1 leading-none" style={{ verticalAlign: 'middle' }}>
      <span style={{ opacity: active && sortDir === 'asc' ? 1 : 0.25, fontSize: 8, lineHeight: '9px', color: active ? 'var(--primary)' : 'var(--text-faint)' }}>▲</span>
      <span style={{ opacity: active && sortDir === 'desc' ? 1 : 0.25, fontSize: 8, lineHeight: '9px', color: active ? 'var(--primary)' : 'var(--text-faint)' }}>▼</span>
    </span>
  )
}

function EtiquetaColumna({ children, field, sortField, sortDir, onSort }: {
  children: React.ReactNode; field?: CampoOrden
  sortField: CampoOrden | null; sortDir: string; onSort: (f: any) => void
}) {
  // Sin campo de orden no hay botón, pero se ve igual: el encabezado tiene que
  // leerse como una sola fila, no como unos títulos sueltos y otros pulsables.
  const estilo = 'w-full flex items-center justify-center text-center gap-0.5 '
    + 'text-[11px] font-bold uppercase tracking-[0.1em] leading-tight'

  if (!field) {
    return <span className={estilo} style={{ color: 'var(--text-dim)' }}>{children}</span>
  }
  const activa = sortField === field
  return (
    <button onClick={() => onSort(field)}
      className={`${estilo} transition-colors`}
      style={{ color: activa ? 'var(--primary)' : 'var(--text-dim)' }}
      onMouseEnter={e => { if (!activa) e.currentTarget.style.color = 'var(--text)' }}
      onMouseLeave={e => { if (!activa) e.currentTarget.style.color = 'var(--text-dim)' }}>
      {children}<SortIcon field={field} sortField={sortField} sortDir={sortDir} />
    </button>
  )
}

const ETIQUETA_ESTADO: Record<string, string> = {
  activo: 'Activo', inactivo: 'Inactivo',
  pendiente: 'Pendiente de validación', rechazado: 'Rechazado',
}

const COLOR_ESTADO: Record<string, string> = {
  activo: '#10B981', inactivo: '#EF4444', pendiente: '#F59E0B', rechazado: '#94A3B8',
}

function InsigniaEstado({ estado }: { estado: string }) {
  const color = COLOR_ESTADO[estado] ?? '#EF4444'
  return (
    <span className="inline-flex items-start gap-1.5 text-[11px] font-bold px-2 py-1 rounded-lg leading-tight"
      style={{ background: `${color}1F`, color }} title={ETIQUETA_ESTADO[estado] ?? 'Inactivo'}>
      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1" style={{ background: color }} />
      <span className="min-w-0">{ETIQUETA_ESTADO[estado] ?? 'Inactivo'}</span>
    </span>
  )
}

export default function UsersPage() {
  const router = useRouter()
  const [users, setUsers]   = useState<AppUser[]>([])
  const [areas, setAreas]   = useState<Area[]>([])
  const [groups, setGroups] = useState<Group[]>([])

  // Filters
  const [search, setSearch]           = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [mostrarQr, setMostrarQr] = useState(false)
  const [sinInduccion, setSinInduccion] = useState(0)
  const [asignando, setAsignando] = useState(false)
  const [avisoInduccion, setAvisoInduccion] = useState<string | null>(null)
  const [validando, setValidando] = useState<string | null>(null)
  const [rechazando, setRechazando] = useState<any>(null)
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [filterArea, setFilterArea]   = useState('')
  const [sortField, setSortField] = useState<'name' | 'cedula' | 'status' | 'area_name' | 'cargo' | 'sede' | 'fechaIngreso' | null>('name')
  const [sortDir, setSortDir]     = useState<'asc' | 'desc'>('asc')
  const [filterGroup, setFilterGroup] = useState('')
  const [filterRole, setFilterRole]   = useState('')
  const [filterSede, setFilterSede]   = useState('')
  // Toda columna se puede filtrar: antes solo área, sede, grupos y estado
  // tenían filtro, y para buscar por cargo tocaba revisar la lista a ojo.
  const [filterCargo, setFilterCargo]   = useState('')
  const [filterMes, setFilterMes]       = useState('')

  const [selected, setSelected] = useState<Set<string>>(new Set())

  // Modals & UI state
  const [showModal, setShowModal]         = useState(false)
  const [editUser, setEditUser]           = useState<AppUser | null>(null)
  /** El cargo se escoge de la lista; esto abre el campo para escribir uno nuevo. */
  const [cargoNuevo, setCargoNuevo]       = useState(false)
  const [form, setForm]                   = useState(EMPTY_FORM)
  const [formErrors, setFormErrors]       = useState<Record<string, string>>({})
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [retireConfirm, setRetireConfirm] = useState<AppUser | null>(null)
  const [retiring, setRetiring]           = useState(false)
  const [excelError, setExcelError]       = useState('')
  const [importando, setImportando]       = useState<{ hechas: number; total: number } | null>(null)
  const [importResumen, setImportResumen] = useState<{ creadas: number; actualizadas?: number; total: number; fallas: { fila: number; nombre: string; motivo: string }[]; accion?: 'importados' | 'retirados' | 'corregidos' } | null>(null)
  const [saving, setSaving]               = useState(false)
  const [loadingGroups, setLoadingGroups] = useState(false)
  const [isDirty, setIsDirty]             = useState(false)
  const [confirmClose, setConfirmClose]   = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [cellSaving, setCellSaving] = useState<string | null>(null)
  const { data: session } = useSession()
  // Del hook, no de la sesión cruda: un tropiezo de red no le quita al
  // superadmin sus acciones.
  const { esSuperAdmin: isSuperadmin, puede } = useRol()
  const [groupPopover, setGroupPopover] = useState<string | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const columnas = useAnchosColumnas('personas', COLUMNAS_PERSONAS)

  // ── Data loading ─────────────────────────────────────────────────────────
  const loadUsers = async () => {
    try {
      const res = await fetch('/api/users')
      if (!res.ok) return
      const data = await res.json()
      setUsers(data.map((u: any) => ({
        id: u.id, name: u.name, email: u.email, correo: u.correo || '',
        empresa: u.area || '', area_id: u.area_id || '', area_name: u.area || '',
        role: u.role === 'superadmin' ? 'Superadministrador' : (u.area || 'Trabajador'),
        cargo: u.cargo || '',
        nombres: u.nombres || '',
        apellidos: u.apellidos || '',
        sede: u.sede || '',
        fechaIngreso: u.fecha_ingreso || '',
        cedula: u.cedula || '',
        // Quien viene del enlace público se distingue de un inactivo normal.
        status: (u.estado_registro === 'pendiente' ? 'pendiente'
          : u.estado_registro === 'rechazado' ? 'rechazado'
          : u.active ? 'activo' : 'inactivo') as UserStatus,
        estadoRegistro: u.estado_registro ?? null,
        motivoRechazo: u.motivo_rechazo ?? null,
        createdAt: new Date(u.created_at).toLocaleDateString('es-CO'),
        photo_url: u.photo_url || null,
        groups: (u.user_groups ?? []).map((ug: any) => ug.groups).filter(Boolean),
      })))
    } catch {}
  }

  useEffect(() => {
    loadUsers()
    fetch('/api/areas').then(r => r.ok ? r.json() : []).then(setAreas)
    fetch('/api/groups').then(r => r.ok ? r.json() : []).then(setGroups)
  }, [])

  const filtered = users.filter(u => {
    // Un solo buscador para todo lo que es texto: nombre, documento y correo.
    // Tenerlos como filtros aparte en cada columna obligaba a saber de antemano
    // en cuál de las tres estaba lo que se buscaba.
    const q = search.trim().toLowerCase()
    if (q) {
      const texto = `${u.name} ${u.cedula} ${u.correo ?? ''} ${u.cargo ?? ''} ${u.empresa ?? ''}`.toLowerCase()
      if (!texto.includes(q)) return false
    }
    if (filterStatus && u.status !== filterStatus) return false
    if (filterArea && u.area_id !== filterArea) return false
    if (filterGroup && !u.groups.some(g => g.id === filterGroup)) return false
    if (filterRole && u.role.toLowerCase() !== filterRole.toLowerCase()) return false
    if (filterSede && (filterSede === '__sin__' ? !!u.sede : u.sede !== filterSede)) return false
    if (filterCargo && (filterCargo === '__sin__' ? !!u.cargo : u.cargo !== filterCargo)) return false
    // La fecha viene como YYYY-MM-DD, así que el mes son sus siete primeros caracteres.
    if (filterMes && (filterMes === '__sin__' ? !!u.fechaIngreso : u.fechaIngreso.slice(0, 7) !== filterMes)) return false
    return true
  })

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  const sorted = [...filtered].sort((a, b) => {
    if (!sortField) return 0
    let va = '', vb = ''
    if (sortField === 'name')      { va = a.name;      vb = b.name }
    if (sortField === 'cedula')    { va = a.cedula;    vb = b.cedula }
    if (sortField === 'status')    { va = a.status;    vb = b.status }
    if (sortField === 'area_name') { va = a.area_name; vb = b.area_name }
    if (sortField === 'cargo')     { va = a.cargo;     vb = b.cargo }
    if (sortField === 'sede')      { va = a.sede;      vb = b.sede }
    // fechaIngreso viene como YYYY-MM-DD, así que el orden alfabético ya es cronológico.
    if (sortField === 'fechaIngreso') { va = a.fechaIngreso; vb = b.fechaIngreso }
    const cmp = va.localeCompare(vb, 'es', { sensitivity: 'base' })
    return sortDir === 'asc' ? cmp : -cmp
  })

  const uniqueRoles = [...new Set(users.map(u => u.role).filter(Boolean))]
  const activeCount   = users.filter(u => u.status === 'activo').length
  const inactiveCount = users.filter(u => u.status === 'inactivo').length
  /** Aprobar o rechazar un pre-registro. El servidor es quien decide. */
  const validar = async (u: any, decision: 'aprobar' | 'rechazar', motivo = '') => {
    setValidando(u.id)
    try {
      const res = await fetch(`/api/users/${u.id}/validar`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, motivo }),
      })
      if (!res.ok) { alert((await res.json().catch(() => ({}))).error ?? 'No fue posible validar'); return }
      setRechazando(null); setMotivoRechazo('')
      await loadUsers()
    } finally { setValidando(null) }
  }

  const pendientes = users.filter(u => u.estadoRegistro === 'pendiente')

  const contarSinInduccion = useCallback(() => {
    fetch('/api/induccion').then(r => r.ok ? r.json() : null)
      .then(d => { if (typeof d?.pendientes === 'number') setSinInduccion(d.pendientes) })
      .catch(() => {})
  }, [])

  useEffect(() => { contarSinInduccion() }, [contarSinInduccion, users.length])

  /** Asigna la formación de ingreso. Repetirlo no duplica nada. */
  const asignarInduccion = async (cuerpo: { user_ids?: string[]; todos?: boolean }) => {
    setAsignando(true); setAvisoInduccion(null)
    try {
      const res = await fetch('/api/induccion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setAvisoInduccion(d.error ?? 'No fue posible asignar la inducción'); return }
      setAvisoInduccion(
        d.asignados === 0
          ? 'Todos los seleccionados ya tenían la inducción.'
          : `Inducción asignada a ${d.asignados} trabajador${d.asignados === 1 ? '' : 'es'}` +
            (d.yaTenian ? ` · ${d.yaTenian} ya la tenía${d.yaTenian === 1 ? '' : 'n'}` : ''))
      setSelected(new Set())
      contarSinInduccion()
      setTimeout(() => setAvisoInduccion(null), 6000)
    } finally { setAsignando(false) }
  }

  // Los cargos y las sedes que ya existen: de ahí se escoge, para no inventar
  // variantes del mismo cargo que después rompen perfiles y filtros.
  const cargosExistentes = useMemo(
    () => [...new Set(users.map(u => u.cargo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [users])
  const sedesExistentes = useMemo(
    () => [...new Set(users.map(u => u.sede).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [users])

  const hasFilters    = !!(search || filterStatus || filterArea || filterGroup || filterRole || filterSede || filterCargo || filterMes)

  // ── CRUD ─────────────────────────────────────────────────────────────────
  const closeModal = () => { setShowModal(false); setIsDirty(false); setConfirmClose(false) }
  const tryClose   = () => { if (isDirty) { setConfirmClose(true) } else { closeModal() } }

  const openNew = () => { setEditUser(null); setForm(EMPTY_FORM); setFormErrors({}); setIsDirty(false); setConfirmClose(false); setCargoNuevo(false); setShowModal(true) }

  const openEdit = async (u: AppUser) => {
    setEditUser(u)
    setForm({
      name: u.name, email: u.email || '', correo: u.correo || '', password: '',
      empresa: u.empresa, area_id: u.area_id || '', cargo: u.cargo || '', cedula: u.cedula,
      sede: u.sede || '', fechaIngreso: u.fechaIngreso || '',
      status: u.status, emailManual: true, passwordManual: true, selectedGroups: [],
    })
    setFormErrors({}); setIsDirty(false); setConfirmClose(false); setShowModal(true)
  }

  const validate = () => {
    const e: Record<string, string> = {}
    if (!form.name.trim()) e.name = 'Nombre requerido'
    if (!form.cedula.trim()) e.cedula = 'Cédula requerida'
    if (!form.email.trim()) e.email = 'Correo requerido'
    if (form.correo.trim() && !/\S+@\S+\.\S+/.test(form.correo)) e.correo = 'Correo inválido'
    // Al crear no se pide contraseña: la del trabajador es su propia cédula,
    // que es lo que se le dice cuando se le pasa el enlace de registro.
    // Editando sí se puede escribir otra, y ahí sí debe ser decente.
    if (form.password.trim() && form.password.trim().length < 4) e.password = 'Mínimo 4 caracteres'
    return e
  }

  /**
   * Sede y fecha de ingreso viven en el perfil del trabajador, no en la
   * cuenta, así que van en una segunda llamada. No tumba el guardado: la
   * persona ya quedó creada y esto se puede corregir después en la lista.
   */
  const guardarPerfil = async (userId: string) => {
    if (!form.sede.trim() && !form.fechaIngreso) return
    await fetch('/api/profile', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        centro_trabajo: form.sede.trim() || null,
        fecha_ingreso: form.fechaIngreso || null,
      }),
    }).catch(() => {})
  }

  const handleSubmit = async () => {
    const errs = validate()
    if (Object.keys(errs).length) { setFormErrors(errs); return }
    setSaving(true)
    try {
      const areaText = areas.find(a => a.id === form.area_id)?.name || form.empresa
      if (editUser) {
        const body: any = { id: editUser.id, name: form.name, email: form.email, correo: form.correo.trim() || null, cedula: form.cedula, cargo: form.cargo.trim() || null, area: areaText, active: form.status === 'activo' }
        if (form.password.trim()) body.password = form.password
        const res = await fetch('/api/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        if (!res.ok) { const d = await res.json(); setFormErrors({ name: d.error || 'Error al guardar' }); setSaving(false); return }
        await guardarPerfil(editUser.id)
      } else {
        // La contraseña es la cédula. Es lo que se le dice al trabajador en el
        // enlace de registro, así que no hay nada que escoger aquí.
        const res = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.name, email: form.email, correo: form.correo.trim() || null, password: form.cedula.trim(), cedula: form.cedula, cargo: form.cargo.trim() || null, role: 'worker', area: areaText }) })
        if (!res.ok) { const d = await res.json(); setFormErrors({ email: d.error || 'Error al crear' }); setSaving(false); return }
        const created = await res.json()
        if (created?.id) await guardarPerfil(created.id)
      }
      await loadUsers(); closeModal()
    } catch { setFormErrors({ name: 'Error de conexión' }) }
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch('/api/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
    await loadUsers()
    setDeleteConfirm(null); setSelected(prev => { const n = new Set(prev); n.delete(id); return n })
  }

  const toggleSelect    = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleSelectAll = () => { if (selected.size === sorted.length) setSelected(new Set()); else setSelected(new Set(sorted.map(u => u.id))) }

  const handleBulkDelete = async () => {
    if (!selected.size || !confirm(`¿Retirar ${selected.size} trabajador(es)? Pasarán a Retirados y conservarán su historial. Se pueden reactivar.`)) return
    // Una sola petición para todos: evita dejar la operación a medias.
    setImportando({ hechas: 0, total: selected.size })
    const res = await fetch('/api/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [...selected] }) })
    const r = await res.json().catch(() => ({}))
    setImportando(null)
    if (!res.ok) setExcelError(r.error || 'No fue posible retirar a los trabajadores seleccionados')
    else setImportResumen({ creadas: r.retirados ?? 0, total: selected.size, fallas: [], accion: 'retirados' })
    await loadUsers(); setSelected(new Set())
  }

  const handleRetire = async (u: AppUser) => {
    setRetiring(true)
    await fetch(`/api/users/${u.id}/retire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'retire' }),
    })
    await loadUsers()
    setRetireConfirm(null)
    setRetiring(false)
  }

  const toggleStatus = async (id: string) => {
    const u = users.find(u => u.id === id); if (!u) return
    await fetch('/api/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, active: u.status !== 'activo' }) })
    await loadUsers()
  }

  const handleExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setExcelError(''); setImportResumen(null)

    let rows: FilaImportada[]
    try {
      rows = parseExcel(await file.arrayBuffer())
    } catch {
      setExcelError('No se pudo leer el archivo. ¿Es un Excel válido (.xlsx o .xls)?')
      if (fileRef.current) fileRef.current.value = ''
      return
    }

    if (!rows.length) {
      setExcelError('El archivo no tiene filas con nombre. Revisa que la primera fila sean los títulos de las columnas y descarga la plantilla si tienes dudas.')
      if (fileRef.current) fileRef.current.value = ''
      return
    }

    setImportando({ hechas: 0, total: rows.length })
    let creadas = 0
    let actualizadas = 0
    const fallas: { fila: number; nombre: string; motivo: string }[] = []
    // La cédula identifica a la persona: si ya existe, el Excel completa sus datos
    // en lugar de chocar contra su correo e intentar crearla de nuevo.
    const porCedula = new Map(users.map(u => [u.cedula.trim(), u]))

    for (const [i, row] of rows.entries()) {
      // +2 porque la fila 1 del Excel son los títulos.
      const numeroFila = i + 2
      try {
        if (!row.name || !row.cedula) {
          fallas.push({ fila: numeroFila, nombre: row.name || '(sin nombre)', motivo: 'Falta nombre o cédula' })
          continue
        }

        const existente = porCedula.get(row.cedula.trim())
        if (existente) {
          const cambios: Record<string, any> = { id: existente.id }
          if (row.cargo) cambios.cargo = row.cargo
          if (row.area)  cambios.area = row.area
          const upd = await fetch('/api/users', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
          })
          if (!upd.ok) {
            const b = await upd.json().catch(() => ({}))
            fallas.push({ fila: numeroFila, nombre: row.name, motivo: b.error || 'No se pudo actualizar' })
            continue
          }
          if (row.sede || row.fechaIngreso) {
            await fetch('/api/profile', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                user_id: existente.id,
                ...(row.sede ? { centro_trabajo: row.sede } : {}),
                ...(row.fechaIngreso ? { fecha_ingreso: row.fechaIngreso } : {}),
              }),
            })
          }
          actualizadas++
          continue
        }

        const res = await fetch('/api/users', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: row.name,
            // El usuario es el documento; el correo del Excel queda como contacto.
            email: row.cedula,
            correo: row.email || null,
            password: row.clave || row.cedula,
            cedula: row.cedula,
            role: 'worker',
            area: row.area,
            cargo: row.cargo,
          }),
        })

        const creado = await res.json().catch(() => null)
        if (!res.ok) {
          fallas.push({ fila: numeroFila, nombre: row.name, motivo: creado?.error || `Error ${res.status}` })
          continue
        }
        creadas++

        // Sede y fecha de ingreso viven en el perfil del trabajador, no en la
        // cuenta, así que van en una segunda llamada y solo si el Excel las trae.
        if ((row.sede || row.fechaIngreso) && creado?.id) {
          const perfil = await fetch('/api/profile', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: creado.id,
              ...(row.sede ? { centro_trabajo: row.sede } : {}),
              ...(row.fechaIngreso ? { fecha_ingreso: row.fechaIngreso } : {}),
            }),
          })
          if (!perfil.ok) {
            fallas.push({ fila: numeroFila, nombre: row.name, motivo: 'Se creó, pero no se pudo guardar la sede o la fecha de ingreso' })
          }
        }
      } catch (err: any) {
        fallas.push({ fila: numeroFila, nombre: row.name || '(sin nombre)', motivo: err?.message || 'Error de conexión' })
      } finally {
        setImportando({ hechas: i + 1, total: rows.length })
      }
    }

    await loadUsers()
    setImportando(null)
    setImportResumen({ creadas, actualizadas, total: rows.length, fallas, accion: 'importados' })
    if (fileRef.current) fileRef.current.value = ''
  }

  const toggleGroup = (gid: string) => setForm(f => ({ ...f, selectedGroups: f.selectedGroups.includes(gid) ? f.selectedGroups.filter(x => x !== gid) : [...f.selectedGroups, gid] }))

  const autoSaveArea = async (userId: string, areaName: string) => {
    setCellSaving(userId)
    await fetch('/api/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: userId, area: areaName }) })
    await loadUsers(); setCellSaving(null)
  }

  /** Cargo vive en users; sede y fecha de ingreso en worker_profiles. */
  const autoSaveCargo = async (userId: string, cargo: string) => {
    setCellSaving(userId)
    await fetch('/api/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: userId, cargo: cargo || null }) })
    await loadUsers(); setCellSaving(null)
  }

  const autoSavePerfil = async (userId: string, patch: Record<string, any>) => {
    setCellSaving(userId)
    const res = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: userId, ...patch }) })
    if (!res.ok) alert((await res.json()).error || 'No fue posible guardar')
    await loadUsers(); setCellSaving(null)
  }

  /**
   * Guarda las correcciones rápidas. El nombre y el cargo viven en `users`; los
   * nombres y apellidos por separado, en la ficha. Se manda solo lo que cambió.
   */
  const aplicarCorrecciones = async (
    cambios: { id: string; name: string; cargo: string | null; nombres: string | null; apellidos: string | null }[],
  ) => {
    setImportando({ hechas: 0, total: cambios.length })
    const fallas: { fila: number; nombre: string; motivo: string }[] = []
    let hechas = 0

    for (const [i, c] of cambios.entries()) {
      const antes = users.find(u => u.id === c.id)
      try {
        const r = await fetch('/api/users', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: c.id, name: c.name, cargo: c.cargo }),
        })
        if (!r.ok) throw new Error((await r.json()).error || 'No fue posible guardar')

        // La ficha solo se toca si la persona ya la tenía diligenciada.
        if (antes?.nombres || antes?.apellidos) {
          await fetch('/api/profile', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: c.id, nombres: c.nombres, apellidos: c.apellidos }),
          })
        }
        hechas++
      } catch (e: any) {
        fallas.push({ fila: i + 1, nombre: antes?.name ?? c.name, motivo: e.message })
      }
      setImportando({ hechas: i + 1, total: cambios.length })
    }

    await loadUsers()
    setImportando(null)
    setCorrigiendo(false)
    setSelected(new Set())
    setImportResumen({ creadas: hechas, total: cambios.length, fallas, accion: 'corregidos' })
  }

    /** Intercambia nombres y apellidos de una persona, sin pasar por la corrección masiva. */
const voltear = async (u: any) => {
    const p = proponer({ name: u.name, cargo: u.cargo || null, nombres: u.nombres || null, apellidos: u.apellidos || null }, ['intercambiar'])
    if (p.name === u.name) return
    await aplicarCorrecciones([{ id: u.id, name: p.name, cargo: p.cargo ?? null, nombres: p.nombres ?? null, apellidos: p.apellidos ?? null }])
  }

  const autoSaveGroups = async (userId: string, groupIds: string[]) => {
    setCellSaving(userId)
    await fetch(`/api/users/${userId}/groups`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group_ids: groupIds }) })
    await loadUsers(); setCellSaving(null)
  }

  // TH, SortIcon y EtiquetaColumna viven fuera del componente: ver la nota allí.
  // No se envuelven en un ayudante local porque ese ayudante volvería a cambiar
  // de identidad en cada render y el buscador perdería el foco otra vez.
  const ordenar = { sortField, sortDir, onSort: handleSort }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="p-6">

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--primary-dim)', border: '1px solid var(--primary-border)' }}>
            <Users size={20} style={{ color: 'var(--primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Trabajadores</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{users.length} registrados</span>
              {activeCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                  style={{ background: 'rgba(16,185,129,0.1)', color: '#6EE7B7', border: '1px solid rgba(16,185,129,0.2)' }}>
                  {activeCount} activos
                </span>
              )}
              {inactiveCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                  style={{ background: 'rgba(239,68,68,0.08)', color: '#FCA5A5', border: '1px solid rgba(239,68,68,0.2)' }}>
                  {inactiveCount} inactivos
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasFilters && (
            <button onClick={() => { setSearch(''); setFilterStatus(''); setFilterArea(''); setFilterGroup(''); setFilterRole(''); setFilterSede(''); setFilterCargo(''); setFilterMes(''); setSortField('name'); setSortDir('asc') }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs transition-all"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <X size={11} /> Limpiar filtros
            </button>
          )}
          {columnas.acomodado && (
            <button onClick={columnas.restablecer}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs transition-all"
              title="Devolver las columnas a su ancho original"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
              <Columns3 size={11} /> Restablecer columnas
            </button>
          )}
          <button onClick={() => setMostrarQr(true)} className="terra-btn-outline"
            style={{ padding: '8px 14px', fontSize: 12 }}
            title="Enlace y QR para que los trabajadores se registren solos">
            <QrCode size={13} /> Enlace de registro
          </button>
          <button onClick={downloadTemplate} className="terra-btn-outline" style={{ padding: '8px 14px', fontSize: 12 }}>
            <Download size={13} /> Plantilla
          </button>
          {puede('personal.crear') && <label className={`terra-btn-outline ${importando ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
            style={{ padding: '8px 14px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            {importando
              ? <><Loader2 size={13} className="animate-spin" /> Importando {importando.hechas} de {importando.total}…</>
              : <><FileSpreadsheet size={13} /> Importar Excel</>}
            <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleExcel} className="hidden" disabled={!!importando} />
          </label>}
          {puede('personal.crear') && <button onClick={openNew} className="terra-btn" style={{ padding: '8px 16px', fontSize: 13 }}>
            <UserPlus size={14} /> Nuevo
          </button>}
        </div>
      </div>

      {excelError && (
        <div className="flex items-center gap-2 mb-4 p-3 rounded-xl text-sm"
          style={{ background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,0.25)', color: '#FCA5A5' }}>
          <AlertCircle size={14} /> {excelError}
          <button onClick={() => setExcelError('')} className="ml-auto"><X size={13} /></button>
        </div>
      )}

      {importando && (
        <div className="mb-4 p-3 rounded-xl" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <div className="flex items-center gap-2 text-sm mb-2" style={{ color: 'var(--text)' }}>
            <Loader2 size={14} className="animate-spin" style={{ color: 'var(--primary)' }} />
            Procesando… {importando.hechas} de {importando.total}
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
            <div className="h-full transition-all"
              style={{ width: `${Math.round((importando.hechas / importando.total) * 100)}%`, background: 'var(--primary)' }} />
          </div>
        </div>
      )}

      {importResumen && (
        <div className="mb-4 p-3 rounded-xl text-sm"
          style={{
            background: importResumen.fallas.length ? 'rgba(245,158,11,0.08)' : 'rgba(16,185,129,0.08)',
            border: `1px solid ${importResumen.fallas.length ? 'rgba(245,158,11,0.3)' : 'rgba(16,185,129,0.3)'}`,
          }}>
          <div className="flex items-center gap-2 font-semibold"
            style={{ color: importResumen.fallas.length ? '#F59E0B' : '#10B981' }}>
            {importResumen.fallas.length ? <AlertCircle size={14} /> : <CheckCircle size={14} />}
            {importResumen.accion === 'retirados'
              ? `${importResumen.creadas} trabajador(es) enviados a Retirados`
              : importResumen.accion === 'corregidos'
              ? `${importResumen.creadas} de ${importResumen.total} corregidos`
              : `${importResumen.creadas} creados${importResumen.actualizadas ? `, ${importResumen.actualizadas} actualizados` : ''} de ${importResumen.total} filas`}
            <button onClick={() => setImportResumen(null)} className="ml-auto"><X size={13} /></button>
          </div>
          {importResumen.fallas.length > 0 && (
            <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
              {importResumen.fallas.map((f, i) => (
                <div key={i} className="text-xs flex gap-2" style={{ color: 'var(--text-dim)' }}>
                  <span className="font-mono flex-shrink-0" style={{ color: 'var(--text-faint)' }}>Fila {f.fila}</span>
                  <span className="font-semibold flex-shrink-0">{f.nombre}</span>
                  <span>— {f.motivo}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Filtros, todos juntos arriba ───────────────────────────────
          Antes vivían dentro del título de cada columna. Eso cargaba el
          encabezado, partía los títulos en dos renglones y dejaba el filtro
          inservible al angostar una columna. Arriba se leen de una pasada y
          las columnas quedan solo con su ordenador. */}
      <div className="terra-card mb-4 px-3 py-2.5 flex flex-wrap items-center gap-2">
        <div className="relative flex-1" style={{ minWidth: 240 }}>
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-faint)' }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, cédula, cargo o correo…"
            className="w-full text-xs rounded-lg pl-8 pr-8 py-2 outline-none transition-colors"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}
            onFocus={e => e.currentTarget.style.borderColor = 'var(--primary-border)'}
            onBlur={e => e.currentTarget.style.borderColor = 'var(--border)'}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-faint)' }}><X size={12} /></button>
          )}
        </div>

        <FiltroBarra
          value={filterCargo} onChange={setFilterCargo} placeholder="Todos los cargos" icono={Briefcase}
          options={[
            ...[...new Set(users.map(u => u.cargo).filter(Boolean))]
              .sort((a, b) => a.localeCompare(b, 'es')).map(c => ({ value: c, label: c })),
            { value: '__sin__', label: 'Sin cargo' },
          ]}
        />
        <FiltroBarra
          value={filterArea} onChange={setFilterArea} placeholder="Todas las áreas" icono={Layers}
          options={areas.map(a => ({ value: a.id, label: a.name }))}
        />
        <FiltroBarra
          value={filterSede} onChange={setFilterSede} placeholder="Todas las sedes" icono={Building2}
          options={[
            ...[...new Set(users.map(u => u.sede).filter(Boolean))]
              .sort((a, b) => a.localeCompare(b, 'es')).map(s => ({ value: s, label: s })),
            { value: '__sin__', label: 'Sin sede' },
          ]}
        />
        <FiltroBarra
          value={filterGroup} onChange={setFilterGroup} placeholder="Todos los grupos" icono={Tag}
          options={groups.map(g => ({ value: g.id, label: g.name }))}
        />
        <FiltroBarra
          value={filterMes} onChange={setFilterMes} placeholder="Cualquier ingreso" icono={CalendarDays}
          options={[
            ...[...new Set(users.map(u => u.fechaIngreso).filter(Boolean).map(f => f.slice(0, 7)))]
              .sort().reverse().map(m => ({ value: m, label: nombreDelMes(m) })),
            { value: '__sin__', label: 'Sin fecha' },
          ]}
        />
        <FiltroBarra
          value={filterStatus} onChange={setFilterStatus} placeholder="Todos los estados" icono={UserCheck}
          options={[
            { value: 'activo', label: 'Activo' },
            { value: 'pendiente', label: 'Pendiente de validación' },
            { value: 'rechazado', label: 'Rechazado' },
            { value: 'inactivo', label: 'Inactivo' },
          ]}
        />

        <span className="text-[11px] ml-auto" style={{ color: 'var(--text-faint)' }}>
          {sorted.length === users.length
            ? `${users.length} trabajadores`
            : `${sorted.length} de ${users.length} trabajadores`}
        </span>
      </div>

      {corrigiendo && (
        <CorreccionRapida
          personas={sorted.filter(u => selected.has(u.id)).map(u => ({
            id: u.id, name: u.name, cedula: u.cedula,
            cargo: u.cargo || null, nombres: u.nombres || null, apellidos: u.apellidos || null,
          }))}
          onCerrar={() => setCorrigiendo(false)}
          onAplicar={aplicarCorrecciones}
        />
      )}

      {/* Bulk actions */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-3 mb-4 px-4 py-2.5 rounded-xl"
            style={{ background: 'var(--primary-dim)', border: '1px solid var(--primary-border)' }}>
            <span className="text-sm font-semibold" style={{ color: 'var(--primary)' }}>
              {selected.size} seleccionado{selected.size !== 1 ? 's' : ''}
            </span>
            <button onClick={() => setCorrigiendo(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ml-auto"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
              <Wand2 size={12} /> Corrección rápida
            </button>
            <button onClick={() => asignarInduccion({ user_ids: [...selected] })} disabled={asignando}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: 'rgba(16,185,129,0.14)', color: '#10B981', border: '1px solid rgba(16,185,129,0.25)' }}>
              <GraduationCap size={12} /> {asignando ? 'Asignando…' : 'Asignar inducción'}
            </button>
            {puede('personal.retirar') && <button onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: 'var(--red-dim)', color: '#FCA5A5', border: '1px solid rgba(239,68,68,0.2)' }}>
              <Trash2 size={12} /> Retirar seleccionados
            </button>}
            <button onClick={() => setSelected(new Set())} style={{ color: 'var(--text-dim)' }}><X size={15} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lo primero que hay que atender al entrar: quién está esperando. */}
      {pendientes.length > 0 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 mb-4 p-3.5 rounded-xl flex-wrap"
          style={{ background: 'rgba(245,158,11,0.09)', border: '1px solid rgba(245,158,11,0.35)' }}>
          <UserCheck size={17} style={{ color: '#F59E0B' }} className="flex-shrink-0" />
          <div className="flex-1 min-w-[220px]">
            <p className="text-sm font-bold" style={{ color: '#F59E0B' }}>
              {pendientes.length === 1
                ? 'Hay 1 registro esperando tu validación'
                : `Hay ${pendientes.length} registros esperando tu validación`}
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              {pendientes.slice(0, 3).map(u => u.name).join(' · ')}
              {pendientes.length > 3 && ` y ${pendientes.length - 3} más`}
            </p>
          </div>
          <button onClick={() => { setFilterStatus('pendiente'); setSearch('') }}
            className="text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap"
            style={{ background: '#F59E0B', color: '#0B1829' }}>
            Revisarlos
          </button>
        </motion.div>
      )}

      {/* Quien ya estaba antes de la automatización no la recibió: se asigna de un clic. */}
      {sinInduccion > 0 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 mb-4 p-3.5 rounded-xl flex-wrap"
          style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)' }}>
          <GraduationCap size={17} style={{ color: '#10B981' }} className="flex-shrink-0" />
          <div className="flex-1 min-w-[240px]">
            <p className="text-sm font-bold" style={{ color: '#10B981' }}>
              {sinInduccion === 1
                ? 'Hay 1 trabajador sin la inducción asignada'
                : `Hay ${sinInduccion} trabajadores sin la inducción asignada`}
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              Los que ingresen desde ahora la reciben solos. Estos entraron antes.
            </p>
          </div>
          <button onClick={() => asignarInduccion({ todos: true })} disabled={asignando}
            className="text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap"
            style={{ background: '#10B981', color: '#fff' }}>
            {asignando ? 'Asignando…' : 'Asignar a todos'}
          </button>
        </motion.div>
      )}

      {avisoInduccion && (
        <div className="mb-4 p-3 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text)' }}>
          {avisoInduccion}
        </div>
      )}

      {mostrarQr && <QrPreRegistro onClose={() => setMostrarQr(false)} />}

      {/* Rechazar un pre-registro */}
      {rechazando && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }} >
          <div onClick={e => e.stopPropagation()} className="terra-card w-full max-w-md p-5">
            <p className="text-base font-black" style={{ color: 'var(--text)' }}>
              Rechazar el registro de {rechazando.name}
            </p>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              No podrá entrar a la plataforma. El registro no se borra: queda guardado con el
              motivo para que puedas revisarlo o corregirlo después.
            </p>
            <textarea rows={3} value={motivoRechazo} onChange={e => setMotivoRechazo(e.target.value)}
              placeholder="Motivo (opcional). Ej: la cédula no coincide con el documento."
              className="w-full mt-3 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-sm resize-none"
              style={{ color: 'var(--text)' }} />
            <div className="flex gap-2 justify-end mt-3">
              <button onClick={() => { setRechazando(null); setMotivoRechazo('') }}
                className="text-xs font-bold px-4 py-2.5 rounded-xl"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                Cancelar
              </button>
              <button onClick={() => validar(rechazando, 'rechazar', motivoRechazo)}
                disabled={validando === rechazando.id}
                className="text-xs font-bold px-4 py-2.5 rounded-xl"
                style={{ background: '#EF4444', color: '#fff' }}>
                {validando === rechazando.id ? 'Rechazando…' : 'Sí, rechazar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {users.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="flex flex-col items-center justify-center py-24 text-center terra-card">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <Users size={28} style={{ color: 'var(--text-faint)' }} />
          </div>
          <p className="font-semibold mb-1" style={{ color: 'var(--text)' }}>Sin trabajadores registrados</p>
          <p className="text-sm mb-5" style={{ color: 'var(--text-dim)' }}>Agrega el primero manualmente o importa desde Excel</p>
          {puede('personal.crear') && <button onClick={openNew} className="terra-btn"><UserPlus size={14} /> Agregar trabajador</button>}
        </motion.div>
      ) : (
        <>
          {/* ── Desktop table ─────────────────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            ref={columnas.contenedor}
            className="terra-card hidden md:block"
            style={{ borderRadius: 16, overflow: 'visible' }}>
            {/* tableLayout: 'fixed' hace que los anchos de <colgroup> manden de
                verdad. Con el diseño automático el contenido los ignoraba —los
                filtros del encabezado, los chips de grupos y los botones de
                acciones— y la tabla crecía a 1680 px dentro de un contenedor de
                971: se salía de la tarjeta en lugar de ajustarse. Fijo, el
                encabezado y las filas comparten exactamente las mismas columnas
                a cualquier resolución, y lo que no cabe se recorta. */}
            <table className="w-full" style={{ borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <colgroup>
                {/* Todo en porcentaje y sumando 100: mezclar píxeles con
                    porcentajes dejaba a Correo con 15 px, porque el porcentaje
                    se calcula sobre el ancho total y no sobre lo que sobra.
                    Los anchos los maneja el acomodador de columnas. */}
                {columnas.anchos.map((a, i) => (
                  <col key={COLUMNAS_PERSONAS[i].id} style={{ width: `${a}%` }} />
                ))}
              </colgroup>

              {/* ── Table header with embedded filters ───────────────── */}
              <thead className="tabla-encabezado">
                <tr>
                  {/* Checkbox */}
                  <th className="px-4 py-3 align-middle text-center"
                    style={{ position: 'relative' }}>
                    <input type="checkbox"
                      checked={selected.size === sorted.length && sorted.length > 0}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded accent-blue-500" />
                    <ManijaColumna onArrastrar={e => columnas.empezarArrastre(0, e)} onRestablecer={columnas.restablecer} />
                  </th>

                  {/* Trabajador + search */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(1, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="name" {...ordenar}>Trabajador</EtiquetaColumna>
                  </TH>

                  {/* Cédula */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(2, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="cedula" {...ordenar}>Cédula</EtiquetaColumna>
                  </TH>

                  {/* Cargo */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(3, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="cargo" {...ordenar}>Cargo</EtiquetaColumna>
                  </TH>

                  {/* Área */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(4, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="area_name" {...ordenar}>Área</EtiquetaColumna>
                  </TH>

                  {/* Sede */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(5, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="sede" {...ordenar}>Sede</EtiquetaColumna>
                  </TH>

                  {/* Grupos */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(6, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna {...ordenar}>Grupos</EtiquetaColumna>
                  </TH>

                  {/* Fecha de ingreso */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(7, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="fechaIngreso" {...ordenar}>Fecha de ingreso</EtiquetaColumna>
                  </TH>

                  {/* Estado */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(8, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna field="status" {...ordenar}>Estado</EtiquetaColumna>
                  </TH>

                  {/* Correo */}
                  <TH manija={<ManijaColumna onArrastrar={e => columnas.empezarArrastre(9, e)} onRestablecer={columnas.restablecer} />}>
                    <EtiquetaColumna {...ordenar}>Correo</EtiquetaColumna>
                  </TH>

                  {/* Acciones */}
                  <th className="px-4 py-3 text-center align-middle">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--text-dim)' }}>Acciones</span>
                  </th>
                </tr>
              </thead>

              {/* ── Rows ─────────────────────────────────────────────── */}
              <tbody>
                <AnimatePresence>
                  {sorted.map((u, i) => (
                    <motion.tr key={u.id}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }} transition={{ delay: Math.min(i * 0.012, 0.2) }}
                      className="group transition-colors"
                      style={{ borderBottom: '1px solid var(--border)' }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>

                      {/* Checkbox */}
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggleSelect(u.id)}
                          className="w-4 h-4 rounded accent-blue-500" />
                      </td>

                      {/* Trabajador: avatar + nombre */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {u.photo_url
                            ? <img src={u.photo_url} alt={u.name} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                            : <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0" style={{ background: colorForUser(u.id) }}>{getInitials(u.name)}</div>
                          }
                          {/* El nombre abre su hoja de vida, que es donde se ve
                              qué formación tiene asignada y en qué va. Antes
                              solo se llegaba por un icono que aparecía al pasar
                              el mouse, así que nadie sabía que existía. */}
                          <button onClick={() => router.push(`/dashboard/users/${u.id}`)}
                            className="text-sm font-semibold truncate text-left hover:underline"
                            style={{ color: 'var(--text)' }}
                            title={`Ver la hoja de vida de ${u.name}`}>
                            {u.name}
                          </button>
                          {/* Intercambia nombres y apellidos cuando la base los cargó al revés. */}
                          <button onClick={() => voltear(u)} disabled={!!importando}
                            className="p-1 rounded-md flex-shrink-0 hover:bg-white/10 disabled:opacity-50"
                            style={{ color: 'var(--text-faint)' }}
                            title="Intercambiar nombres y apellidos">
                            <ArrowRightLeft size={13} />
                          </button>
                        </div>
                      </td>

                      {/* Cédula */}
                      <td className="px-4 py-3">
                        <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                          {u.cedula || '—'}
                        </span>
                      </td>

                      {/* Cargo — editable por superadmin */}
                      <td className="px-4 py-3">
                        {isSuperadmin ? (
                          <CeldaEditable
                            valor={u.cargo}
                            onGuardar={v => autoSaveCargo(u.id, v)}
                            deshabilitado={cellSaving === u.id}
                            placeholder="—"
                            className="w-full text-[12px] rounded-lg px-2 py-1 bg-transparent outline-none border border-transparent transition-colors hover:border-[var(--border)] focus:border-[var(--primary-border)] focus:bg-[var(--bg-card)]"
                            style={{ color: u.cargo ? 'var(--text-dim)' : 'var(--text-faint)' }}
                          />
                        ) : (
                          <span className="text-[12px] truncate block" style={{ color: u.cargo ? 'var(--text-dim)' : 'var(--text-faint)' }} title={u.cargo || undefined}>
                            {u.cargo || '—'}
                          </span>
                        )}
                      </td>

                      {/* Área — compact inline select */}
                      <td className="px-4 py-3">
                        <div className="relative inline-flex items-center w-full">
                          <select
                            value={areas.find(a => a.name === u.area_name)?.id || ''}
                            onChange={e => { const a = areas.find(x => x.id === e.target.value); autoSaveArea(u.id, a?.name || '') }}
                            disabled={cellSaving === u.id}
                            className="w-full text-[11px] font-medium rounded-lg pl-2.5 pr-6 py-1.5 transition-all appearance-none cursor-pointer"
                            style={{
                              background: u.area_name ? 'var(--primary-dim)' : 'var(--bg-card)',
                              border: `1px solid ${u.area_name ? 'var(--primary-border)' : 'var(--border)'}`,
                              color: u.area_name ? 'var(--primary)' : 'var(--text-faint)',
                            }}>
                            <option value="">Sin área</option>
                            {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                          </select>
                          <ChevronDown size={10} className="absolute right-2 pointer-events-none"
                            style={{ color: u.area_name ? 'var(--primary)' : 'var(--text-faint)' }} />
                        </div>
                      </td>

                      {/* Sede — centro de trabajo del perfil, editable por superadmin */}
                      <td className="px-4 py-3">
                        {isSuperadmin ? (
                          <CeldaEditable
                            valor={u.sede}
                            onGuardar={v => autoSavePerfil(u.id, { centro_trabajo: v || null })}
                            deshabilitado={cellSaving === u.id}
                            placeholder="—"
                            className="w-full text-[12px] rounded-lg px-2 py-1 bg-transparent outline-none border border-transparent transition-colors hover:border-[var(--border)] focus:border-[var(--primary-border)] focus:bg-[var(--bg-card)]"
                            style={{ color: u.sede ? 'var(--text-dim)' : 'var(--text-faint)' }}
                          />
                        ) : (
                          <span className="text-[12px] truncate block" style={{ color: u.sede ? 'var(--text-dim)' : 'var(--text-faint)' }} title={u.sede || undefined}>
                            {u.sede || '—'}
                          </span>
                        )}
                      </td>

                      {/* Grupos */}
                      <td className="px-4 py-3" style={{ overflow: 'visible', position: 'relative' }}>
                        <GroupsCell
                          u={u} groups={groups}
                          cellSaving={cellSaving} groupPopover={groupPopover}
                          setGroupPopover={setGroupPopover} autoSaveGroups={autoSaveGroups}
                        />
                      </td>

                      {/* Fecha de ingreso — editable por superadmin */}
                      <td className="px-4 py-3">
                        {isSuperadmin ? (
                          <CeldaEditable
                            tipo="date"
                            valor={u.fechaIngreso}
                            onGuardar={v => autoSavePerfil(u.id, { fecha_ingreso: fechaRazonable(v) })}
                            deshabilitado={cellSaving === u.id}
                            className="w-full text-[12px] tabular-nums rounded-lg px-2 py-1 bg-transparent outline-none border border-transparent transition-colors hover:border-[var(--border)] focus:border-[var(--primary-border)] focus:bg-[var(--bg-card)]"
                            style={{ color: u.fechaIngreso ? 'var(--text-dim)' : 'var(--text-faint)' }}
                          />
                        ) : (
                          <span className="text-[12px] tabular-nums" style={{ color: u.fechaIngreso ? 'var(--text-dim)' : 'var(--text-faint)' }}>
                            {u.fechaIngreso ? fmtFechaIngreso(u.fechaIngreso) : '—'}
                          </span>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="px-4 py-3">
                        <InsigniaEstado estado={u.status} />
                      </td>

                      {/* Correo */}
                      <td className="px-4 py-3">
                        <span className="text-[12px] truncate block" style={{ color: 'var(--text-faint)', maxWidth: 220 }}>
                          {u.correo || '—'}
                        </span>
                      </td>

                      {/* Acciones inline */}
                      <td className="px-4 py-3">
                        {/* Un pre-registro se revisa antes que nada: sus botones
                            se ven siempre, no solo al pasar el ratón. */}
                        {u.estadoRegistro === 'pendiente' && (
                          <div className="flex items-center justify-center gap-1 mb-1">
                            <button onClick={() => validar(u, 'aprobar')} disabled={validando === u.id}
                              title="Aprobar este registro"
                              className="w-7 h-7 rounded-lg flex items-center justify-center"
                              style={{ background: 'rgba(16,185,129,0.14)', color: '#10B981' }}>
                              <Check size={14} />
                            </button>
                            <button onClick={() => setRechazando(u)} disabled={validando === u.id}
                              title="Rechazar este registro"
                              className="w-7 h-7 rounded-lg flex items-center justify-center"
                              style={{ border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444' }}>
                              <X size={14} />
                            </button>
                          </div>
                        )}
                        <div className="flex items-center justify-center gap-0.5">
                          <button onClick={() => router.push(`/dashboard/users/${u.id}`)}
                            title="Ver hoja de vida: su formación, certificados y datos"
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-faint)' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-card)'; e.currentTarget.style.color = 'var(--primary)' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-faint)' }}>
                            <Eye size={14} />
                          </button>
                          {puede('personal.editar') && <button onClick={() => openEdit(u)}
                            title="Editar datos"
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-faint)' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-card)'; e.currentTarget.style.color = 'var(--primary)' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-faint)' }}>
                            <Edit2 size={14} />
                          </button>}
                          {puede('personal.editar') && <button onClick={() => toggleStatus(u.id)}
                            title={u.status === 'activo' ? 'Desactivar' : 'Activar'}
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-faint)' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-card)'; e.currentTarget.style.color = u.status === 'activo' ? '#FCA5A5' : '#6EE7B7' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-faint)' }}>
                            <CheckCircle size={14} />
                          </button>}
                          {puede('personal.retirar') && <button onClick={() => setRetireConfirm(u)}
                            title="Retirar trabajador"
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-faint)' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(245,158,11,0.1)'; e.currentTarget.style.color = '#F59E0B' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-faint)' }}>
                            <UserX size={14} />
                          </button>}
                          {puede('personal.retirar') && <button onClick={() => setDeleteConfirm(u.id)}
                            title="Retirar"
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-faint)' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; e.currentTarget.style.color = '#FCA5A5' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-faint)' }}>
                            <Trash2 size={14} />
                          </button>}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>

            {sorted.length === 0 && users.length > 0 && (
              <div className="py-16 text-center">
                <Search size={24} className="mx-auto mb-3 opacity-20" style={{ color: 'var(--text-faint)' }} />
                <p className="text-sm font-medium mb-1" style={{ color: 'var(--text-dim)' }}>Sin resultados</p>
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Ajusta los filtros o el término de búsqueda</p>
              </div>
            )}

            {/* Footer with count */}
            {sorted.length > 0 && (
              <div className="px-4 py-3 flex items-center justify-between"
                style={{ borderTop: '1px solid var(--border)' }}>
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
                  {sorted.length === users.length
                    ? `${users.length} trabajadores`
                    : `${sorted.length} de ${users.length} trabajadores`}
                </span>
                {selected.size > 0 && (
                  <span className="text-xs font-medium" style={{ color: 'var(--primary)' }}>
                    {selected.size} seleccionado{selected.size !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            )}
          </motion.div>

          {/* ── Mobile cards ─────────────────────────────────────────── */}
          <div className="md:hidden space-y-2">
            {/* Mobile search */}
            <div className="relative mb-3">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
              <input type="text" value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Buscar trabajador..."
                className="terra-input pl-9 py-2 text-sm" />
              {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }}><X size={13} /></button>}
            </div>
            <AnimatePresence>
              {sorted.map(u => (
                <motion.div key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="terra-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {u.photo_url
                        ? <img src={u.photo_url} alt={u.name} className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
                        : <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0" style={{ background: colorForUser(u.id) }}>{getInitials(u.name)}</div>
                      }
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>{u.name}</div>
                        <div className="text-[11px] mt-0.5 font-mono" style={{ color: 'var(--text-faint)' }}>CC: {u.cedula || '—'}</div>
                        {u.area_name && (
                          <div className="text-[11px] flex items-center gap-1 mt-0.5" style={{ color: 'var(--text-dim)' }}>
                            <Layers size={10} style={{ color: 'var(--primary)' }} />{u.area_name}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                      style={u.status === 'activo'
                        ? { background: 'rgba(16,185,129,0.1)', color: '#6EE7B7', border: '1px solid rgba(16,185,129,0.2)' }
                        : { background: 'rgba(239,68,68,0.08)', color: '#FCA5A5', border: '1px solid rgba(239,68,68,0.2)' }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: u.status === 'activo' ? '#10B981' : '#EF4444' }} />
                      {ETIQUETA_ESTADO[u.status] ?? 'Inactivo'}
                    </span>
                  </div>
                  <div className="flex gap-2 mt-3 flex-wrap">
                    <button onClick={() => router.push(`/dashboard/users/${u.id}`)}
                      className="terra-btn flex-1 text-xs py-2 justify-center"><BookOpen size={12} /> Hoja de vida</button>
                    {puede('personal.editar') && <button onClick={() => openEdit(u)} className="terra-btn-outline flex-1 text-xs py-2 justify-center"><Edit2 size={12} /> Editar</button>}
                    {puede('personal.editar') && <button onClick={() => toggleStatus(u.id)} className="terra-btn-outline flex-1 text-xs py-2 justify-center"><CheckCircle size={12} /> {u.status === 'activo' ? 'Desactivar' : 'Activar'}</button>}
                    {puede('personal.retirar') && <button onClick={() => setDeleteConfirm(u.id)} className="px-3 py-2 rounded-lg text-xs" style={{ background: 'var(--red-dim)', color: '#FCA5A5' }}>
                      <Trash2 size={12} />
                    </button>}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </>
      )}

      {/* Close popovers on outside click */}
      {groupPopover && <div className="fixed inset-0 z-40" onClick={() => setGroupPopover(null)} />}

      {/* ── Add/Edit Modal ──────────────────────────────────────────── */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-lg rounded-2xl overflow-hidden"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>

              {confirmClose && (
                <div className="absolute inset-0 flex items-center justify-center z-10 rounded-2xl"
                  style={{ background: 'rgba(0,0,0,0.75)' }}>
                  <div className="mx-6 p-5 rounded-xl text-center"
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
                    <p className="font-bold mb-1" style={{ color: 'var(--text)' }}>Tienes cambios sin guardar</p>
                    <p className="text-sm mb-4" style={{ color: 'var(--text-dim)' }}>¿Deseas salir sin guardar?</p>
                    <div className="flex gap-2">
                      <button onClick={() => setConfirmClose(false)} className="terra-btn-outline flex-1 py-2 text-sm">Continuar editando</button>
                      <button onClick={closeModal} className="flex-1 py-2 text-sm font-semibold rounded-lg" style={{ background: '#EF4444', color: '#fff' }}>Salir sin guardar</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ background: 'var(--primary-dim)', border: '1px solid var(--primary-border)' }}>
                    <UserPlus size={15} style={{ color: 'var(--primary)' }} />
                  </div>
                  <h2 className="font-bold" style={{ color: 'var(--text)' }}>{editUser ? 'Editar Trabajador' : 'Nuevo Trabajador'}</h2>
                </div>
                <button onClick={tryClose} style={{ color: 'var(--text-dim)' }}><X size={18} /></button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto" style={{ maxHeight: 'calc(90vh - 140px)' }} onChange={() => setIsDirty(true)}>
                {([
                  { key: 'name',   label: 'Nombre completo *',                      placeholder: 'JUAN CARLOS PEREZ GOMEZ',   mono: false, type: 'text'  },
                  { key: 'cedula', label: 'Cédula *',                                  placeholder: '1052392965',           mono: true,  type: 'text'  },
                  { key: 'email',  label: 'Usuario * (con esto entra a la plataforma)', placeholder: '1052392965', mono: true,  type: 'text'  },
                  { key: 'correo', label: 'Correo electrónico (dato de contacto)',   placeholder: 'juan.perez@empresa.com',      mono: false, type: 'email' },
                ] as const).map(({ key, label, placeholder, mono, type }) => (
                  <div key={key}>
                    <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>{label}</label>
                    <input type={type} value={(form as any)[key]}
                      onChange={e => {
                        const val = key === 'cedula' ? e.target.value.replace(/\D/g, '') : e.target.value
                        if (key === 'name') { setForm(f => ({ ...f, name: val.toUpperCase() })) }
                        else if (key === 'cedula') { setForm(f => ({ ...f, cedula: val, ...(f.passwordManual ? {} : { password: val }), ...(f.emailManual ? {} : { email: val }) })) }
                        else if (key === 'email') { setForm(f => ({ ...f, email: e.target.value, emailManual: true })) }
                        else { setForm(f => ({ ...f, [key]: val })) }
                      }}
                      placeholder={placeholder} inputMode={key === 'cedula' ? 'numeric' : undefined}
                      className={`terra-input ${mono ? 'font-mono' : ''}`}
                      style={(formErrors as any)[key] ? { borderColor: 'rgba(239,68,68,0.5)' } : {}}
                    />
                    {(formErrors as any)[key] && <p className="text-xs mt-1" style={{ color: '#FCA5A5' }}>{(formErrors as any)[key]}</p>}
                  </div>
                ))}

                {/* El cargo se escoge de los que ya existen, no se escribe: así
                    no conviven "OPERARIO DE CAMPO" y "Auxiliar de campo" como
                    si fueran cosas distintas, que es lo que rompe los perfiles
                    y los filtros. Para uno nuevo de verdad, está "Otro". */}
                <div>
                  <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Cargo</label>
                  {cargoNuevo ? (
                    <div className="flex gap-2">
                      <input type="text" value={form.cargo} autoFocus
                        onChange={e => setForm(f => ({ ...f, cargo: e.target.value }))}
                        onBlur={e => setForm(f => ({ ...f, cargo: e.target.value.toUpperCase() }))}
                        placeholder="SUPERVISOR DE MONTAJE" className="terra-input flex-1" />
                      <button type="button" onClick={() => { setCargoNuevo(false); setForm(f => ({ ...f, cargo: '' })) }}
                        className="terra-btn-outline px-3 text-xs">Volver a la lista</button>
                    </div>
                  ) : (
                    <select value={form.cargo}
                      onChange={e => {
                        if (e.target.value === '__nuevo__') { setCargoNuevo(true); setForm(f => ({ ...f, cargo: '' })) }
                        else setForm(f => ({ ...f, cargo: e.target.value }))
                      }}
                      className="terra-input">
                      <option value="">Sin cargo</option>
                      {cargosExistentes.map((c: string) => <option key={c} value={c}>{c}</option>)}
                      <option value="__nuevo__">+ Otro cargo (escribirlo)</option>
                    </select>
                  )}
                  <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>
                    De estos cargos salen los perfiles de formación. Escribir uno nuevo
                    solo si de verdad no está en la lista.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-dim)' }}>
                      <Building2 size={12} style={{ color: 'var(--primary)' }} /> Sede
                    </label>
                    <input type="text" value={form.sede} list="sedes-conocidas"
                      onChange={e => setForm(f => ({ ...f, sede: e.target.value }))}
                      onBlur={e => setForm(f => ({ ...f, sede: e.target.value.toUpperCase() }))}
                      placeholder="FINCA LA ESPERANZA" className="terra-input" />
                    <datalist id="sedes-conocidas">
                      {sedesExistentes.map((s: string) => <option key={s} value={s} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                      Fecha de ingreso
                    </label>
                    <input type="date" value={form.fechaIngreso}
                      onChange={e => setForm(f => ({ ...f, fechaIngreso: e.target.value }))}
                      className="terra-input" />
                  </div>
                </div>

                {/* Al crear no se pide: la contraseña es la cédula, que es lo
                    que dice el enlace de registro. Editando sí se puede cambiar. */}
                {editUser ? (
                  <div>
                    <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>
                      Nueva contraseña (dejar vacío para no cambiarla)
                    </label>
                    <input type="text" value={form.password}
                      onChange={e => setForm(f => ({ ...f, password: e.target.value, passwordManual: true }))}
                      placeholder="Sin cambios" className="terra-input font-mono"
                      style={formErrors.password ? { borderColor: 'rgba(239,68,68,0.5)' } : {}} />
                    {formErrors.password && <p className="text-xs mt-1" style={{ color: '#FCA5A5' }}>{formErrors.password}</p>}
                  </div>
                ) : (
                  <div className="rounded-xl p-3 text-xs"
                    style={{ background: 'var(--primary-dim)', border: '1px solid var(--primary-border)', color: 'var(--text-dim)' }}>
                    Entra con su <strong style={{ color: 'var(--text)' }}>cédula como usuario</strong> y
                    la <strong style={{ color: 'var(--text)' }}>misma cédula como contraseña</strong>.
                    Después la puede cambiar desde su perfil.
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--text-dim)' }}>
                    <Layers size={12} style={{ color: 'var(--primary)' }} /> Área
                  </label>
                  <select value={form.area_id} onChange={e => setForm(f => ({ ...f, area_id: e.target.value }))} className="terra-input">
                    <option value="">Sin área asignada</option>
                    {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>

                {/* Los grupos se quitaron: a quién le toca qué formación lo
                    deciden los Perfiles de Formación, por cargo. */}

                {editUser && (
                  <div>
                    <label className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-dim)' }}>Estado</label>
                    <div className="flex gap-2">
                      {(['activo', 'inactivo'] as UserStatus[]).map(s => (
                        <button key={s} onClick={() => setForm({ ...form, status: s })}
                          className="flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all"
                          style={form.status === s
                            ? { background: 'var(--primary-dim)', border: '1px solid var(--primary-border)', color: 'var(--primary)' }
                            : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 pb-6 flex gap-3 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                <button onClick={tryClose} className="terra-btn-outline flex-1 py-2.5 justify-center">Cancelar</button>
                <button onClick={handleSubmit} disabled={saving} className="terra-btn flex-1 py-2.5 justify-center">
                  {saving ? <><Loader2 size={14} className="animate-spin" /> Guardando...</> : <><UserPlus size={14} /> {editUser ? 'Guardar cambios' : 'Agregar'}</>}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Delete confirm ──────────────────────────────────────────── */}
      <AnimatePresence>
        {deleteConfirm && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="p-6 w-full max-w-sm text-center rounded-2xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
              <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,0.25)' }}>
                <Trash2 size={22} style={{ color: '#FCA5A5' }} />
              </div>
              <h3 className="font-bold text-lg mb-2" style={{ color: 'var(--text)' }}>¿Retirar trabajador?</h3>
              <p className="text-sm mb-6" style={{ color: 'var(--text-dim)' }}>
                Se retirará a <span className="font-semibold" style={{ color: 'var(--text)' }}>{users.find(u => u.id === deleteConfirm)?.name}</span>. Pasa a Retirados con todo su historial y se puede reactivar cuando quieras.
              </p>
              <div className="flex gap-3">
                <button onClick={() => setDeleteConfirm(null)} className="terra-btn-outline flex-1 py-2.5 justify-center">Cancelar</button>
                <button onClick={() => handleDelete(deleteConfirm!)}
                  className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white"
                  style={{ background: 'var(--red)' }}>Retirar</button>
              </div>
            </motion.div>
          </div>
        )}
        {retireConfirm && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="p-6 w-full max-w-sm text-center rounded-2xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}>
              <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)' }}>
                <UserX size={22} style={{ color: '#F59E0B' }} />
              </div>
              <h3 className="font-bold text-lg mb-2" style={{ color: 'var(--text)' }}>¿Retirar trabajador?</h3>
              <p className="text-sm mb-6" style={{ color: 'var(--text-dim)' }}>
                <span className="font-semibold" style={{ color: 'var(--text)' }}>{retireConfirm.name}</span> desaparecerá de Personas activas y de las búsquedas de portería. Su historial se conserva y puede ser reactivado desde Retirados.
              </p>
              <div className="flex gap-3">
                <button onClick={() => setRetireConfirm(null)} className="terra-btn-outline flex-1 py-2.5 justify-center">Cancelar</button>
                <button onClick={() => handleRetire(retireConfirm)} disabled={retiring}
                  className="flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                  style={{ background: '#F59E0B', color: '#fff' }}>
                  {retiring ? <Loader2 size={14} className="animate-spin" /> : <UserX size={14} />}
                  Retirar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
