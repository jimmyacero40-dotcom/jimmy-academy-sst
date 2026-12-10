/**
 * La plantilla de Excel para cargar el inventario de recursos de emergencia.
 *
 * No es un archivo con los títulos puestos: es el archivo que ya sabe qué se
 * puede escribir en cada celda. Las columnas de escoger traen su lista
 * desplegable, la del sitio trae los sitios que de verdad existen en la
 * plataforma, y cada encabezado lleva la instrucción adentro —al picarlo sale,
 * sin tener que leer un manual aparte—.
 *
 * El orden de las columnas sale de `columnasDeCarga`, el mismo que entiende el
 * pegado. Si fueran dos listas distintas, el día que se agregue un campo la
 * plantilla diría una cosa y el pegado entendería otra, y la carga entraría
 * corrida sin que nadie se diera cuenta.
 */

import { TIPOS, columnasDeCarga, type DefinicionTipo } from '@/lib/recursos'

type SitioCorto = { id: string; nombre: string; finca_id: string | null; activo: boolean }
type Finca = { id: string; nombre: string; activa: boolean }

const VERDE = 'FF1A5C1A'
const VERDE_SUAVE = 'FFE8F2E8'
const GRIS = 'FFF2F2F2'

const BORDE = {
  top: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } },
}

/** Un nombre de hoja que Excel acepte: sin : \ / ? * [ ] y máximo 31. */
function nombreDeHoja(s: string): string {
  return s.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31)
}

/**
 * Cuántas filas de la hoja quedan listas para escribir, con su lista
 * desplegable y su formato puestos. Más allá de esto la hoja sigue
 * funcionando: solo deja de ofrecer la lista.
 */
const FILAS_LISTAS = 300

