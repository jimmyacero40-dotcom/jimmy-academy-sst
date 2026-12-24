import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { isAdminOrSuper, getActiveCompanyId, requierePermiso } from '@/lib/get-company'
import { sugerirTema } from '@/lib/temas'
import { borrarDeBodega, imagenesDelCurso } from '@/lib/bodega'

export async function GET() {
  const companyId = await getActiveCompanyId()

  const cols = 'id, title, category, duration, description, temario, status, due, slides_count, questions_count, color, file_name, created_by, company_id, valid_from, valid_until, created_at, cover_url, tema, obligatorio, portada_manual, peligros'
  let query = supabase.from('trainings').select(cols).order('created_at', { ascending: false })
  if (companyId) query = query.eq('company_id', companyId)

  let { data, error } = await query

  if (error && error.message.includes('timeout')) {
    const retry = await query
    data = retry.data
    error = retry.error
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Inscritos y completados salen de las inscripciones de verdad. La columna
  // guardada en trainings no la actualiza nada al asignar, y se quedaba en 0
  // para todos los cursos aunque tuvieran decenas de personas.
  const lista = (data || []) as any[]
  const ids = lista.map(t => t.id)
  const conteo = new Map<number, { enrolled: number; completed: number }>()
  if (ids.length) {
    // Por páginas: Supabase devuelve como mucho 1000 filas por consulta.
    const PAGINA = 1000
    for (let desde = 0; ; desde += PAGINA) {
      const { data: filas, error: errInsc } = await supabase
        .from('enrollments')
        .select('training_id, status, users!inner(retired_at)')
        .in('training_id', ids)
        .is('users.retired_at', null)
        .order('id', { ascending: true })
        .range(desde, desde + PAGINA - 1)
      if (errInsc || !filas) break
      for (const f of filas as any[]) {
        const c = conteo.get(f.training_id) ?? { enrolled: 0, completed: 0 }
        c.enrolled++
        if (f.status === 'completed') c.completed++
        conteo.set(f.training_id, c)
      }
      if (filas.length < PAGINA) break
    }
  }
  return NextResponse.json(lista.map(t => ({
    ...t,
    enrolled: conteo.get(t.id)?.enrolled ?? 0,
    completed: conteo.get(t.id)?.completed ?? 0,
  })))
}

export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('formacion.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, user, companyId } = await isAdminOrSuper('formacion.crear')
  if (!authorized || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (!companyId) return NextResponse.json({ error: 'Selecciona una empresa primero' }, { status: 400 })

  const body = await req.json()
  const { title, category, duration, description, status, due, slides_count, questions_count, cover_url, color, file_name, valid_from, valid_until, tema, obligatorio } = body

  if (!title?.trim()) return NextResponse.json({ error: 'Título requerido' }, { status: 400 })

  // Los títulos van en mayúscula para que se vean parejos en la biblioteca, en
  // las listas de asistencia y en los certificados.
  const tituloNormalizado = title.trim().toUpperCase()

  const { data: training, error } = await supabase
    .from('trainings')
    .insert({
      title: tituloNormalizado,
      category: category || 'Obligatorio',
      duration: duration || '8h',
      description: description || `Capacitación: ${tituloNormalizado}`,
      status: status || 'activo',
      due: due || new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      slides_count: slides_count || 0,
      questions_count: questions_count || 5,
      cover_url: cover_url || null,
      color: color || null,
      file_name: file_name || null,
      created_by: user.id,
      company_id: companyId,
      valid_from: valid_from || null,
      valid_until: valid_until || null,
      // Si no dicen el tema, se propone uno leyendo el título: más vale una
      // propuesta revisable que dejarlo todo en el mismo cajón.
      tema: tema || sugerirTema(tituloNormalizado, description),
      obligatorio: obligatorio ?? (category === 'Obligatorio'),
      // Peligros GTC 45: solo texto de la lista, sin valores sueltos.
      peligros: Array.isArray(body.peligros) ? body.peligros.filter((x: unknown) => typeof x === 'string' && x.trim()).map((x: string) => x.trim()) : [],
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(training, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const autorizacion = await requierePermiso('formacion.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('formacion.editar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id, ...updates } = await req.json()
  if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })
  if (typeof updates.title === 'string') updates.title = updates.title.trim().toUpperCase()

  let query = supabase.from('trainings').update(updates).eq('id', id)
  if (companyId) query = query.eq('company_id', companyId)

  const { data, error } = await query.select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('formacion.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('formacion.eliminar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  // Las imágenes del curso se anotan antes: una vez borrada la fila, ya no
  // hay cómo saber cuáles eran, y se quedarían ocupando la bodega.
  const viejas = await imagenesDelCurso(parseInt(id))

  let query = supabase.from('trainings').delete().eq('id', parseInt(id))
  if (companyId) query = query.eq('company_id', companyId)

  const { error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await borrarDeBodega(viejas)
  return NextResponse.json({ success: true })
}
