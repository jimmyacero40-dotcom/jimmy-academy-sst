'use client'

import { useState, useMemo } from 'react'
import { Loader2, Check, X, ClipboardPaste } from 'lucide-react'
import { TIPOS, tipoDe, codigoSiguiente, normaliza } from '@/lib/recursos'

type SitioCorto = { id: string; nombre: string; finca_id: string | null; activo: boolean }
type Finca = { id: string; nombre: string; activa: boolean }

/** Una columna que el pegado espera, en el orden en que se espera. */
type Columna = {
  clave: string
  titulo: string
  /** Dónde va a parar: campo del recurso o campo propio del tipo. */
  donde: 'recurso' | 'datos'
  tipo: 'texto' | 'numero' | 'fecha' | 'opcion'
  opciones?: string[]
}

/** Las columnas que se esperan para un tipo, en orden. */
function columnasDe(tipo: string): Columna[] {
  const def = tipoDe(tipo)
  const base: Columna[] = [
    { clave: 'codigo', titulo: 'Código', donde: 'recurso', tipo: 'texto' },
    { clave: 'sitio', titulo: 'Sitio', donde: 'recurso', tipo: 'texto' },
    { clave: 'ubicacion', titulo: 'Ubicación exacta', donde: 'recurso', tipo: 'texto' },
  ]
  if (def.vencimiento) {
    base.push({ clave: 'vence_at', titulo: def.vencimiento, donde: 'recurso', tipo: 'fecha' })
  }
  for (const c of def.campos) {
    base.push({
      clave: c.clave,
      titulo: c.etiqueta + (c.unidad ? ` (${c.unidad})` : ''),
      donde: 'datos', tipo: c.tipo, opciones: c.opciones,
    })
  }
  return base
}

/**
 * Convierte una fecha escrita como la escribe la gente a la que entiende la
 * base. Acepta 09/12/2025, 9-12-2025 y 2025-12-09.
 *
 * Día primero, no mes: en Colombia 09/12/2025 es el 9 de diciembre, y leerlo
 * como 12 de septiembre adelanta tres meses el vencimiento de un extintor.
 */