export async function descargarPlantillaRecursos(
  sitios: SitioCorto[], fincas: Finca[], empresa = '',
) {
  const ExcelJS = (await import('exceljs')).default ?? (await import('exceljs'))
  const libro = new (ExcelJS as any).Workbook()
  libro.creator = 'AgroSafe'

  // ── El nombre de cada sitio, con su finca cuando hace falta ───────────
  // Dos sitios con el mismo nombre en fincas distintas se escriben
  // «FINCA › SITIO», que es la forma que el pegado sabe desempatar.
  const activos = sitios.filter(s => s.activo)
  const repetidos = new Set(
    activos.map(s => s.nombre.trim().toUpperCase())
      .filter((n, i, a) => a.indexOf(n) !== i))
  const nombreDeFinca = new Map(fincas.map(f => [f.id, f.nombre]))
  const etiquetasDeSitio = activos.map(s => {
    const f = s.finca_id ? nombreDeFinca.get(s.finca_id) : null
    return repetidos.has(s.nombre.trim().toUpperCase()) && f
      ? `${f} › ${s.nombre}` : s.nombre
  }).sort((a, b) => a.localeCompare(b, 'es'))

  // ── Hoja 1: cómo se usa ──────────────────────────────────────────────
  const ins = libro.addWorksheet('CÓMO SE USA', {
    pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  ins.getColumn('A').width = 4
  ins.getColumn('B').width = 110

  const linea = (texto: string, estilo: any = {}) => {
    const f = ins.addRow(['', texto])
    const c = f.getCell(2)
    c.font = { name: 'Arial', size: estilo.size ?? 10, bold: !!estilo.bold,
               color: { argb: estilo.color ?? 'FF333333' } }
    c.alignment = { vertical: 'middle', wrapText: true, indent: estilo.indent ?? 0 }
    if (estilo.fondo) {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: estilo.fondo } }
    }
    f.height = estilo.alto ?? (texto.length > 95 ? 28 : 15)
    return f
  }

  linea('')
  linea('PLANTILLA DE CARGA — RECURSOS DE EMERGENCIA',
    { size: 16, bold: true, color: VERDE, alto: 26 })
  linea(empresa ? empresa : 'AgroSafe · Gestión del Personal', { size: 10, color: 'FF777777' })
  linea('')
  linea('Qué es esto', { size: 12, bold: true, color: VERDE })
  linea('Una hoja por cada clase de recurso. Llene la que necesite, copie las filas '
    + 'que escribió y péguelas en la plataforma: Emergencias › Recursos › '
    + '«Pegar desde Excel». Antes de guardar, la plataforma le muestra fila por '
    + 'fila qué entendió.')
  linea('')
  linea('Cómo se llena', { size: 12, bold: true, color: VERDE })
  linea('1.  No mueva, no borre ni cambie el orden de las columnas. La plataforma '
    + 'las lee por su posición, no por su nombre.')
  linea('2.  Las celdas grises traen lista desplegable: pique la celda y escoja. Si '
    + 'escribe algo que no está en la lista, ese dato se descarta y el resto de '
    + 'la fila sí entra.')
  linea('3.  Pique cualquier encabezado y aparece la instrucción de esa columna.')
  linea('4.  La columna «Código» puede quedar vacía: la plataforma asigna EXT-001, '
    + 'BOT-001 y los que sigan. Si ya tienen placas puestas, escriba la que dice '
    + 'el equipo.')
  linea('5.  Las fechas se escriben día/mes/año — 15/06/2027.')
  linea('6.  Borre la fila de ejemplo antes de copiar. Está en cursiva para que se '
    + 'distinga.')
  linea('')
  linea('Lo único que bloquea una fila', { size: 12, bold: true, color: 'FFB91C1C' })
  linea('Que el sitio no exista. Un recurso sin lugar no se puede encontrar '
    + 'después, así que esa fila no entra y la plataforma le dice cuál es. '
    + 'Registre primero los lugares en Emergencias › Sitios, o deje la celda '
    + 'vacía a propósito.')
  linea('')
  linea(activos.length
    ? `Los sitios que hoy existen (${activos.length}) están en la última hoja, `
      + 'y son los que traen las listas desplegables.'
    : 'Todavía no hay sitios registrados en la plataforma, así que la columna '
      + '«Sitio» viene sin lista. Regístrelos primero en Emergencias › Sitios.',
    { fondo: VERDE_SUAVE })
  linea('')
  linea(`Generada el ${new Date().toLocaleDateString('es-CO')} · AgroSafe`,
    { size: 9, color: 'FF999999' })

  // ── Hoja oculta con las listas, para que los desplegables no se corten ─
  // Una lista escrita dentro de la validación tiene un tope de 255 caracteres:
  // con doce sitios ya no cabe. Apuntando a un rango no hay tope.
  const listas = libro.addWorksheet('_listas', { state: 'veryHidden' })
  let colLista = 0
  /** A, B … Z, AA. El número de columna en la letra que usa Excel. */
  const letraDe = (n: number): string => {
    let s = ''
    while (n > 0) {
      const r = (n - 1) % 26
      s = String.fromCharCode(65 + r) + s
      n = Math.floor((n - 1) / 26)
    }
    return s
  }
  const rangoDe = (valores: string[]): string | null => {
    if (!valores.length) return null
    colLista++
    valores.forEach((v, i) => { listas.getCell(i + 1, colLista).value = v })
    const letra = letraDe(colLista)
    return `_listas!$${letra}$1:$${letra}$${valores.length}`
  }
  const rangoSitios = rangoDe(etiquetasDeSitio)

  // ── Una hoja por tipo ────────────────────────────────────────────────
  for (const def of TIPOS as DefinicionTipo[]) {
    const cols = columnasDeCarga(def.id)
    const h = libro.addWorksheet(nombreDeHoja(def.nombre), {
      views: [{ state: 'frozen', ySplit: 3 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    })

    // Fila 1: el título del tipo, de lado a lado.
    h.mergeCells(1, 1, 1, cols.length)
    const t = h.getCell(1, 1)
    t.value = def.plural.toUpperCase()
    t.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
    t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
    t.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 }
    h.getRow(1).height = 24

    // Fila 2: los encabezados, numerados como los lee la plataforma.
    cols.forEach((col, i) => {
      const c = h.getCell(2, i + 1)
      c.value = `${i + 1}. ${col.titulo}`
      c.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF333333' } }
      c.fill = {
        type: 'pattern', pattern: 'solid',
        fgColor: { argb: col.tipo === 'opcion' ? GRIS : VERDE_SUAVE },
      }
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      c.border = BORDE
      if (col.instruccion) {
        // La instrucción, adentro de la celda: sale al picarla.
        c.note = {
          texts: [{ font: { name: 'Arial', size: 9 }, text: col.instruccion }],
          margins: { insetmode: 'custom', inset: [0.1, 0.1, 0.1, 0.1] },
        }
      }
      h.getColumn(i + 1).width = Math.min(34, Math.max(13, col.titulo.length + 4))
    })
    h.getRow(2).height = 34

    // Fila 3: el ejemplo, en cursiva para que se vea que hay que borrarlo.
    cols.forEach((col, i) => {
      const c = h.getCell(3, i + 1)
      c.value = col.ejemplo ?? ''
      c.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF999999' } }
      c.alignment = { vertical: 'middle' }
      c.border = BORDE
    })
    h.getCell(3, 2).value = etiquetasDeSitio[0] ?? 'Bodega de agroquímicos'
    h.getRow(3).height = 18

    // La lista de cada columna se escribe UNA vez, no una por fila: con 300
    // filas por hoja y nueve hojas, hacerlo por celda llenaría la hoja oculta
    // de miles de columnas repetidas.
    const rangoDeLaColumna = cols.map(col =>
      col.clave === 'sitio' ? rangoSitios
        : col.tipo === 'opcion' && (col.opciones ?? []).length ? rangoDe(col.opciones!)
        : null)

    // Las filas en blanco, con su lista y su borde puestos.
    for (let fila = 4; fila < 4 + FILAS_LISTAS; fila++) {
      cols.forEach((col, i) => {
        const c = h.getCell(fila, i + 1)
        c.border = BORDE
        c.font = { name: 'Arial', size: 10 }
        c.alignment = { vertical: 'middle' }

        const rango = rangoDeLaColumna[i]
        if (col.clave === 'sitio' && rango) {
          c.dataValidation = {
            type: 'list', allowBlank: true, formulae: [rango],
            showErrorMessage: true, errorStyle: 'warning',
            errorTitle: 'Ese sitio no está en la lista',
            error: 'Si no existe, regístrelo primero en Emergencias › Sitios. '
                 + 'Una fila con un sitio que no existe no entra.',
          }
        } else if (col.tipo === 'opcion' && rango) {
          c.dataValidation = {
            type: 'list', allowBlank: true, formulae: [rango],
            showErrorMessage: true, errorStyle: 'warning',
            errorTitle: 'Valor fuera de la lista',
            error: 'Escoja uno de la lista. Si escribe otra cosa, ese dato se '
                 + 'descarta y el resto de la fila sí entra.',
          }
        } else if (col.tipo === 'fecha') {
          c.numFmt = 'dd/mm/yyyy'
        } else if (col.tipo === 'numero') {
          c.alignment = { vertical: 'middle', horizontal: 'right' }
        }
      })
    }
  }

  // ── Última hoja: los sitios que existen, como referencia ─────────────
  const hs = libro.addWorksheet('SITIOS QUE EXISTEN')
  hs.getColumn('A').width = 34
  hs.getColumn('B').width = 40
  hs.getColumn('C').width = 52
  const enc = hs.addRow(['FINCA', 'SITIO', 'ESCRÍBALO ASÍ EN LA COLUMNA «SITIO»'])
  enc.eachCell((c: any) => {
    c.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } }
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.border = BORDE
  })
  enc.height = 28
  for (const s of activos.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) {
    const f = s.finca_id ? nombreDeFinca.get(s.finca_id) ?? '' : ''
    const comoEscribirlo = repetidos.has(s.nombre.trim().toUpperCase()) && f
      ? `${f} › ${s.nombre}` : s.nombre
    const fila = hs.addRow([f || '(sin finca)', s.nombre, comoEscribirlo])
    fila.eachCell((c: any) => {
      c.font = { name: 'Arial', size: 10 }
      c.alignment = { vertical: 'middle' }
      c.border = BORDE
    })
  }
  if (!activos.length) {
    const f = hs.addRow(['', 'Todavía no hay sitios registrados.', ''])
    f.getCell(2).font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF999999' } }
  }

  // ── Bajar el archivo ─────────────────────────────────────────────────
  const buffer = await libro.xlsx.writeBuffer()
  const nombre = `Plantilla recursos de emergencia${empresa ? ' ' + empresa : ''} `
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
