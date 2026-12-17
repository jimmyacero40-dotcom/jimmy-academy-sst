import { requierePermiso } from '@/lib/get-company'
import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const autorizacion = await requierePermiso('formacion.editar')
  if (!autorizacion.authorized) return NextResponse.json({ error: 'No tiene permiso para esta acción' }, { status: 403 })
  const trainingId = parseInt(params.id)
  const { error } = await supabaseAdmin
    .from('training_blocks')
    .delete()
    .eq('training_id', trainingId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
