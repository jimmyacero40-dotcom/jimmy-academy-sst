/**
 * La hoja «MATRIZ DE MEJORAS» del AVC-MT08, reproducida tal cual.
 *
 * No es «un Excel con los mismos datos»: es la misma hoja —mismas columnas en
 * la misma letra, mismas celdas combinadas, mismos anchos, mismos colores de
 * las cuatro bandas y la fila 7 congelada—, para que el archivo que baja se
 * pueda seleccionar y pegar en el libro de siempre sin acomodar una sola celda.
 *
 * Las columnas de fórmula —de la V a la AA y de la AC a la AI— salen vacías a
 * propósito. Esas las calcula el libro con sus propias fórmulas; si bajaran
 * con un valor escrito, al pegar se pisarían las fórmulas y la matriz dejaría
 * de calcular sola, que es justo lo que no se quiere.
 */

import { textoResponsables } from '@/lib/matriz'

/** Dónde va cada campo, en la letra que le corresponde en la hoja real. */
export const COLUMNAS_MT08: { col: string; titulo: string; campo?: string }[] = [
  { col: 'A', titulo: 'N° REGISTRO',                  campo: 'numero' },
  { col: 'B', titulo: 'MES',                          campo: 'mes' },
  { col: 'C', titulo: 'FECHA\n(DÍA,MES,AÑO)',         campo: 'fecha' },
  { col: 'D', titulo: 'ZONA O LUGAR DE HALLAZGO ',    campo: 'zona' },
  { col: 'E', titulo: 'TAREA/LABOR ',                 campo: 'tarea' },
  { col: 'F', titulo: 'DESCRIPCIÓN DE LA CONDICIÓN',  campo: 'descripcion' },
  { col: 'G', titulo: 'ORIGEN O FUENTE DEL HALLAZGO', campo: 'origen' },
  { col: 'H', titulo: 'TIPO DE ACCIÓN',               campo: 'tipo_accion' },
  { col: 'I', titulo: 'PROPUESTA DE MEJORA ',         campo: 'propuesta' },
  { col: 'J', titulo: 'FOTOGRAFÍA DEL ANTES',         campo: 'foto_antes' },
  { col: 'L', titulo: 'PRIORIDAD DE INTERVENCION',    campo: 'prioridad' },
  { col: 'M', titulo: 'FECHA DE SOLICITUD, ORDEN DE TRABAJO  INTERVENCION, ETC', campo: 'fecha_solicitud' },
  { col: 'N', titulo: 'RESPONSABLE EJECUCION ',       campo: 'responsable' },
  { col: 'O', titulo: 'FECHA EJECUCION',              campo: 'fecha_ejecucion' },
  { col: 'P', titulo: 'FOTOGRAFÍA DEL DESPUÉS/ EVIDENCIA DE CIERRE', campo: 'evidencia_cierre' },
  { col: 'Q', titulo: 'ESTADO',                       campo: 'estado' },
  { col: 'R', titulo: 'OBSERVACIONES',                campo: 'observaciones' },
  { col: 'S', titulo: 'RESULTADO DE LA VERIFICACIÓN', campo: 'resultado_verificacion' },
  { col: 'T', titulo: 'ACCION EFICAZ',                campo: 'accion_eficaz' },
  { col: 'U', titulo: 'FECHA COMPROMISO\n(MANUAL)',   campo: 'fecha_compromiso' },
  // De aquí en adelante las calcula el libro. Solo va el encabezado.
  { col: 'V', titulo: 'FECHA COMPROMISO EFECTIVA' },
  { col: 'W', titulo: 'DÍAS ABIERTA' },
  { col: 'X', titulo: 'DÍAS DE ATRASO' },
  { col: 'Y', titulo: 'ESTADO DE GESTIÓN' },
  { col: 'Z', titulo: 'RANGO DE ANTIGÜEDAD' },
  { col: 'AA', titulo: 'ALERTA GERENCIAL' },
  { col: 'AB', titulo: 'FECHA ÚLTIMA ACTUALIZACIÓN\n(MANUAL)', campo: 'movido_at' },
  { col: 'AC', titulo: 'CALIDAD DE DATOS' },
  { col: 'AD', titulo: 'RESPONSABLE (NORM.)' },
  { col: 'AE', titulo: 'ZONA (NORM.)' },
  { col: 'AF', titulo: 'ORIGEN (NORM.)' },
  { col: 'AG', titulo: 'PERIODO CREACIÓN' },
  { col: 'AH', titulo: 'PERIODO CIERRE' },
  { col: 'AI', titulo: 'PASA FILTRO (GESTION)' },
]

