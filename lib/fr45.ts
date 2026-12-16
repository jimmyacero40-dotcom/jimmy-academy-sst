import JSZip from 'jszip'
import { PLANTILLA_FR45_BASE64 } from '@/lib/plantillas/avc-fr45-base64'

/**
 * Llena el formato AVC-FR45 (notificación de resultados del examen médico
 * ocupacional) con los datos de la matriz. Parte del Word original: conserva
 * su encabezado, logo, tipografía y tablas, y solo reemplaza lo que va en cada
 * espacio.
 */

export interface DatosFR45 {
  trabajador: { nombre: string; cedula: string | null }
  examen: { tipo: string; nombre: string; fecha: string; prestador: string | null; concepto: string | null; recomendaciones: string }
  /** Nombres de los exámenes que se le practicaron en ese bloque, según el profesiograma. */
  examenesRealizados: string[]
  /** La firma del trabajador, solo si ya firmó el texto que sale en este formato. */
  firma: { dataUrl: string; firmadaAt: string; firmadaNombre: string | null; huella: string | null; ip: string | null } | null
  responsable: { nombre: string; cedula: string | null }
  /** Fecha de emisión del formato, AAAA-MM-DD. */
  emision: string
}

const TITULO: Record<string, string> = {
  ingreso: 'Examen Médico Ocupacional de Ingreso',
  periodico: 'Examen Médico Ocupacional Periódico',
  retiro: 'Examen Médico Ocupacional de Egreso',
  reintegro: 'Examen Médico Ocupacional de Reintegro',
  cambio_ocupacion: 'Examen Médico Ocupacional por Cambio de Ocupación',
}

