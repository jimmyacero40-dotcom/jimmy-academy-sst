/**
 * Lee un documento de Word (.docx) y saca lo que la plataforma necesita para
 * publicarlo: código, versión, fechas, texto íntegro, firma y sello.
 *
 * Se hace aquí, en el servidor, para que quien administra suba el archivo y
 * no tenga que copiar nada a mano ni pedirle a nadie que lo haga.
 */
import JSZip from 'jszip'

export interface Bloque { tipo: 'titulo' | 'parrafo'; texto: string }

export interface DocExtraido {
  codigo: string | null
  titulo: string | null
  tipo: 'politica' | 'reglamento'
  version: string | null
  area: string | null
  fecha_elaboracion: string | null
  fecha_documento: string | null
  firma_nombre: string | null
  firma_fecha: string | null
  firma_imagen: string | null
  contenido: Bloque[]
  avisos: string[]
}

const decodificar = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** Cada párrafo con su texto y su XML, para saber qué imágenes trae. */
function parrafos(xml: string): { texto: string; xml: string }[] {
  const out: { texto: string; xml: string }[] = []
  const re = /<w:p[ >][\s\S]*?<\/w:p>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    let t = ''
    const tok = /<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g
    let k: RegExpExecArray | null
    while ((k = tok.exec(m[0]))) {
      t += k[0].startsWith('<w:tab') ? '\t' : k[0].startsWith('<w:br') ? ' ' : decodificar(k[1])
    }
    out.push({ texto: t.trim(), xml: m[0] })
  }
  return out
}

/** Oculta la cédula menos los tres últimos dígitos: «38.562.976» → «■■.■■■.976». */
export function enmascararCedulas(t: string): { texto: string; cuantas: number } {
  let cuantas = 0
  const texto = t.replace(/(C\.?\s?C\.?\s*)(\d{1,3}(?:\.\d{3})+)/gi, (_m, pre: string, num: string) => {
    cuantas++
    const ocultar = num.replace(/\D/g, '').length - 3
    let i = 0
    return pre + num.replace(/\d/g, c => (i++ < ocultar ? '■' : c))
  })
  return { texto, cuantas }
}

const MIME: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif' }

const esTitulo = (l: string) =>
  /^ART[IÍ]CULO\s+\d+/i.test(l)
  || (/^\d+\.\s+\S/.test(l) && l.length < 90 && l === l.toUpperCase())
  || l === 'INTRODUCCIÓN'