/** Los anchos del libro original, columna por columna. */
const ANCHOS: Record<string, number> = {
  A: 19.89, B: 20.11, C: 24.66, D: 25.11, E: 31.66, F: 34, G: 31.66, H: 30.66,
  I: 37.55, J: 15.33, K: 15.33, L: 20.55, M: 23.44, N: 25, O: 18.55, P: 48.89,
  Q: 21, R: 35.89, S: 38.22, T: 34, U: 14.78, V: 16.66, W: 11.11, X: 11.11,
  Y: 17.55, Z: 15.78, AA: 37, AB: 16.66, AC: 33.33, AD: 20.33, AE: 24.11,
  AF: 24.11, AG: 13.89, AH: 13.89, AI: 11.55,
}

/** Las cuatro bandas de la fila 5, con el color que llevan en el libro. */
const BANDAS: { rango: string; texto: string; fondo: string; tinta?: string; tamano?: number }[] = [
  { rango: 'A5:N5',  texto: 'PROCESO DE INGRESO',             fondo: 'FF92D050' },
  { rango: 'O5:R5',  texto: 'PROCESO DE SEGUIMIENTO Y CIERRE', fondo: 'FFFFFF00' },
  { rango: 'S5:T5',  texto: 'VERIFICACIÓN',                   fondo: 'FFFFC000', tamano: 9 },
  { rango: 'U5:AI5', texto: 'GESTIÓN Y CONTROL DE MEJORAS',   fondo: 'FF1F4E79', tinta: 'FFFFFFFF' },
]

/** El fondo de cada encabezado de la fila 6, donde el libro lo tiene. */
const FONDO_ENCABEZADO: Record<string, string> = {
  Q: 'FFFFFFCC',
  U: 'FFDDEBF7', V: 'FFDDEBF7', W: 'FFDDEBF7', X: 'FFDDEBF7', Y: 'FFDDEBF7',
  Z: 'FFDDEBF7', AA: 'FFDDEBF7', AB: 'FFDDEBF7',
  AC: 'FFF2F2F2', AD: 'FFF2F2F2', AE: 'FFF2F2F2', AF: 'FFF2F2F2',
  AG: 'FFF2F2F2', AH: 'FFF2F2F2', AI: 'FFF2F2F2',
}

const BORDE_FINO = { style: 'thin' as const, color: { argb: 'FF000000' } }
const BORDES = { top: BORDE_FINO, left: BORDE_FINO, bottom: BORDE_FINO, right: BORDE_FINO }

/**
 * Una fecha de la base, como fecha de Excel y no como texto.
 *
 * Se arma en UTC a propósito. Armándola en hora local, Colombia va cinco horas
 * atrás de UTC y Excel recibía «24/11/2026 5:00 p. m.» en vez de «24/11/2026»:
 * una celda con hora no cuadra al compararla ni al restar días.
 */
function comoFecha(v: any): Date | null {
  if (!v) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v))
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return isNaN(d.getTime()) ? null : d
}

