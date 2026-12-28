import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { getCurrentUser, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { mesDe, parecido, pesosDe, estaCerrado, type Registro } from '@/lib/matriz'
import { estadoReporteDesdeHallazgo } from '@/lib/seguimiento-reporte'
import { sellarRecibido } from '@/lib/recibir-reporte'
import { liberarRegistroDeInspeccion } from '@/lib/matriz-inspeccion-enlace'

export const dynamic = 'force-dynamic'

/**
 * La Matriz de Mejoras dentro de la plataforma.
 *
 * Aquí se consulta, se crea y se corrige cada hallazgo, y se agrupan varios en
 * un asunto del Radar.
 *
 * Lo que se corrige aquí queda marcado: la siguiente carga del PDF respeta
 * esos campos en vez de pisarlos. Sin eso, corregir un responsable en la
 * plataforma duraría hasta la próxima importación.
 */

async function soloSuperadmin() {
  const user = await getCurrentUser()
  return !user ? null : user
}

const CAMPOS = `id, numero, mes, fecha, zona, tarea, descripcion, origen, tipo_accion,
  propuesta, foto_antes, prioridad, fecha_solicitud, responsable, responsables_compartidos, fecha_compromiso,
  fecha_ejecucion, foto_despues, evidencia_cierre, estado, observaciones,
  resultado_verificacion, accion_eficaz, nota_interna, movido_at,
  editado_en_plataforma, origen_dato, reporte_id, responsable_id, etiqueta, created_at`

/** Lo que se puede escribir desde la plataforma. */
const EDITABLES = [
  'mes', 'fecha', 'zona', 'tarea', 'descripcion', 'origen', 'tipo_accion',
  'propuesta', 'foto_antes', 'prioridad', 'fecha_solicitud', 'responsable', 'responsables_compartidos',
  'fecha_compromiso', 'fecha_ejecucion', 'foto_despues', 'evidencia_cierre',
  'estado', 'observaciones', 'resultado_verificacion', 'accion_eficaz', 'nota_interna',
  // La cuenta a la que se le asigna, cuando el responsable no es solo un área
  // escrita: es lo que hace que le salga en «Mis acciones».
  'responsable_id',
  // Solo de la plataforma: no sale en el Excel ni la carga del PDF la toca.
  'etiqueta',
] as const

const FECHAS = new Set(['fecha', 'fecha_solicitud', 'fecha_compromiso', 'fecha_ejecucion'])

const limpiar = (campo: string, v: any): any => {
  if (campo === 'responsables_compartidos') {
    return Array.isArray(v) ? [...new Set(v.map((x: any) => String(x).trim()).filter(Boolean))] : []
  }
  if (v === null || v === undefined || v === '') return null
  if (campo === 'responsable_id') return String(v)
  if (campo === 'etiqueta') return String(v).trim().toUpperCase().slice(0, 120) || null
  if (FECHAS.has(campo)) return String(v).slice(0, 10)
  return String(v).trim().slice(0, 4000) || null
}

/**
 * Lo que ve el trabajador sigue a lo que pasa en la matriz.
 *
 * Él reportó y quiere saber en qué va. Como la gestión ocurre en el hallazgo,
 * el estado del reporte se deriva de ahí en vez de escribirse aparte: así no
 * hay forma de que digan cosas distintas.
 */
async function avisarAlReporte(numeros: string[], companyId: string | null) {
  if (!numeros.length) return
  const { data: enlaces } = await supabase
    .from('registro_reportes').select('reporte_id, numero').in('numero', numeros)
  if (!enlaces?.length) return

  let q = supabase.from('matriz_registros').select('numero, estado, responsable').in('numero', numeros)
  if (companyId) q = q.eq('company_id', companyId)
  const { data: hallazgos } = await q
  const porNumero = new Map((hallazgos ?? []).map((h: any) => [h.numero, h]))

  for (const e of enlaces) {
    const h = porNumero.get(e.numero)
    if (!h) continue
    await supabase.from('hse_reports').update({
      estado: estadoReporteDesdeHallazgo(h.estado, !!h.responsable),
      matriz_numero: e.numero,
      responsable_nombre: h.responsable ?? null,
      updated_at: new Date().toISOString(),
    }).eq('id', e.reporte_id)
  }
}

/**
 * Los asuntos del Radar que, tras tocar estos registros, se quedan sin
 * ninguno abierto —y que siguen abiertos ellos mismos—.
 */
async function asuntosQueQuedanSinPendientes(numeros: string[], companyId: string | null) {
  if (!numeros.length) return [] as any[]

  const { data: enlaces } = await supabase.from('asunto_registros')
    .select('asunto_id, numero').in('numero', numeros)
  const ids = [...new Set((enlaces ?? []).map((e: any) => e.asunto_id))]
  if (!ids.length) return []

  let qa = supabase.from('radar_asuntos').select('id, codigo, titulo, estado, situacion').in('id', ids)
  if (companyId) qa = qa.eq('company_id', companyId)
  const { data: asuntos } = await qa
  const vivos = (asuntos ?? []).filter((a: any) => a.estado !== 'cerrado')
  if (!vivos.length) return []

  // Todos los registros de esos asuntos, para ver si queda alguno abierto.
  const { data: todos } = await supabase.from('asunto_registros')
    .select('asunto_id, numero').in('asunto_id', vivos.map((a: any) => a.id))
  const deAsunto = new Map<string, string[]>()
  for (const t of todos ?? []) {
    if (!deAsunto.has(t.asunto_id)) deAsunto.set(t.asunto_id, [])
    deAsunto.get(t.asunto_id)!.push(t.numero)
  }
  const todosNumeros = [...new Set((todos ?? []).map((t: any) => t.numero))]
  const { data: regs } = todosNumeros.length
    ? await supabase.from('matriz_registros').select('numero, estado').in('numero', todosNumeros)
    : { data: [] as any[] }
  const estadoDe = new Map((regs ?? []).map((r: any) => [r.numero, r.estado]))

  return vivos
    .map((a: any) => {
      const suyos = deAsunto.get(a.id) ?? []
      const abiertos = suyos.filter(n => !estaCerrado(estadoDe.get(n)))
      return { ...a, total: suyos.length, abiertos: abiertos.length }
    })
    .filter((a: any) => a.total > 0 && a.abiertos === 0)
    .map((a: any) => ({
      id: a.id, codigo: a.codigo, titulo: a.titulo,
      situacion: a.situacion, total: a.total,
    }))
}

export async function GET() {
  const autorizacion = await requierePermiso('radar.ver')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  let q = supabase.from('matriz_registros').select(CAMPOS)
  if (companyId) q = q.eq('company_id', companyId)
  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // A qué asunto pertenece cada uno, para verlo en la misma tabla.
  const [{ data: enlaces }, { data: asuntos }] = await Promise.all([
    supabase.from('asunto_registros').select('asunto_id, numero'),
    companyId
      ? supabase.from('radar_asuntos').select('id, codigo, titulo').eq('company_id', companyId)
      : supabase.from('radar_asuntos').select('id, codigo, titulo'),
  ])
  const asuntoDe = new Map((asuntos ?? []).map((a: any) => [a.id, a]))
  const delNumero = new Map<string, any>()
  for (const e of enlaces ?? []) {
    const a = asuntoDe.get(e.asunto_id)
    if (a) delNumero.set(e.numero, a)
  }

  // El consecutivo siguiente, para registrar un hallazgo nuevo sin pensarlo.
  const numeros = (data ?? []).map((r: any) => Number(String(r.numero).replace(/\D/g, ''))).filter(Number.isFinite)
  const siguiente = `R-${String((numeros.length ? Math.max(...numeros) : 0) + 1).padStart(2, '0')}`

  // Lo que reportó la gente en RePortal y todavía no es un hallazgo de la
  // matriz. Es trabajo pendiente: alguien avisó de algo y no ha entrado al
  // sistema de mejoras.
  const { data: enlazados } = await supabase.from('registro_reportes').select('reporte_id, numero')
  const yaPasados = new Set((enlazados ?? []).map((e: any) => e.reporte_id))
  const numeroDelReporte = new Map((enlazados ?? []).map((e: any) => [e.reporte_id, e.numero]))
  let qrep = supabase.from('hse_reports')
    .select('id, codigo, fecha_reporte, lugar, area, tipos, descripcion, acciones_inmediatas, sugerencia_mejora, estado, responsable_nombre, created_at')
    .neq('estado', 'borrador')
    .order('created_at', { ascending: false })
  if (companyId) qrep = qrep.eq('company_id', companyId)
  const { data: reportes } = await qrep

  const reportesDe = new Map<string, string[]>()
  for (const e of enlazados ?? []) {
    if (!reportesDe.has(e.numero)) reportesDe.set(e.numero, [])
    reportesDe.get(e.numero)!.push(e.reporte_id)
  }
  const codigoDe = new Map((reportes ?? []).map((r: any) => [r.id, r.codigo]))

  // Qué palabras valen, según lo raras que sean en esta matriz.
  const pesos = pesosDe((data ?? []) as Registro[])

  return NextResponse.json({
    reportesPendientes: (reportes ?? [])
      .filter((r: any) => !yaPasados.has(r.id))
      .map((r: any) => {
        const comoRegistro = {
          descripcion: r.descripcion, propuesta: r.sugerencia_mejora,
          // El lugar entra al texto que se compara, no solo como zona: el
          // trabajador escribe ahí la mitad de lo que pasa —«falta de puentes
          // frente a los bloques»— y perderlo es perder la pista.
          tarea: [Array.isArray(r.tipos) ? r.tipos.join(' ') : '', r.lugar ?? ''].join(' ').trim() || null,
          zona: (r.lugar || r.area || '')?.toUpperCase() || null,
          origen: 'REPORTE DE CONDICIÓN INSEGURA', responsable: null,
        } as Registro

        // A qué se parece de lo que ya está abierto. Dos trabajadores
        // reportando lo mismo con días de diferencia no son dos hallazgos.
        const parecidos = (data ?? [])
          .filter((x: any) => !estaCerrado(x.estado))
          .map((x: any) => ({ registro: x, puntaje: Math.round(parecido(comoRegistro, x as Registro, pesos) * 100) }))
          // Un reporte de celular trae tres o cuatro palabras: exigirle un
          // parecido alto es no avisar nunca. Se muestra desde 12 y se dice
          // que es para revisar, no que sea lo mismo.
          .filter((x: any) => x.puntaje >= 12)
          .sort((a: any, b: any) => b.puntaje - a.puntaje)
          .slice(0, 3)
          .map((x: any) => ({
            numero: x.registro.numero, puntaje: x.puntaje,
            descripcion: x.registro.descripcion, zona: x.registro.zona,
            estado: x.registro.estado, responsable: x.registro.responsable,
          }))

        return {
          id: r.id, codigo: r.codigo, fecha: r.fecha_reporte ?? String(r.created_at ?? '').slice(0, 10),
          lugar: r.lugar, area: r.area, tipos: r.tipos ?? [], descripcion: r.descripcion,
          sugerencia: r.sugerencia_mejora, estado: r.estado, parecidos,
        }
      }),
    registros: (data ?? [])
      .map((r: any) => ({
        ...r,
        asunto: delNumero.get(r.numero) ?? null,
        reportes: (reportesDe.get(r.numero) ?? []).map(id => ({ id, codigo: codigoDe.get(id) ?? null })),
      }))
      .sort((a: any, b: any) =>
        Number(String(b.numero).replace(/\D/g, '')) - Number(String(a.numero).replace(/\D/g, ''))),
    asuntos: asuntos ?? [],
    siguiente,
  })
}

/** Registrar un hallazgo nuevo desde la plataforma. */
export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))
  const numero = String(b.numero ?? '').trim().toUpperCase()
  if (!numero) return NextResponse.json({ error: 'Falta el número de registro' }, { status: 400 })
  if (!String(b.descripcion ?? '').trim()) {
    return NextResponse.json({ error: 'Escriba la descripción de la condición' }, { status: 400 })
  }

  const fila: Record<string, any> = { company_id: companyId, numero, origen_dato: 'plataforma' }
  for (const campo of EDITABLES) fila[campo] = limpiar(campo, b[campo])
  if (b.reporte_id) fila.reporte_id = String(b.reporte_id)
  fila.mes = fila.mes || mesDe(fila.fecha)
  fila.estado = fila.estado || 'ABIERTA'
  // Nació aquí, así que todo lo suyo es de aquí.
  fila.editado_en_plataforma = [...EDITABLES]
  fila.creado_por = user.id
  fila.creado_por_nombre = user.name ?? null
  fila.editado_por_nombre = user.name ?? null
  fila.editado_at = new Date().toISOString()
  fila.movido_at = new Date().toISOString()

  const { data, error } = await supabase.from('matriz_registros').insert(fila).select(CAMPOS).single()
  if (!error && b.reporte_id) {
    // Quien lo pasa a la matriz es quien lo recibió: queda su nombre y su firma.
    await sellarRecibido(String(b.reporte_id), user as any)
    await supabase.from('registro_reportes').upsert({
      reporte_id: String(b.reporte_id), company_id: companyId, numero,
      adjuntado_por_nombre: user.name ?? null,
    })
    await avisarAlReporte([numero], companyId)
  }
  if (error) {
    const repetido = /duplicate key/i.test(error.message)
    return NextResponse.json({
      error: repetido ? `Ya existe un registro ${numero}` : error.message,
    }, { status: repetido ? 409 : 500 })
  }
  return NextResponse.json(data, { status: 201 })
}

