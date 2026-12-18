import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { requierePermiso } from '@/lib/get-company'
import { exportarMatrizSalud, leerMatrizSalud, nombreDeTipo, type FilaExportar } from '@/lib/salud-matriz'
import { hoyBogota, sumarMesesISO, reemplazosDeExamenes } from '@/lib/salud'
import { publicarRecomendacionDelExamen } from '@/lib/salud-recomendacion-sync'

/**
 * La matriz de exámenes médicos en Excel. Bajarla sirve para copiarla al libro
 * de la empresa; subirla carga de vuelta lo que se escribió allí.
 *
 * Solo entran trabajadores activos en la descarga. En la subida se busca a cada
 * persona por cédula dentro de la empresa, y una fila que no cuadra se reporta
 * con su número de fila: no se inventa ni se adivina nada.
 */

const TAMANO_MAX = 5 * 1024 * 1024

export async function GET() {
  const { authorized, companyId } = await requierePermiso('sst.salud.ver')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const [usuarios, examenes] = await Promise.all([
    supabase.from('users').select('id, name, cedula, cargo, cargo_id')
      .eq('company_id', companyId).eq('role', 'worker').eq('active', true).is('retired_at', null),
    supabase.from('salud_examenes')
      .select('id, user_id, tipo, nombre, estado, fecha_realizado, vence, cargo, recomendaciones, accion, seguimiento')
      .eq('company_id', companyId).eq('estado', 'realizado').not('fecha_realizado', 'is', null),
  ])
  if (usuarios.error || examenes.error) {
    return NextResponse.json({ error: (usuarios.error || examenes.error)!.message }, { status: 500 })
  }

  // La periodicidad sale del cargo del profesiograma. Sin cargo, o si el examen
  // trae su propia fecha de próximo, no se calcula nada: la fecha que manda es la escrita.
  const { data: cargos } = await supabase.from('salud_cargos')
    .select('id, periodicidad_meses').eq('company_id', companyId)
  const mesesDeCargo = new Map((cargos ?? []).map((c: any) => [c.id, c.periodicidad_meses]))

  const persona = new Map((usuarios.data ?? []).map((u: any) => [u.id, u]))
  // Un examen reemplazado por otro del mismo tipo no sale como vencido.
  const reemplazos = reemplazosDeExamenes((examenes.data ?? []) as any[])
  const filas: FilaExportar[] = (examenes.data ?? [])
    .filter((e: any) => persona.has(e.user_id))
    .map((e: any) => {
      const u: any = persona.get(e.user_id)
      return {
        reemplazado_el: reemplazos.get(e.id) ?? null,
        nombre: u.name ?? '',
        cedula: String(u.cedula ?? '').replace(/\D/g, ''),
        cargo: e.cargo ?? u.cargo ?? null,
        fecha_realizado: String(e.fecha_realizado).slice(0, 10),
        tipo: e.tipo,
        nombre_examen: e.nombre || nombreDeTipo(e.tipo),
        vence: e.vence ? String(e.vence).slice(0, 10)
          : (u.cargo_id && mesesDeCargo.has(u.cargo_id) && e.fecha_realizado
            ? sumarMesesISO(String(e.fecha_realizado).slice(0, 10), mesesDeCargo.get(u.cargo_id))
            : null),
        recomendaciones: e.recomendaciones ?? null,
        accion: e.accion ?? null,
        seguimiento: e.seguimiento ?? null,
      }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.fecha_realizado.localeCompare(b.fecha_realizado))

  const buffer = await exportarMatrizSalud(filas)
  const nombre = `MATRIZ_EXAMENES_MEDICOS_${hoyBogota()}.xlsx`
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function POST(req: NextRequest) {
  const { authorized, companyId } = await requierePermiso('sst.salud.matriz.importar')
  if (!authorized || !companyId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo')
  if (!archivo || typeof archivo === 'string') return NextResponse.json({ error: 'Seleccione el archivo de la matriz' }, { status: 400 })
  if (!/\.xlsx$/i.test((archivo as File).name ?? '')) return NextResponse.json({ error: 'El archivo tiene que ser .xlsx' }, { status: 400 })
  if ((archivo as File).size > TAMANO_MAX) return NextResponse.json({ error: 'El archivo es muy grande (máximo 5 MB)' }, { status: 400 })

  let leida
  try {
    leida = await leerMatrizSalud(await (archivo as File).arrayBuffer())
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'No se pudo leer el archivo' }, { status: 400 })
  }

  const [usuarios, existentes] = await Promise.all([
    supabase.from('users').select('id, cedula').eq('company_id', companyId).eq('role', 'worker'),
    supabase.from('salud_examenes').select('id, user_id, tipo, fecha_realizado').eq('company_id', companyId),
  ])
  if (usuarios.error || existentes.error) {
    return NextResponse.json({ error: (usuarios.error || existentes.error)!.message }, { status: 500 })
  }

  const porCedula = new Map<string, string>()
  for (const u of usuarios.data ?? []) {
    const c = String(u.cedula ?? '').replace(/\D/g, '')
    if (c && !porCedula.has(c)) porCedula.set(c, u.id)
  }
  // Un examen se reconoce por persona, fecha y tipo: así una misma fila subida
  // dos veces actualiza en vez de duplicar.
  const porClave = new Map<string, string>()
  for (const e of existentes.data ?? []) {
    porClave.set(`${e.user_id}|${String(e.fecha_realizado).slice(0, 10)}|${e.tipo}`, e.id)
  }

  let creados = 0
  let actualizados = 0
  const omitidos = [...leida.errores]

  for (const f of leida.filas) {
    const userId = porCedula.get(f.cedula)
    if (!userId) { omitidos.push({ fila: f.fila, motivo: `La cédula ${f.cedula} no está en la empresa` }); continue }

    const clave = `${userId}|${f.fecha}|${f.tipo}`
    const datos = {
      cargo: f.cargo,
      tipo: f.tipo,
      nombre: f.tipo === 'otro' ? (f.nombreExamen || 'Otro') : nombreDeTipo(f.tipo),
      estado: 'realizado',
      fecha_realizado: f.fecha,
      vence: f.vence,
      recomendaciones: f.recomendaciones,
      accion: f.accion,
      seguimiento: f.seguimiento,
      updated_at: new Date().toISOString(),
    }

    const id = porClave.get(clave)
    if (id) {
      const { error } = await supabase.from('salud_examenes').update(datos).eq('id', id)
      if (error) { omitidos.push({ fila: f.fila, motivo: error.message }); continue }
      // Solo el examen vigente publica su recomendación; el historial es archivo.
      if (f.hoja === 'ACTIVOS') try { await publicarRecomendacionDelExamen({ companyId, userId, examenId: id, texto: f.recomendaciones }) }
      catch (e: any) { omitidos.push({ fila: f.fila, motivo: 'El examen se guardó, pero la recomendación no se publicó: ' + e.message }) }
      actualizados++
    } else {
      const { data, error } = await supabase.from('salud_examenes')
        .insert({ ...datos, company_id: companyId, user_id: userId })
        .select('id').single()
      if (error || !data) { omitidos.push({ fila: f.fila, motivo: error?.message ?? 'No se pudo guardar' }); continue }
      porClave.set(clave, data.id)
      if (f.hoja === 'ACTIVOS') try { await publicarRecomendacionDelExamen({ companyId, userId, examenId: data.id, texto: f.recomendaciones }) }
      catch (e: any) { omitidos.push({ fila: f.fila, motivo: 'El examen se guardó, pero la recomendación no se publicó: ' + e.message }) }
      creados++
    }
  }

  omitidos.sort((a, b) => a.fila - b.fila)
  return NextResponse.json({
    creados,
    actualizados,
    leidas: leida.filas.length,
    omitidos,
  })
}