export async function exportarMatrizMT08(registros: any[], empresa = '') {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'))
  const libro = new (ExcelJS as any).Workbook()
  libro.creator = 'AgroSafe'
  const h = libro.addWorksheet('MATRIZ DE MEJORAS', {
    views: [{ state: 'frozen', ySplit: 6 }],   // la fila 7 arranca abajo, como en el libro
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  // ── Anchos y altos ──
  for (const [col, ancho] of Object.entries(ANCHOS)) h.getColumn(col).width = ancho
  const altos: Record<number, number> = { 1: 43.2, 2: 35.4, 3: 35.4, 4: 10.2, 5: 29.4, 6: 34.05 }
  for (const [fila, alto] of Object.entries(altos)) h.getRow(Number(fila)).height = alto

  const poner = (ref: string, texto: any, estilo: any = {}) => {
    const c = h.getCell(ref)
    c.value = texto
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.font = { name: 'Arial', size: 10, ...(estilo.font ?? {}) }
    if (estilo.fondo) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: estilo.fondo } }
    c.border = BORDES
    return c
  }

  // ── Encabezado legal (filas 1 a 4) ──
  for (const r of ['A1:B3', 'C1:J1', 'K1:T4', 'D2:E2', 'G2:H2', 'I2:J2',
                   'D3:E3', 'G3:H3', 'I3:J3', 'A4:H4']) h.mergeCells(r)

  poner('A1', '')                                    // el recuadro del logo
  poner('C1', 'MATRIZ DE MEJORAS DEL SGSST', { font: { size: 18, bold: true } })
  poner('C2', 'VERSIÓN', { font: { size: 11, bold: true } })
  poner('D2', 'CÓDIGO',  { font: { size: 11, bold: true } })
  poner('F2', 'ÁREA',    { font: { size: 11, bold: true } })
  poner('G2', 'FECHA DE ELABORACIÓN', { font: { size: 11, bold: true } })
  poner('I2', 'FECHA DE REVISIÓN',    { font: { size: 11, bold: true } })
  poner('C3', '1',          { font: { size: 11 } })
  poner('D3', 'AVC-MT08',   { font: { size: 11 } })
  poner('F3', 'SST',        { font: { size: 11 } })
  poner('G3', new Date('2026-06-01T12:00:00'), { font: { size: 11 } })
  h.getCell('G3').numFmt = 'dd/mm/yyyy'
  poner('I3', '',           { font: { size: 11 } })
  poner('A4', '')

  // ── Las cuatro bandas (fila 5) ──
  for (const b of BANDAS) {
    h.mergeCells(b.rango)
    poner(b.rango.split(':')[0], b.texto, {
      fondo: b.fondo,
      font: { size: b.tamano ?? 10, bold: true, color: { argb: b.tinta ?? 'FF000000' } },
    })
  }

  // ── Los encabezados (fila 6) ──
  h.mergeCells('J6:K6')
  for (const c of COLUMNAS_MT08) {
    poner(`${c.col}6`, c.titulo, {
      font: { size: 9, bold: true },
      fondo: FONDO_ENCABEZADO[c.col],
    })
  }

  /*
   * Los datos, desde la fila 7 y en orden de registro.
   *
   * Van R-01, R-02, R-03… sin importar cómo esté ordenada la tabla en
   * pantalla: lo que se baja es para pegarlo en el libro, y ahí el orden es
   * el del consecutivo.
   */
  const enOrden = [...registros].sort((a, b) =>
    (Number(String(a.numero ?? '').replace(/\D/g, '')) || 0)
    - (Number(String(b.numero ?? '').replace(/\D/g, '')) || 0))

  enOrden.forEach((r, i) => {
    const fila = 7 + i
    h.getRow(fila).height = 85.05
    h.mergeCells(`J${fila}:K${fila}`)       // la fotografía ocupa J y K, como en el libro

    for (const c of COLUMNAS_MT08) {
      const celda = h.getCell(`${c.col}${fila}`)
      celda.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      celda.font = { name: 'Arial', size: 10 }
      celda.border = BORDES

      if (!c.campo) continue                // de fórmula: la calcula el libro

      let v: any = r[c.campo]
      // La casilla de responsable lleva la principal y las compartidas, cada una con su etiqueta.
      if (c.campo === 'responsable') v = textoResponsables(r.responsable, r.responsables_compartidos)
      // La fotografía no viaja; viaja dónde está.
      if (c.campo === 'foto_antes' || c.campo === 'evidencia_cierre') {
        v = v || (c.campo === 'foto_antes' ? 'Fotografía en el registro de Excel' : '')
      }
      if (c.campo === 'evidencia_cierre' && !r.evidencia_cierre && r.foto_despues) v = r.foto_despues

      if (/^fecha/.test(c.campo) || c.campo === 'movido_at') {
        const f = comoFecha(v)
        if (f) { celda.value = f; celda.numFmt = 'dd/mm/yyyy' }
      } else if (v !== null && v !== undefined && v !== '') {
        celda.value = v
      }
    }
  })

  const buffer = await libro.xlsx.writeBuffer()
  const nombre = `AVC-MT08 Matriz de Mejoras${empresa ? ' ' + empresa : ''} `
    + `${new Date().toISOString().slice(0, 10)}.xlsx`
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}
