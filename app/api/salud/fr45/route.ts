import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { BLOQUES_CARGO, EXAMENES_CARGO, ETIQUETA_EXAMEN_CARGO, hoyBogota } from '@/lib/salud'
import { generarFR45 } from '@/lib/fr45'

/**
 * El formato AVC-FR45 de un examen, en PDF. Sale con las recomendaciones que
 * están en la matriz y, si el trabajador ya las firmó, con su firma.
 *
 * La firma solo se pone si lo firmado es exactamente el texto que sale ahora en
 * el formato: si la matriz cambió después de firmar, el formato sale sin firma
 * hasta que el trabajador firme la nueva versión.
 */

/** El bloque del profesiograma que corresponde al tipo de examen. */
const BLOQUE_DE_TIPO: Record<string, string> = {
  ingreso: 'ingreso',
  periodico: 'periodico',
  cambio_ocupacion: 'cambio_ocupacion',
  reintegro: 'reintegro',
  retiro: 'egreso',
}

export async function GET(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const examenId = req.nextUrl.searchParams.get('examen_id')
  if (!examenId) return NextResponse.json({ error: 'Falta el examen' }, { status: 400 })

  const { data: examen } = await supabase.from('salud_examenes')
    .select('id, user_id, tipo, nombre, fecha_realizado, prestador, concepto, recomendaciones')
    .eq('id', examenId).eq('company_id', companyId).maybeSingle()
  if (!examen) return NextResponse.json({ error: 'Ese examen no existe' }, { status: 404 })
  const texto = (examen.recomendaciones ?? '').trim()
  if (!texto) return NextResponse.json({ error: 'Este examen no tiene recomendaciones que llevar al formato' }, { status: 400 })
  if (!examen.fecha_realizado) return NextResponse.json({ error: 'El examen necesita su fecha de realización' }, { status: 400 })

  const { data: persona } = await supabase.from('users')
    .select('name, cedula, cargo_id').eq('id', examen.user_id).eq('company_id', companyId).eq('role', 'worker').maybeSingle()
  if (!persona) return NextResponse.json({ error: 'Ese trabajador no existe en la empresa' }, { status: 404 })

  // Los exámenes que se le practicaron: los que el profesiograma pone en ese bloque para su cargo.
  const bloque = BLOQUE_DE_TIPO[examen.tipo]
  let examenesRealizados: string[] = []
  if (persona.cargo_id && bloque) {
    const { data: lista } = await supabase.from('salud_cargo_examenes')
      .select('examen').eq('cargo_id', persona.cargo_id).eq('bloque', bloque)
    const marcados = new Set((lista ?? []).map((x: any) => x.examen))
    examenesRealizados = EXAMENES_CARGO.filter(e => marcados.has(e.id)).map(e => ETIQUETA_EXAMEN_CARGO[e.id])
  }

  // La recomendación vigente: la más reciente de ese examen.
  const { data: vigente } = await supabase.from('salud_recomendaciones')
    .select('estado, texto, firma, firma_imagen_huella, firmada_at, firmada_nombre, firma_huella, firma_ip')
    .eq('examen_id', examen.id).eq('company_id', companyId)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  const firmada = vigente && ['firmada', 'cumplida', 'no_aplica'].includes(vigente.estado)
    && (vigente.firma || vigente.firma_imagen_huella) && vigente.texto.trim() === texto
  // Las firmas anteriores traen su imagen en la recomendación; las nuevas, en salud_firmas_imagen.
  let imagenFirma: string | null = firmada ? (vigente!.firma ?? null) : null
  if (firmada && !imagenFirma && vigente!.firma_imagen_huella) {
    const { data: copia } = await supabase.from('salud_firmas_imagen').select('imagen')
      .eq('huella', vigente!.firma_imagen_huella).maybeSingle()
    imagenFirma = copia?.imagen ?? null
  }
  const firma = firmada && imagenFirma ? {
    dataUrl: imagenFirma,
    firmadaAt: vigente!.firmada_at as string,
    firmadaNombre: vigente!.firmada_nombre ?? null,
    huella: vigente!.firma_huella ?? null,
    ip: vigente!.firma_ip ?? null,
  } : null

  const buffer = await generarFR45({
    trabajador: { nombre: persona.name ?? '', cedula: persona.cedula ?? null },
    examen: {
      tipo: examen.tipo,
      nombre: examen.nombre ?? '',
      fecha: String(examen.fecha_realizado).slice(0, 10),
      prestador: examen.prestador ?? null,
      concepto: examen.concepto ?? null,
      recomendaciones: texto,
    },
    examenesRealizados: examenesRealizados.length ? examenesRealizados : [examen.nombre],
    firma,
    emision: hoyBogota(),
  })

  // Se entrega de una vez: el PDF no se guarda en ningún lado.
  // El nombre del archivo es "Rec Medicas <nombre del colaborador>": sin caracteres que
  // Windows no admite, y solo latín (la cabecera HTTP no admite otros).
  const colaborador = String(persona.name ?? '')
    .replace(/[\\/:*?"<>|]/g, '-').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '').replace(/\s+/g, ' ').trim()
  const nombre = `Rec Medicas ${colaborador || 'sin nombre'}.pdf`
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
