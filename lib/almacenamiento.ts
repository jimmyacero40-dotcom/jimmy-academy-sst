/**
 * Cuánto espacio ocupa la plataforma, y cómo recuperarlo.
 *
 * El alojamiento no es ilimitado: hay un tope de base de datos y otro de
 * archivos, y cuando se llenan la plataforma deja de poder guardar. Esto es
 * lo que permite verlo venir en vez de enterarse el día que falla, y lo que
 * recoge lo que ya no sirve para que el espacio vuelva a quedar libre.
 */

import { supabaseAdmin } from '@/lib/supabase-admin'
import { enviarCorreo } from '@/lib/correo'
import {
  TOPE_BASE, TOPE_ARCHIVOS, AVISOS, enTamano, type Medida, type Avance,
} from '@/lib/espacio'

export {
  TOPE_BASE, TOPE_ARCHIVOS, AVISOS, enTamano,
} from '@/lib/espacio'
export type { Avance, Medida } from '@/lib/espacio'

/** Lo que ocupa hoy la plataforma. */
export async function medirEspacio(): Promise<Medida> {
  const { data, error } = await supabaseAdmin.rpc('espacio_ocupado')
  if (error) throw new Error('no se pudo medir el espacio: ' + error.message)
  const d = data as any

  const avance = (ocupa: number, tope: number): Avance =>
    ({ ocupa, tope, parte: tope > 0 ? ocupa / tope : 0 })

  const base = avance(Number(d?.base ?? 0), TOPE_BASE)
  const archivos = avance(Number(d?.archivos ?? 0), TOPE_ARCHIVOS)
  // Manda el más lleno de los dos: de nada sirve que la base vaya al 10% si
  // los archivos están al 95%, porque el que se llene primero para todo.
  const parte = Math.max(base.parte, archivos.parte)

  return {
    base, archivos, parte,
    aviso: AVISOS.find(a => parte >= a.desde) ?? null,
    modulos: ((d?.modulos ?? []) as any[])
      .map(m => ({
        nombre: String(m.nombre), ocupa: Number(m.ocupa ?? 0),
        filas: Number(m.filas ?? 0), borradas: Number(m.borradas ?? 0),
      }))
      .sort((a, b) => b.ocupa - a.ocupa),
    bodegas: ((d?.bodegas ?? []) as any[])
      .map(b => ({
        nombre: String(b.nombre), ocupa: Number(b.ocupa ?? 0),
        cuantos: Number(b.cuantos ?? 0),
      }))
      .sort((a, b) => b.ocupa - a.ocupa),
    reciclable: Number(d?.reciclable ?? 0),
    archivos_cuantos: Number(d?.archivos_cuantos ?? 0),
    medido_en: String(d?.medido_en ?? new Date().toISOString()),
  }
}

export type Huerfano = { bucket: string; nombre: string; bytes: number; creado: string }

/**
 * Los archivos que ya no usa nadie: los que quedaron de algo que se borró, o
 * de una imagen que se reemplazó por otra.
 */
export async function archivosSinDueno(): Promise<Huerfano[]> {
  const { data, error } = await supabaseAdmin.rpc('archivos_sin_dueno')
  if (error) throw new Error('no se pudo revisar los archivos: ' + error.message)
  return ((data ?? []) as any[]).map(a => ({
    bucket: String(a.bucket), nombre: String(a.nombre),
    bytes: Number(a.bytes ?? 0), creado: String(a.creado),
  }))
}

/**
 * Hasta qué parte de una bodega se puede recoger de una sola vez.
 *
 * Si de golpe «sobra» casi todo lo que hay guardado, lo más probable no es
 * que se haya borrado casi todo, sino que algo dejó de reconocer las
 * direcciones: una columna nueva, otra forma de guardar la dirección. En ese
 * caso no se borra nada y se avisa, porque un archivo borrado no vuelve.
 */
const TOPE_DE_UNA_VEZ = 0.6

/** Lo menos que tiene que haber en una bodega para que ese tope aplique. */
const BODEGA_PEQUENA = 10

export type Recogida = {
  borrados: number
  liberado: number
  /** Las bodegas que no se tocaron, y por qué. */
  detenidas: { bodega: string; sobran: number; de: number }[]
}

/**
 * Recoge la basura: borra de verdad los archivos que ya no usa nadie.
 *
 * Solo borra lo que no aparece escrito en ninguna parte de la base. Lo que
 * todavía se nombra en algún sitio no se toca, aunque sea viejo.
 */