/** Corregir un registro, y de paso llevarlo a un asunto. */
export async function PATCH(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const b = await req.json().catch(() => ({}))

  /**
   * Combinar hallazgos que son el mismo.
   *
   * R-170 y R-180 son la misma mesa, reportada dos veces con nombres
   * distintos. Gestionarlos aparte es hacer dos veces el trabajo y después
   * cerrar uno a medias.
   *
   * El que sobrevive es el de número más bajo: es el que lleva más tiempo
   * abierto y el que la gerencia ya tiene en el Radar. Los otros NO se borran
   * —la matriz es un registro que se audita y en el Excel siguen existiendo—:
   * se cierran diciendo a cuál se unieron, y lo suyo se pasa al que queda: los
   * reportes de la gente, el asunto del Radar y su descripción y propuesta,
   * que van a las observaciones para que no se pierda lo que alguien escribió.
   */
  if (Array.isArray(b.combinar) && b.combinar.length >= 2) {
    const nums: string[] = [...new Set<string>(b.combinar.map((n: any) => String(n).toUpperCase()))]
    const valor = (n: string) => Number(n.replace(/\D/g, '')) || 9999
    const queda = String(b.en ?? '').toUpperCase() || nums.slice().sort((x, y) => valor(x) - valor(y))[0]
    const absorbidos = nums.filter(n => n !== queda)
    if (!nums.includes(queda)) {
      return NextResponse.json({ error: 'El hallazgo que queda tiene que ser uno de los marcados' }, { status: 400 })
    }

    let qt = supabase.from('matriz_registros')
      .select('numero, observaciones, descripcion, propuesta').in('numero', nums)
    if (companyId) qt = qt.eq('company_id', companyId)
    const { data: filas } = await qt
    const porNumero = new Map((filas ?? []).map((f: any) => [f.numero, f]))
    const destino = porNumero.get(queda)
    if (!destino) return NextResponse.json({ error: `No existe ${queda}` }, { status: 404 })

    const lineas: string[] = []
    for (const n of absorbidos) {
      const f = porNumero.get(n)
      if (!f) continue
      lineas.push(`Se unió ${n}: ${[f.descripcion, f.propuesta].filter(Boolean).join(' · ')}`
        .replace(/\s+/g, ' ').trim())

      // Los reportes de la gente siguen al hallazgo que queda.
      await supabase.from('registro_reportes').update({ numero: queda }).eq('numero', n)

      // Y si estaba en un asunto del Radar, el que queda hereda ese asunto.
      const { data: enAsunto } = await supabase.from('asunto_registros')
        .select('asunto_id').eq('numero', n)
      for (const a of enAsunto ?? []) {
        await supabase.from('asunto_registros')
          .upsert({ asunto_id: a.asunto_id, numero: queda }, { onConflict: 'asunto_id,numero' })
          .select()
      }
      await supabase.from('asunto_registros').delete().eq('numero', n)

      let qc = supabase.from('matriz_registros').update({
        estado: 'CERRADA',
        observaciones: [porNumero.get(n)?.observaciones, `Se unió a ${queda}: es el mismo hallazgo.`]
          .filter(Boolean).join('\n'),
        movido_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        editado_por_nombre: user.name ?? null,
        editado_at: new Date().toISOString(),
      }).eq('numero', n)
      if (companyId) qc = qc.eq('company_id', companyId)
      await qc
    }

    let qu = supabase.from('matriz_registros').update({
      observaciones: [destino.observaciones, ...lineas].filter(Boolean).join('\n'),
      movido_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      editado_por_nombre: user.name ?? null,
      editado_at: new Date().toISOString(),
    }).eq('numero', queda)
    if (companyId) qu = qu.eq('company_id', companyId)
    await qu

    await avisarAlReporte([queda], companyId)
    return NextResponse.json({ ok: true, queda, absorbidos })
  }

  /**
   * Adjuntar un reporte a un hallazgo que ya existe.
   *
   * Dos trabajadores reportan lo mismo con días de diferencia: eso no son dos
   * hallazgos. El segundo se adjunta al que está abierto y queda la constancia
   * de que alguien más lo reportó, con su fecha.
   */
  if (b.adjuntar_reporte && b.numero) {
    const numero = String(b.numero).toUpperCase()
    const { data: rep } = await supabase.from('hse_reports')
      .select('id, codigo, fecha_reporte, descripcion, created_at')
      .eq('id', b.adjuntar_reporte).maybeSingle()
    if (!rep) return NextResponse.json({ error: 'Ese reporte no existe' }, { status: 404 })

    const { error: eEnlace } = await supabase.from('registro_reportes').upsert({
      reporte_id: rep.id, company_id: companyId, numero,
      adjuntado_por_nombre: user.name ?? null,
    })
    if (eEnlace) return NextResponse.json({ error: eEnlace.message }, { status: 500 })

    // Se deja escrito en el hallazgo: vuelve a pasar, y eso es información.
    let qh = supabase.from('matriz_registros').select('observaciones').eq('numero', numero)
    if (companyId) qh = qh.eq('company_id', companyId)
    const { data: h } = await qh.maybeSingle()
    const fecha = String(rep.fecha_reporte ?? rep.created_at ?? '').slice(0, 10)
    const linea = `Reporte ${rep.codigo ?? ''} del ${fecha}: ${rep.descripcion ?? ''}`.replace(/\s+/g, ' ').trim()
    let qu = supabase.from('matriz_registros').update({
      observaciones: [h?.observaciones, linea].filter(Boolean).join('\n'),
      movido_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('numero', numero)
    if (companyId) qu = qu.eq('company_id', companyId)
    await qu

    // Adjuntarlo a un hallazgo abierto también es recibirlo.
    await sellarRecibido(String(b.adjuntar_reporte), user as any)
    await avisarAlReporte([numero], companyId)
    return NextResponse.json({ ok: true, numero })
  }

  const numeros: string[] = Array.isArray(b.numeros)
    ? b.numeros.map((n: any) => String(n).toUpperCase())
    : b.numero ? [String(b.numero).toUpperCase()] : []
  if (!numeros.length) return NextResponse.json({ error: 'Registro no indicado' }, { status: 400 })

  // ── Llevarlos a un asunto (o sacarlos) ──
  if (b.asunto_id !== undefined) {
    await supabase.from('asunto_registros').delete().in('numero', numeros)
    if (b.asunto_id) {
      await supabase.from('asunto_registros')
        .upsert(numeros.map(n => ({ asunto_id: b.asunto_id, numero: n })))
    }
  }

  // ── Corregir campos ──
  const cambios: Record<string, any> = {}
  for (const campo of EDITABLES) {
    if (b[campo] !== undefined) cambios[campo] = limpiar(campo, b[campo])
  }

  if (Object.keys(cambios).length) {
    if (cambios.fecha && b.mes === undefined) cambios.mes = mesDe(cambios.fecha)
    cambios.updated_at = new Date().toISOString()
    cambios.editado_at = new Date().toISOString()
    cambios.editado_por_nombre = user.name ?? null
    // Corregir algo es moverlo: cuenta como actividad del asunto.
    cambios.movido_at = new Date().toISOString()

    // Se anota qué se tocó aquí, para que la próxima carga del PDF no lo pise.
    let q = supabase.from('matriz_registros')
      .select('numero, editado_en_plataforma, fecha_compromiso, compromiso_historial')
      .in('numero', numeros)
    if (companyId) q = q.eq('company_id', companyId)
    const { data: previos } = await q

    for (const p of previos ?? []) {
      const marcados = new Set<string>([...(p.editado_en_plataforma ?? []), ...Object.keys(cambios)
        .filter(c => (EDITABLES as readonly string[]).includes(c))])

      // La fecha de compromiso deja rastro también cuando la mueve SST. A
      // quien gestiona la tarea solo se le permite moverla una vez, y
      // entonces viene a pedirle a SST una nueva: si ese cambio no quedara
      // escrito, en el rastro aparecería una fecha que nadie puso.
      const extra: Record<string, any> = {}
      if (cambios.fecha_compromiso !== undefined
        && String(cambios.fecha_compromiso ?? '') !== String((p as any).fecha_compromiso ?? '')) {
        extra.compromiso_historial = [...(((p as any).compromiso_historial as any[]) ?? []), {
          fecha: cambios.fecha_compromiso,
          anterior: (p as any).fecha_compromiso ?? null,
          por: user.name ?? 'SST', por_id: user.id,
          at: new Date().toISOString(),
          motivo: String(b.motivo_fecha ?? '').trim() || 'La cambió SST',
        }]
      }

      let qu = supabase.from('matriz_registros')
        .update({ ...cambios, ...extra, editado_en_plataforma: [...marcados] })
        .eq('numero', p.numero)
      if (companyId) qu = qu.eq('company_id', companyId)
      const { error } = await qu
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }
  }

  await avisarAlReporte(numeros, companyId)

  /*
   * ¿Este cierre dejó algún asunto del Radar sin materia prima?
   *
   * Un asunto vive de sus hallazgos. Cuando se cierra el último, el asunto se
   * queda abierto sin nada pendiente debajo: en el informe sigue pidiéndole
   * una decisión a gerencia sobre algo que ya se resolvió. Nadie se acuerda de
   * ir al Radar a cerrarlo, así que se avisa aquí, que es donde la persona
   * está en ese momento.
   */
  const sinPendientes = await asuntosQueQuedanSinPendientes(numeros, companyId)

  let q = supabase.from('matriz_registros').select(CAMPOS).in('numero', numeros)
  if (companyId) q = q.eq('company_id', companyId)
  const { data } = await q
  return NextResponse.json({ registros: data ?? [], sinPendientes })
}

/** Borrar un registro creado aquí. Lo que vino del PDF se borra en el Excel. */
export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('radar.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const user = await soloSuperadmin()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const companyId = await getActiveCompanyId()

  const numero = (req.nextUrl.searchParams.get('numero') ?? '').toUpperCase()
  if (!numero) return NextResponse.json({ error: 'numero requerido' }, { status: 400 })

  let q = supabase.from('matriz_registros').select('id, origen, origen_dato').eq('numero', numero)
  if (companyId) q = q.eq('company_id', companyId)
  const { data: r } = await q.maybeSingle()
  if (!r) return NextResponse.json({ error: 'No existe' }, { status: 404 })

  // Se borra sin importar el origen. Si vino del Excel y se vuelve a subir el PDF de la
  // matriz, la carga lo trae de vuelta; eso lo advierte la pantalla antes de borrar.
  if (companyId) await liberarRegistroDeInspeccion(companyId, { id: (r as any).id, numero, origen: (r as any).origen })
  await supabase.from('asunto_registros').delete().eq('numero', numero)
  let qd = supabase.from('matriz_registros').delete().eq('numero', numero)
  if (companyId) qd = qd.eq('company_id', companyId)
  const { error } = await qd
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
