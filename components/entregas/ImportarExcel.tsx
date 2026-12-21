'use client'

/**
 * Cargar varios ítems del catálogo desde un Excel.
 *
 * La plantilla tiene una fila por ítem y una columna por cada cosa de la
 * ficha, con las listas desplegables donde las hay. Al subir el archivo se ve
 * una vista previa: qué entra, qué tiene un error y qué ya está en el catálogo.
 * Solo se anexan los que están listos; los demás se dicen con su motivo.
 */

import { useState } from 'react'
import { FileSpreadsheet, Download, Upload, Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react'
import { TIEMPOS, UNIDADES, valorDePeriodicidad } from '../../lib/entregas-catalogo'

const CATEGORIAS = ['EPP', 'Dotación', 'Higiene y bienestar', 'Hidratación', 'Aseo', 'Otro']
const PERIODOS = ['Sin periodicidad', ...TIEMPOS.map(t => t.etiqueta)]

/** Las columnas de la plantilla, en orden. El campo es el que guarda el servidor. */
const COLUMNAS = [
  { titulo: 'Nombre *', campo: 'nombre', ancho: 40 },
  { titulo: 'Categoría', campo: 'categoria', ancho: 20 },
  { titulo: 'Referencia, marca y modelo', campo: 'referencia', ancho: 30 },
  { titulo: 'Norma o especificación', campo: 'especificacion', ancho: 30 },
  { titulo: 'Talla', campo: 'talla', ancho: 12 },
  { titulo: 'Proveedor', campo: 'proveedor', ancho: 24 },
  { titulo: 'Unidad', campo: 'unidad', ancho: 14 },
  { titulo: 'Cantidad por defecto', campo: 'cantidad_sugerida', ancho: 20 },
  { titulo: 'Cada cuánto', campo: 'periodicidad', ancho: 20 },
  { titulo: 'Vida útil', campo: 'vida_util_dias', ancho: 18 },
  { titulo: 'Para qué sirve', campo: 'descripcion', ancho: 40 },
  { titulo: 'Uso y cuidado', campo: 'instrucciones', ancho: 40 },
] as const

/** Quita tildes, signos y mayúsculas para reconocer un encabezado aunque lo escriban distinto. */
const clave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[*()]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

const ALIAS: Record<string, string> = {
  'nombre': 'nombre', 'categoria': 'categoria', 'referencia, marca y modelo': 'referencia',
  'referencia': 'referencia', 'norma o especificacion': 'especificacion', 'talla': 'talla',
  'proveedor': 'proveedor', 'unidad': 'unidad', 'cantidad por defecto': 'cantidad_sugerida',
  'cada cuanto': 'periodicidad', 'vida util dias': 'vida_util_dias', 'vida util': 'vida_util_dias',
  'vida util (dias)': 'vida_util_dias',
  'para que sirve': 'descripcion', 'uso y cuidado': 'instrucciones',
}

export type FilaImport = {
  fila: number
  datos: Record<string, any> | null
  /** Por qué no entra. Vacío si está lista. */
  motivo: string | null
  ya_existe: boolean
}

async function cargarExcel() {
  return (await import('exceljs')).default ?? (await import('exceljs'))
}

/** La plantilla vacía, con sus listas desplegables. */
export async function descargarPlantillaItems() {
  const ExcelJS = await cargarExcel()
  const libro = new ExcelJS.Workbook()
  const ws = libro.addWorksheet('Ítems')
  ws.columns = COLUMNAS.map(c => ({ header: c.titulo, key: c.campo, width: c.ancho }))
  const cabecera = ws.getRow(1)
  cabecera.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  cabecera.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF243C2C' } }
  cabecera.alignment = { vertical: 'middle', wrapText: true }
  ws.views = [{ state: 'frozen', ySplit: 1 }]

  // Listas desplegables en las filas que vienen para llenar.
  const hasta = 500
  const colDe = (campo: string) => String.fromCharCode(65 + COLUMNAS.findIndex(c => c.campo === campo))
  for (let fila = 2; fila <= hasta; fila++) {
    ws.getCell(`${colDe('categoria')}${fila}`).dataValidation = {
      type: 'list', allowBlank: true, formulae: [`"${CATEGORIAS.join(',')}"`],
    }
    // La unidad y la vida útil se pueden escribir libremente; la lista solo ayuda.
    ws.getCell(`${colDe('unidad')}${fila}`).dataValidation = {
      type: 'list', allowBlank: true, showErrorMessage: false, formulae: [`"${UNIDADES.join(',')}"`],
    }
    ws.getCell(`${colDe('vida_util_dias')}${fila}`).dataValidation = {
      type: 'list', allowBlank: true, showErrorMessage: false, formulae: [`"${TIEMPOS.map(t => t.etiqueta).join(',')}"`],
    }
    ws.getCell(`${colDe('periodicidad')}${fila}`).dataValidation = {
      type: 'list', allowBlank: true, formulae: [`"${PERIODOS.join(',')}"`],
    }
  }

  const notas = libro.addWorksheet('Cómo se llena')
  notas.columns = [{ width: 100 }]
  ;[
    'Una fila por ítem. Lo que tiene * es obligatorio; el resto puede quedar en blanco.',
    'Categoría y Cada cuánto se escogen de la lista desplegable.',
    'Cada cuánto: Diaria (uno por jornada), Semanal, Mensual o Sin periodicidad.',
    'Cantidad por defecto es cuántas unidades se entregan de una vez (en blanco = 1).',
    'Vida útil (días) es cada cuántos días se repone; en blanco no aplica.',
    'Si el ítem ya está en el catálogo, la plataforma no lo vuelve a anexar.',
  ].forEach(t => notas.addRow([t]))

  const buffer = await libro.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'PLANTILLA_ITEMS_ENTREGAS.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const norm = (s: string) => s.trim().toLowerCase()

/** Lee el Excel y dice, fila por fila, qué entra y qué no. */
export async function leerItemsExcel(archivo: File, existentes: string[]): Promise<FilaImport[]> {
  const ExcelJS = await cargarExcel()
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(await archivo.arrayBuffer())
  const ws = libro.worksheets[0]
  if (!ws) return []

  // Qué columna es cada campo, según el encabezado.
  const campoDeColumna: Record<number, string> = {}
  ws.getRow(1).eachCell((celda, numero) => {
    const campo = ALIAS[clave(String(celda.text ?? ''))]
    if (campo) campoDeColumna[numero] = campo
  })

  const ya = new Set(existentes.map(norm))
  const vistos = new Set<string>()
  const filas: FilaImport[] = []

  ws.eachRow((fila, numero) => {
    if (numero === 1) return
    const crudo: Record<string, string> = {}
    for (const [col, campo] of Object.entries(campoDeColumna)) {
      crudo[campo] = String(fila.getCell(Number(col)).text ?? '').trim()
    }
    if (Object.values(crudo).every(v => !v)) return // fila en blanco

    const errores: string[] = []
    const datos: Record<string, any> = {}
    if (!crudo.nombre) errores.push('falta el nombre')
    else datos.nombre = crudo.nombre

    const cat = CATEGORIAS.find(c => norm(c) === norm(crudo.categoria ?? ''))
    if (crudo.categoria && !cat) errores.push(`categoría «${crudo.categoria}» no existe`)
    datos.categoria = cat ?? 'EPP'

    // «Cada cuánto»: una de las opciones de la lista (1 día, 15 días, 1 mes...) o sin periodicidad.
    const per = clave(crudo.periodicidad ?? '')
    const tiempo = TIEMPOS.find(x => clave(x.etiqueta) === per)
    if (!per || per.startsWith('sin') || per === 'ninguna') datos.periodicidad = 'ninguna'
    else if (tiempo) datos.periodicidad = valorDePeriodicidad(tiempo.dias)
    else if (per.startsWith('diaria')) datos.periodicidad = valorDePeriodicidad(1)
    else if (per.startsWith('semanal')) datos.periodicidad = valorDePeriodicidad(7)
    else if (per.startsWith('mensual')) datos.periodicidad = valorDePeriodicidad(30)
    else errores.push('«Cada cuánto» debe ser una de la lista, o Sin periodicidad')

    for (const c of ['referencia', 'especificacion', 'talla', 'proveedor', 'descripcion', 'instrucciones', 'unidad'] as const) {
      if (crudo[c]) datos[c] = crudo[c]
    }
    datos.unidad = datos.unidad ?? 'unidad'

    if (crudo.cantidad_sugerida) {
      const n = Number(crudo.cantidad_sugerida.replace(',', '.'))
      if (Number.isFinite(n) && n > 0) datos.cantidad_sugerida = n
      else errores.push('la cantidad por defecto debe ser un número mayor que cero')
    }
    if (crudo.vida_util_dias) {
      const tiempoVida = TIEMPOS.find(x => clave(x.etiqueta) === clave(crudo.vida_util_dias))
      const n = tiempoVida ? tiempoVida.dias : Number(crudo.vida_util_dias)
      if (Number.isFinite(n) && n > 0) datos.vida_util_dias = Math.round(n)
      else errores.push('la vida útil debe ser una opción de la lista o un número de días')
    }

    const nombreNorm = norm(crudo.nombre ?? '')
    const yaExiste = !!nombreNorm && ya.has(nombreNorm)
    const repetido = !!nombreNorm && vistos.has(nombreNorm)
    if (nombreNorm) vistos.add(nombreNorm)

    let motivo: string | null = errores.length ? errores.join('; ') : null
    if (!motivo && (yaExiste || repetido)) motivo = yaExiste ? 'ya está en el catálogo' : 'repetido en el archivo'

    filas.push({
      fila: numero,
      datos: errores.length ? null : datos,
      motivo,
      ya_existe: yaExiste || repetido,
    })
  })
  return filas
}

export default function ImportarExcel({ existentes, onListo, onVolver }: {
  existentes: string[]
  onListo: (creados: any[]) => void
  onVolver: () => void
}) {
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [filas, setFilas] = useState<FilaImport[]>([])
  const [leyendo, setLeyendo] = useState(false)
  const [anexando, setAnexando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bajando, setBajando] = useState(false)

  const listas = filas.filter(f => f.datos && !f.ya_existe)
  const conError = filas.filter(f => !f.datos).length
  const repetidas = filas.filter(f => f.datos && f.ya_existe).length

  async function subir(archivo: File | undefined) {
    if (!archivo) return
    setError(null); setLeyendo(true); setNombreArchivo(archivo.name)
    try {
      setFilas(await leerItemsExcel(archivo, existentes))
    } catch {
      setError('No pude leer ese archivo. Súbalo como Excel (.xlsx) tal como lo baja la plantilla.')
      setFilas([])
    } finally { setLeyendo(false) }
  }

  async function anexar() {
    if (!listas.length) return
    setAnexando(true); setError(null)
    try {
      const creados: any[] = []
      // De a 200 para que una carga grande no se caiga de un solo golpe.
      for (let i = 0; i < listas.length; i += 200) {
        const lote = listas.slice(i, i + 200).map(f => f.datos)
        const r = await fetch('/api/entregas/tipos', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lote }),
        })
        const d = await r.json()
        if (!r.ok) throw new Error(d.error || 'No se pudieron anexar los ítems')
        creados.push(...d.items)
      }
      onListo(creados)
    } catch (e: any) {
      setError(e.message || 'No se pudieron anexar los ítems')
    } finally { setAnexando(false) }
  }

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onVolver} className="p-1.5 rounded-lg" style={{ color: 'var(--text-faint)' }} title="Volver a la ficha">
          <ArrowLeft size={15} />
        </button>
        <h4 className="text-sm font-bold" style={{ color: 'var(--text-strong)' }}>Cargar ítems desde Excel</h4>
      </div>

      <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          <strong>1.</strong> Baje la plantilla, escriba un ítem por fila y guárdela.
        </p>
        <button onClick={async () => { setBajando(true); try { await descargarPlantillaItems() } finally { setBajando(false) } }}
          disabled={bajando}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold"
          style={{ border: '1px solid var(--border)', color: 'var(--text)', background: 'var(--bg-card)' }}>
          {bajando ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
          Descargar plantilla
        </button>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          <strong>2.</strong> Suba el archivo lleno. Revise la vista previa y anexe.
        </p>
        <label className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer w-fit"
          style={{ background: '#243C2C', color: '#fff' }}>
          {leyendo ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
          {nombreArchivo ? 'Subir otro archivo' : 'Subir Excel'}
          <input type="file" accept=".xlsx" className="hidden"
            onChange={e => { subir(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {nombreArchivo && <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Archivo: {nombreArchivo}</p>}
      </div>

      {error && (
        <p className="text-xs flex items-start gap-1.5" style={{ color: '#EF4444' }}>
          <AlertCircle size={12} className="flex-shrink-0 mt-0.5" /> {error}
        </p>
      )}

      {filas.length > 0 && (
        <>
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="flex items-center gap-1 font-bold" style={{ color: '#10B981' }}>
              <CheckCircle2 size={13} /> {listas.length} listos para anexar
            </span>
            {conError > 0 && (
              <span className="flex items-center gap-1 font-bold" style={{ color: '#EF4444' }}>
                <AlertCircle size={13} /> {conError} con error
              </span>
            )}
            {repetidas > 0 && (
              <span style={{ color: 'var(--text-faint)' }}>{repetidas} ya están en el catálogo (no se anexan)</span>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl max-h-[46vh] overflow-y-auto" style={{ border: '1px solid var(--border)' }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0" style={{ background: 'var(--bg)' }}>
                <tr>
                  <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Fila</th>
                  <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Nombre</th>
                  <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Categoría</th>
                  <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Cada cuánto</th>
                  <th className="px-2 py-2 text-left font-bold" style={{ color: 'var(--text-faint)' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(f => (
                  <tr key={f.fila} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    <td className="px-2 py-1.5 font-mono" style={{ color: 'var(--text-faint)' }}>{f.fila}</td>
                    <td className="px-2 py-1.5 font-semibold" style={{ color: 'var(--text)' }}>{f.datos?.nombre ?? '—'}</td>
                    <td className="px-2 py-1.5" style={{ color: 'var(--text-dim)' }}>{f.datos?.categoria ?? '—'}</td>
                    <td className="px-2 py-1.5" style={{ color: 'var(--text-dim)' }}>{f.datos?.periodicidad ?? '—'}</td>
                    <td className="px-2 py-1.5">
                      {!f.motivo
                        ? <span style={{ color: '#10B981' }}>Listo</span>
                        : <span style={{ color: f.datos ? 'var(--text-faint)' : '#EF4444' }}>{f.motivo}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <button onClick={anexar} disabled={anexando || listas.length === 0}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-50"
              style={{ background: '#243C2C' }}>
              {anexando ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              Anexar {listas.length} {listas.length === 1 ? 'ítem' : 'ítems'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