export async function extraerDocx(buf: ArrayBuffer): Promise<DocExtraido> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(buf)
  } catch {
    throw new Error('El archivo no es un Word válido (.docx)')
  }
  const xmlDoc = await zip.file('word/document.xml')?.async('string')
  if (!xmlDoc) throw new Error('El archivo no trae el cuerpo del documento')

  const avisos: string[] = []
  const cuerpo = parrafos(xmlDoc)
  const lineas = cuerpo.map(p => p.texto)

  // Encabezados: título del documento y la tabla de control (versión, código, área, fecha).
  const nombresCab = Object.keys(zip.files).filter(n => /^word\/header\d*\.xml$/.test(n))
  const cab = (await Promise.all(nombresCab.map(n => zip.file(n)!.async('string'))))
    .map(x => parrafos(x).map(p => p.texto).join('\n'))
    .join('\n')
  const todo = cab + '\n' + lineas.join('\n')

  const mc = todo.match(/(\d+)\s*(AVC-[A-Z]{2}\d{2})\s*([A-Z]{2,4})?\s*(\d{2}\/\d{2}\/\d{4})?/)
  const codigo = mc?.[2] ?? null
  const version = mc?.[1] ?? null
  const area = mc?.[3] ?? null
  const fecha_elaboracion = mc?.[4] ?? null
  if (!codigo) avisos.push('No encontré el código del documento (AVC-XX00) en el encabezado.')
  if (!version) avisos.push('No encontré la versión en el encabezado.')

  const tituloCab = cab.split(/versi[oóOÓ]n/i)[0].split('\n').map(s => s.trim()).filter(Boolean)[0]
  const titulo = tituloCab
    ?? lineas.find(l => /^(POL[IÍ]TICA|REGLAMENTO)/i.test(l))
    ?? null
  if (!titulo) avisos.push('No encontré el título del documento.')

  const md = todo.match(/a los (\d+) d[ií]as del mes de ([a-záéíóúñ]+) de (\d{4})/i)
  const fecha_documento = md ? `${md[1]} de ${md[2]} de ${md[3]}` : null
  if (!fecha_documento) avisos.push('No encontré la fecha del texto («a los … días del mes de …»).')

  // Sello de firma digital: «Firmado digitalmente por … Fecha: 2026.04.24 16:15:29 -05'00'».
  const ms = todo.match(/Fecha:\s*(\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}:\d{2}(?:\s*-\d{2}'\d{2}')?)/)
  const firma_fecha = ms ? ms[1].replace(/\s+/g, ' ') : null

  // Bloque de firma: nombre, cédula, cargo y empresa, alrededor de «Representante legal».
  let iRep = -1
  lineas.forEach((l, i) => { if (/representante legal/i.test(l)) iRep = i })
  let firma_nombre: string | null = null
  if (iRep > 0) {
    const previas = lineas.slice(Math.max(0, iRep - 6), iRep)
      .filter(l => l && !/^_+$/.test(l) && !/Firmado|Fecha:|-\d{2}'\d{2}'/i.test(l))
    const cedula = previas.find(l => /C\.?\s?C\.?/i.test(l)) ?? null
    const nombre = [...previas].reverse().find(l => !/C\.?\s?C\.?/i.test(l)) ?? null
    const empresa = lineas.slice(iRep + 1, iRep + 3).find(l => l && !/^_+$/.test(l)) ?? null
    const partes = [nombre, cedula, 'Representante legal', empresa].filter(Boolean) as string[]
    firma_nombre = enmascararCedulas(partes.join(' · ')).texto
  } else {
    avisos.push('No encontré el bloque de firma («Representante legal»).')
  }

  // Imagen de la firma: la primera imagen que aparece después de «Por lo anterior».
  let firma_imagen: string | null = null
  const rels = (await zip.file('word/_rels/document.xml.rels')?.async('string')) ?? ''
  const mapa: Record<string, string> = {}
  for (const r of rels.match(/<Relationship\s[^>]*>/g) ?? []) {
    const id = r.match(/Id="([^"]+)"/)?.[1]
    const target = r.match(/Target="([^"]+)"/)?.[1]
    if (id && target) mapa[id] = target
  }
  // Se busca desde «Por lo anterior»; si no está, desde la línea de firma.
  let ancla = cuerpo.findIndex(p => /Por lo anterior/i.test(p.texto))
  if (ancla < 0) ancla = cuerpo.findIndex(p => /^_{5,}/.test(p.texto))
  for (let i = Math.max(0, ancla - 1); ancla >= 0 && i < cuerpo.length && !firma_imagen; i++) {
    for (const m of cuerpo[i].xml.matchAll(/r:embed="([^"]+)"/g)) {
      const target = mapa[m[1]]
      if (!target || !target.startsWith('media/')) continue
      const f = zip.file('word/' + target)
      if (!f) continue
      const ext = target.split('.').pop()!.toLowerCase()
      firma_imagen = `data:${MIME[ext] ?? 'image/png'};base64,${await f.async('base64')}`
      break
    }
  }
  if (!firma_fecha) {
    avisos.push(firma_imagen
      ? 'El sello de firma va dentro de la imagen: escribe la fecha del sello en la administración.'
      : 'No encontré el sello de firma digital.')
  }
  if (firma_fecha && !firma_imagen) {
    avisos.push('No hay imagen de firma en el Word: se mostrará solo el sello de firma digital.')
  }

  // Texto íntegro: desde después del folio (si lo hay) hasta la firma.
  const iFolio = lineas.slice(0, 25).findIndex(l => /^\d+\s+de\s+\d+$/i.test(l))
  const inicio = iFolio >= 0 && /versi/i.test(lineas.slice(0, iFolio).join(' ')) ? iFolio + 1 : 0
  const iFin = lineas.findIndex((l, i) => i >= inicio && (/^_{5,}/.test(l) || /Firmado digitalmente/i.test(l)))
  const fin = iFin >= 0 ? iFin : lineas.length
  const contenido: Bloque[] = lineas.slice(inicio, fin)
    .filter(Boolean)
    .map(l => ({ tipo: esTitulo(l) ? 'titulo' : 'parrafo', texto: enmascararCedulas(l).texto }))
  if (contenido.length === 0) avisos.push('No encontré texto para el documento.')

  return {
    codigo,
    titulo,
    tipo: /REGLAMENTO/i.test(titulo ?? '') ? 'reglamento' : 'politica',
    version,
    area,
    fecha_elaboracion,
    fecha_documento,
    firma_nombre,
    firma_fecha,
    firma_imagen,
    contenido,
    avisos,
  }
}