const CONCEPTO: Record<string, string> = {
  apto: 'Apto',
  apto_con_restricciones: 'Apto con restricciones',
  aplazado: 'Aplazado',
  no_apto: 'No apto',
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 2026-12-16 → 16/12/2026 */
const dmy = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** Hora de Bogotá para la constancia de la firma. */
function horaBogota(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' })
}

/** Reemplaza el texto de cada corrida del párrafo; null deja la corrida como estaba. */
function conCorridas(parrafo: string, textos: (string | null)[]): string {
  let i = 0
  return parrafo.replace(/<w:r[ >][\s\S]*?<\/w:r>/g, run => {
    const texto = textos[i++]
    if (texto === undefined || texto === null) return run
    return run.replace(/<w:t[^>]*>[^<]*<\/w:t>/, `<w:t xml:space="preserve">${esc(texto)}</w:t>`)
  })
}

/** Un párrafo nuevo con el mismo formato (sangría, fuente y tamaño) del modelo. */
function parrafoComo(modelo: string, texto: string): string {
  const pPr = modelo.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? ''
  const rPr = modelo.match(/<w:r[ >][\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)/)?.[1] ?? ''
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${esc(texto)}</w:t></w:r></w:p>`
}

/** Cambia los párrafos de una celda: los reemplaza por los que se le den. */
function celdaCon(celda: string, textos: string[], modeloDe?: string): string {
  const cierre = celda.indexOf('</w:tcPr>')
  if (cierre < 0) return celda
  const cabeza = celda.slice(0, cierre + '</w:tcPr>'.length)
  const modelo = modeloDe ?? celda.match(/<w:p[ >][\s\S]*?<\/w:p>/)?.[0] ?? '<w:p/>'
  return cabeza + textos.map(t => parrafoComo(modelo, t)).join('') + '</w:tc>'
}

/** Edita una celda de una tabla por su fila y columna (base 0). */
function editarCelda(tabla: string, fila: number, columna: number, nuevo: (celda: string) => string): string {
  let r = -1
  return tabla.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, row => {
    r++
    if (r !== fila) return row
    let c = -1
    return row.replace(/<w:tc>[\s\S]*?<\/w:tc>/g, cell => {
      c++
      return c === columna ? nuevo(cell) : cell
    })
  })
}

/** El dibujo de la firma dentro de un párrafo, con su tamaño proporcional. */
function dibujoFirma(rid: string, id: number, cx: number, cy: number): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Firma trabajador"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="firma.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

/** Ancho y alto de un PNG o JPEG, leídos de su cabecera. */
function tamanoImagen(bytes: Buffer): { ancho: number; alto: number } {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { ancho: bytes.readUInt32BE(16), alto: bytes.readUInt32BE(20) }
  // JPEG: buscar el marcador SOF0/SOF2 que trae el tamaño.
  for (let i = 2; i < bytes.length - 9;) {
    if (bytes[i] !== 0xff) { i++; continue }
    const marca = bytes[i + 1]
    if (marca >= 0xc0 && marca <= 0xc3) return { alto: bytes.readUInt16BE(i + 5), ancho: bytes.readUInt16BE(i + 7) }
    i += 2 + bytes.readUInt16BE(i + 2)
  }
  return { ancho: 300, alto: 100 }
}

export async function generarFR45(d: DatosFR45): Promise<Buffer> {
  const zip = await JSZip.loadAsync(Buffer.from(PLANTILLA_FR45_BASE64, 'base64'))
  let xml = await zip.file('word/document.xml')!.async('string')

  const inicio = xml.indexOf('<w:body>') + '<w:body>'.length
  const fin = xml.indexOf('<w:sectPr')
  const cuerpo = xml.slice(inicio, fin)

  const lineas = (texto: string) => texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => (/^[-•]/.test(l) ? l : `- ${l}`))
  const minuscula = d.examen.tipo === 'otro'
    ? `examen médico ocupacional ${d.examen.nombre.toLowerCase()}`
    : (TITULO[d.examen.tipo] ?? 'Examen Médico Ocupacional').toLowerCase()
  const titulo = d.examen.tipo === 'otro' ? `Examen Médico Ocupacional (${d.examen.nombre})` : (TITULO[d.examen.tipo] ?? 'Examen Médico Ocupacional')
  const concepto = d.examen.concepto ? (CONCEPTO[d.examen.concepto] ?? d.examen.concepto) : 'Sin concepto registrado'

  // Los elementos del cuerpo, en el mismo orden del original: párrafos y tablas.
  const elementos = cuerpo.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:tbl>[\s\S]*?<\/w:tbl>/g) ?? []
  const cambios: Record<number, (s: string) => string> = {
    // Ciudad y fecha de emisión.
    0: s => conCorridas(s, [null, dmy(d.emision)]),
    // Nombre del trabajador en la dirección.
    3: s => conCorridas(s, [d.trabajador.nombre]),
    // Asunto.
    5: s => conCorridas(s, [null, ` Notificación Resultados ${titulo}`]),
    // Párrafo de presentación: tipo de examen, fecha, IPS.
    9: s => conCorridas(s, [null, `resultantes del ${minuscula}, realizado el `, dmy(d.examen.fecha), null, `${(d.examen.prestador || 'no registrada').replace(/^IPS\s+/i, '')}:`]),
    // Tabla de exámenes realizados y concepto con recomendaciones.
    11: t => {
      const examenes = d.examenesRealizados.length ? d.examenesRealizados : [d.examen.nombre]
      let nueva = editarCelda(t, 0, 1, c => celdaCon(c, examenes.map(e => `- ${e}`)))
      const textos = [`Concepto médico: ${concepto}`, ...lineas(d.examen.recomendaciones)]
      nueva = editarCelda(nueva, 1, 1, c => celdaCon(c, textos))
      return nueva
    },
    // Responsable de SST: nombre y cédula.
    21: s => conCorridas(s, [`${d.responsable.nombre}- `, null, ` SST C.C. ${d.responsable.cedula ?? ''}`]),
  }

  // La constancia del trabajador: nombre, cédula y firma.
  let idImagen = 0
  let rels = await zip.file('word/_rels/document.xml.rels')!.async('string')
  let ct = await zip.file('[Content_Types].xml')!.async('string')
  cambios[25] = t => {
    let nueva = editarCelda(t, 1, 1, c => celdaCon(c, [d.trabajador.nombre]))
    nueva = editarCelda(nueva, 2, 1, c => celdaCon(c, [d.trabajador.cedula ?? '']))
    if (d.firma) {
      const [meta, base64] = d.firma.dataUrl.split(',')
      const ext = /jpe?g/.test(meta) ? 'jpeg' : 'png'
      const bytes = Buffer.from(base64, 'base64')
      const { ancho, alto } = tamanoImagen(bytes)
      const cx = 1600000
      const cy = Math.min(900000, Math.round(cx * alto / Math.max(1, ancho)))
      idImagen += 1
      const rid = `rIdFirmaFR45${idImagen}`
      const nombreArchivo = `word/media/firma_fr45_${idImagen}.${ext}`
      zip.file(nombreArchivo, bytes)
      rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${nombreArchivo.split('/').pop()}"/></Relationships>`)
      if (!ct.includes(`Extension="${ext}"`)) ct = ct.replace('<Default ', `<Default Extension="${ext}" ContentType="image/${ext === 'jpeg' ? 'jpeg' : 'png'}"/><Default `)
      const pie = `Firmado digitalmente el ${horaBogota(d.firma.firmadaAt)} por ${d.firma.firmadaNombre ?? d.trabajador.nombre}. Huella SHA-256 del texto firmado: ${d.firma.huella ?? 'no registrada'}. IP: ${d.firma.ip ?? 'no registrada'}.`
      const modelo = (c: string) => c.match(/<w:p[ >][\s\S]*?<\/w:p>/)?.[0] ?? '<w:p/>'
      nueva = editarCelda(nueva, 3, 1, c => {
        const cierre = c.indexOf('</w:tcPr>') + '</w:tcPr>'.length
        const pPr = modelo(c).match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? ''
        const dibujo = `<w:p>${pPr}${dibujoFirma(rid, 1000 + idImagen, cx, cy)}</w:p>`
        return c.slice(0, cierre) + dibujo + parrafoComo(modelo(c), pie) + '</w:tc>'
      })
    }
    return nueva
  }

  let n = -1
  const nuevoCuerpo = elementos.length ? cuerpo.replace(/<w:p[ >][\s\S]*?<\/w:p>|<w:tbl>[\s\S]*?<\/w:tbl>/g, el => {
    n++
    return cambios[n] ? cambios[n](el) : el
  }) : cuerpo

  xml = xml.slice(0, inicio) + nuevoCuerpo + xml.slice(fin)
  zip.file('word/document.xml', xml)
  zip.file('word/_rels/document.xml.rels', rels)
  zip.file('[Content_Types].xml', ct)
  return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}