export async function recogerBasura(
  { simular = false }: { simular?: boolean } = {},
): Promise<Recogida> {
  const sobran = await archivosSinDueno()
  const porBodega = new Map<string, Huerfano[]>()
  for (const a of sobran) {
    porBodega.set(a.bucket, [...(porBodega.get(a.bucket) ?? []), a])
  }

  // Cuántos archivos tiene cada bodega en total, para no vaciar ninguna.
  const { data: todas } = await supabaseAdmin.rpc('espacio_ocupado')
  const cuantosDe = new Map<string, number>(
    (((todas as any)?.bodegas ?? []) as any[])
      .map(b => [String(b.nombre), Number(b.cuantos ?? 0)]))

  const detenidas: Recogida['detenidas'] = []
  let borrados = 0, liberado = 0

  for (const [bodega, lista] of porBodega) {
    const total = cuantosDe.get(bodega) ?? lista.length
    if (total >= BODEGA_PEQUENA && lista.length / total > TOPE_DE_UNA_VEZ) {
      detenidas.push({ bodega, sobran: lista.length, de: total })
      continue
    }
    if (simular) {
      borrados += lista.length
      liberado += lista.reduce((n, a) => n + a.bytes, 0)
      continue
    }
    // De a cien, que es lo que acepta de una vez el almacenamiento.
    for (let i = 0; i < lista.length; i += 100) {
      const tanda = lista.slice(i, i + 100)
      const { error } = await supabaseAdmin.storage
        .from(bodega).remove(tanda.map(a => a.nombre))
      if (error) throw new Error(`no se pudo limpiar ${bodega}: ${error.message}`)
      borrados += tanda.length
      liberado += tanda.reduce((n, a) => n + a.bytes, 0)
    }
  }

  return { borrados, liberado, detenidas }
}


/**
 * Avisa por correo cuando el espacio cruza un escalón: la mitad, el setenta,
 * el noventa.
 *
 * Avisa una sola vez por escalón. Si después baja —porque se liberó espacio o
 * se amplió el plan— el escalón baja con él, y si vuelve a subir, vuelve a
 * avisar. Así no llega el mismo correo cada noche, pero tampoco se calla el
 * día que de verdad importa.
 */
export async function avisarSiSeLlena(): Promise<
  { avisado: boolean; escalon: number; a?: string; motivo?: string }
> {
  const medida = await medirEspacio()
  const escalon = medida.aviso?.desde ?? 0

  const { data: previo } = await supabaseAdmin
    .from('espacio_avisos').select('escalon').eq('id', true).maybeSingle()
  const antes = Number((previo as any)?.escalon ?? 0)

  const guardar = async () => {
    await supabaseAdmin.from('espacio_avisos')
      .upsert({ id: true, escalon, parte: medida.parte, avisado_en: new Date().toISOString() })
  }

  // Bajó o sigue igual: se deja anotado dónde va y no se escribe a nadie.
  if (escalon <= antes) { await guardar(); return { avisado: false, escalon } }

  const { data: quien } = await supabaseAdmin.from('users')
    .select('email, name').eq('role', 'superadmin')
    .is('retired_at', null).eq('active', true)
  const correos = ((quien ?? []) as any[])
    .map(u => String(u.email ?? '').trim()).filter(Boolean)
  if (!correos.length) { await guardar(); return { avisado: false, escalon, motivo: 'nadie a quien avisar' } }

  const pct = Math.round(medida.parte * 100)
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="margin:0 0 4px">${medida.aviso?.titulo ?? 'Almacenamiento'}</h2>
      <p style="font-size:28px;font-weight:800;margin:8px 0;color:${
        escalon >= 0.9 ? '#DC2626' : escalon >= 0.7 ? '#D97706' : '#2563EB'}">${pct}%</p>
      <p style="color:#444;line-height:1.5">${medida.aviso?.que ?? ''}</p>
      <table style="font-size:13px;color:#444;border-collapse:collapse;margin:12px 0">
        <tr><td style="padding:3px 12px 3px 0">Base de datos</td>
            <td><strong>${enTamano(medida.base.ocupa)}</strong> de ${enTamano(medida.base.tope)}</td></tr>
        <tr><td style="padding:3px 12px 3px 0">Archivos</td>
            <td><strong>${enTamano(medida.archivos.ocupa)}</strong> de ${enTamano(medida.archivos.tope)}</td></tr>
      </table>
      <p style="font-size:12px;color:#777">
        AgroSafe le escribe una sola vez por cada escalón —la mitad, el setenta,
        el noventa—, no todos los días.
      </p>
    </div>`

  let alguno = false
  for (const correo of correos) {
    const r = await enviarCorreo(correo,
      `AgroSafe · el almacenamiento va en ${pct}%`, html)
    if (r.enviado) alguno = true
  }
  await guardar()
  return { avisado: alguno, escalon, a: correos.join(', ') }
}