function aFecha(t: string): string | null {
  const s = t.trim()
  if (!s) return null
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s)
  if (m) {
    const año = m[3].length === 2 ? '20' + m[3] : m[3]
    return `${año}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

/**
 * Carga del inventario pegando desde Excel.
 *
 * Nunca guarda sin mostrar antes qué entendió: una carga de cuarenta
 * extintores que entra mal es peor que no tener inventario, porque después
 * nadie sabe cuáles filas quedaron torcidas.
 */
export default function Pegado({
  tipoInicial, sitios, fincas, codigosUsados, cerrar, listo,
}: {
  tipoInicial: string
  sitios: SitioCorto[]
  fincas: Finca[]
  codigosUsados: string[]
  cerrar: () => void
  listo: (guardados: number) => void
}) {
  const [tipo, setTipo] = useState(tipoInicial)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const columnas = useMemo(() => columnasDe(tipo), [tipo])

  /** El sitio que se llama así. Acepta «FINCA › SITIO» y el nombre solo. */
  function buscarSitio(t: string): SitioCorto | null {
    const escrito = normaliza(t)
    if (!escrito) return null
    // Si viene con la finca adelante, se parte y se compara con las dos.
    const partes = escrito.split(/\s*[›>\-|]\s*/).filter(Boolean)
    const soloSitio = partes.length > 1 ? partes[partes.length - 1] : escrito
    const laFinca = partes.length > 1 ? partes[0] : null

    const candidatos = sitios.filter(s => normaliza(s.nombre) === soloSitio)
    if (!candidatos.length) return null
    if (candidatos.length === 1) return candidatos[0]
    if (laFinca) {
      const conFinca = candidatos.find(s => {
        const f = fincas.find(x => x.id === s.finca_id)
        return f && normaliza(f.nombre) === laFinca
      })
      if (conFinca) return conFinca
    }
    // Hay varios con ese nombre en fincas distintas y no se dijo cuál: no se
    // adivina, porque adivinar mete el extintor en la finca equivocada.
    return null
  }

  /** Lo que se entendió de lo pegado, listo para mostrar y para guardar. */
  const filas = useMemo(() => {
    const lineas = texto.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim())
    if (!lineas.length) return []

    // Si la primera línea repite los títulos, es el encabezado de Excel.
    const primera = lineas[0].split('\t').map(c => normaliza(c))
    const esEncabezado = primera.some(c =>
      columnas.some(col => normaliza(col.titulo).startsWith(c) && c.length > 2))
    const cuerpo = esEncabezado ? lineas.slice(1) : lineas

    const yaEstan = new Set(codigosUsados.map(c => c.toUpperCase()))
    const generados: string[] = [...codigosUsados]

    return cuerpo.map((linea, i) => {
      const celdas = linea.split('\t')
      const recurso: any = { tipo, datos: {} as Record<string, any> }
      const notas: string[] = []
      // Lo que no se puede dejar pasar. Un dato propio que no se entendió se
      // guarda vacío y se corrige después; un sitio que no existe, no: la
      // fila entraría sin lugar y encontrar cuarenta recursos sin ubicación
      // después de la carga es peor que no haberlos cargado.
      const trabas: string[] = []

      columnas.forEach((col, j) => {
        const bruto = (celdas[j] ?? '').trim()
        if (!bruto) return

        if (col.clave === 'sitio') {
          const s = buscarSitio(bruto)
          if (s) { recurso.sitio_id = s.id; recurso._sitio = s.nombre }
          else trabas.push(`no encontré el sitio «${bruto}»`)
          return
        }
        if (col.tipo === 'fecha') {
          const f = aFecha(bruto)
          if (f) {
            if (col.donde === 'datos') recurso.datos[col.clave] = f
            else recurso[col.clave] = f
          } else notas.push(`la fecha «${bruto}» no se entiende`)
          return
        }
        if (col.tipo === 'numero') {
          const n = Number(bruto.replace(',', '.').replace(/[^\d.]/g, ''))
          if (!isNaN(n)) {
            if (col.donde === 'datos') recurso.datos[col.clave] = n
            else recurso[col.clave] = n
          } else notas.push(`«${bruto}» no es un número`)
          return
        }
        if (col.tipo === 'opcion') {
          const op = (col.opciones ?? []).find(o => normaliza(o) === normaliza(bruto))
            // También acepta que escribieran solo un pedazo: «ABC» por
            // «Multipropósito ABC», que es como lo anota la gente.
            ?? (col.opciones ?? []).find(o => normaliza(o).includes(normaliza(bruto)))
          if (op) recurso.datos[col.clave] = op
          else notas.push(`«${bruto}» no está en la lista de ${col.titulo.toLowerCase()}`)
          return
        }
        if (col.donde === 'datos') recurso.datos[col.clave] = bruto
        else recurso[col.clave] = bruto
      })

      // El código: el pegado o el que sigue.
      let codigo = String(recurso.codigo ?? '').trim().toUpperCase()
      let generado = false
      if (!codigo) {
        codigo = codigoSiguiente(tipo, generados)
        generado = true
      }
      generados.push(codigo)
      recurso.codigo = codigo

      if (yaEstan.has(codigo)) trabas.push(`el código ${codigo} ya existe en el inventario`)
      yaEstan.add(codigo)

      return {
        fila: i + 1, recurso, notas, trabas, generado,
        entra: trabas.length === 0,
      }
    })
  }, [texto, columnas, tipo, sitios, fincas, codigosUsados])

  const entran = filas.filter(f => f.entra)

  async function guardar() {
    if (!entran.length) return
    setGuardando(true); setError(null)
    try {
      const r = await fetch('/api/emergencias/recursos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recursos: entran.map(f => {
            const { _sitio, ...limpio } = f.recurso
            return limpio
          }),
        }),
      })
      const d = await r.json()
      if (!r.ok) {
        setError(d?.error || d?.problemas?.[0]?.error || 'No se pudo guardar')
        return
      }
      listo(d.guardados ?? 0)
    } finally { setGuardando(false) }
  }

  const def = tipoDe(tipo)

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.6)' }}>
      <div className="w-full max-w-3xl rounded-2xl p-5 my-6"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <h3 className="font-black text-lg mb-1 flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <ClipboardPaste size={18} /> Pegar el inventario desde Excel
        </h3>
        <p className="text-xs mb-4" style={{ color: 'var(--text-dim)' }}>
          Copie las filas de su archivo y péguelas aquí. Antes de guardar le
          muestro qué entendí de cada una.
        </p>

        <div className="mb-3">
          <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-dim)' }}>
            ¿Qué está cargando?
          </label>
          <select value={tipo} onChange={e => setTipo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm outline-none"
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
            {TIPOS.map(t => <option key={t.id} value={t.id}>{t.plural}</option>)}
          </select>
        </div>

        <div className="mb-3 rounded-xl p-3"
          style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <p className="text-[11px] font-bold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-faint)' }}>
            El orden de las columnas que espero
          </p>
          <div className="flex flex-wrap gap-1.5">
            {columnas.map((c, i) => (
              <span key={c.clave} className="text-[11px] px-2 py-0.5 rounded font-mono"
                style={{ background: 'var(--bg-card)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                {i + 1}. {c.titulo}
              </span>
            ))}
          </div>
          <p className="text-[11px] mt-2" style={{ color: 'var(--text-faint)' }}>
            Si deja la columna del código vacía, yo asigno {def.prefijo}-001 y siguientes.
            El sitio se busca por su nombre; si hay dos sitios iguales en fincas
            distintas, escríbalo como <span className="font-mono">FINCA › SITIO</span>.
          </p>
        </div>

        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={6}
          placeholder={'Pegue aquí. Por ejemplo:\nEXT-001\tBodega de agroquímicos\tPared norte\t15/06/2027\tMultipropósito ABC\t20'}
          className="w-full px-3 py-2 rounded-lg text-xs font-mono outline-none"
          style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />

        {error && (
          <div className="mt-3 rounded-xl p-3 text-sm"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171' }}>
            {error}
          </div>
        )}

        {filas.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold mb-2" style={{ color: 'var(--text-dim)' }}>
              Esto es lo que entendí — {entran.length} de {filas.length} fila(s) entran
            </p>
            <div className="rounded-xl overflow-hidden max-h-72 overflow-y-auto"
              style={{ border: '1px solid var(--border)' }}>
              {filas.map(f => (
                <div key={f.fila} className="p-2.5 flex items-start gap-2.5"
                  style={{
                    borderBottom: '1px solid var(--border)',
                    background: f.entra ? 'var(--bg)' : 'rgba(239,68,68,0.07)',
                  }}>
                  <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{ background: f.entra ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)' }}>
                    {f.entra
                      ? <Check size={11} style={{ color: '#34D399' }} />
                      : <X size={11} style={{ color: '#F87171' }} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold font-mono" style={{ color: 'var(--text)' }}>
                      {f.recurso.codigo}
                      {f.generado && (
                        <span className="ml-1.5 font-sans font-normal text-[10px]" style={{ color: 'var(--text-faint)' }}>
                          (lo asigné yo)
                        </span>
                      )}
                      {f.recurso._sitio && (
                        <span className="ml-2 font-sans font-normal" style={{ color: 'var(--text-dim)' }}>
                          {f.recurso._sitio}
                        </span>
                      )}
                    </p>
                    {f.trabas.length > 0 && (
                      <p className="text-[11px] mt-0.5 font-bold" style={{ color: '#F87171' }}>
                        {f.trabas.join(' · ')} — esta fila no entra
                      </p>
                    )}
                    {f.notas.length > 0 && (
                      <p className="text-[11px] mt-0.5" style={{ color: '#FBBF24' }}>
                        {f.notas.join(' · ')} — se guarda sin eso
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 mt-5">
          <button onClick={cerrar}
            className="flex-1 px-4 py-2 rounded-xl text-sm font-bold"
            style={{ background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
            Cancelar
          </button>
          <button onClick={guardar} disabled={!entran.length || guardando}
            className="flex-1 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2"
            style={{ background: 'var(--primary)' }}>
            {guardando && <Loader2 size={14} className="animate-spin" />}
            {guardando ? 'Guardando…' : `Guardar ${entran.length || ''} recurso(s)`}
          </button>
        </div>
      </div>
    </div>
  )
}
