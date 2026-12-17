import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-admin'
import { isAdminOrSuper, requierePermiso } from '@/lib/get-company'

// El portero necesita leer las áreas para registrar ingresos; crearlas o
// editarlas sigue siendo exclusivo de administración.
export async function GET() {
  const { authorized, companyId } = await requierePermiso('personal.ver', 'accesos.ingreso', 'accesos.salida')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  let query = supabase
    .from('areas')
    .select('id, name, description, color, company_id, created_at')
    .order('name')
  if (companyId) query = query.eq('company_id', companyId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(req: NextRequest) {
  const autorizacion = await requierePermiso('organizacion.crear')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('organizacion.crear')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (!companyId) return NextResponse.json({ error: 'Selecciona una empresa primero' }, { status: 400 })

  const { name, description, color } = await req.json()
  if (!name?.trim()) return NextResponse.json({ error: 'El nombre es requerido' }, { status: 400 })

  const { data, error } = await supabase
    .from('areas')
    .insert({ name: name.trim(), description: description?.trim() || null, color: color || '#3B82F6', company_id: companyId })
    .select('id, name, description, color, company_id, created_at')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const autorizacion = await requierePermiso('organizacion.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('organizacion.editar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id, name, description, color } = await req.json()
  if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  let query = supabase
    .from('areas')
    .update({ name: name?.trim(), description: description?.trim() || null, color })
    .eq('id', id)
  if (companyId) query = query.eq('company_id', companyId)

  const { data, error } = await query.select('id, name, description, color, company_id, created_at').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const autorizacion = await requierePermiso('organizacion.eliminar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const { authorized, companyId } = await isAdminOrSuper('organizacion.eliminar')
  if (!authorized) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id } = await req.json()
  if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  // La llave se pone en nulo sola al borrar el área, pero el texto se queda.
  // Si no se limpia, esa gente queda con un área escrita que ya no existe:
  // se ve con área en la lista de personas y como "sin área" en todo lo que
  // cuenta por la llave. Se limpia antes de borrar, mientras se sabe a quién.
  let aLimpiar = supabase.from('users').update({ area: '' }).eq('area_id', id)
  if (companyId) aLimpiar = aLimpiar.eq('company_id', companyId)
  await aLimpiar

  let query = supabase.from('areas').delete().eq('id', id)
  if (companyId) query = query.eq('company_id', companyId)

  const { error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
