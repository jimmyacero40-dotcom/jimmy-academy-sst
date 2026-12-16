import { supabaseAdmin as supabase } from '@/lib/supabase-admin'

/**
 * El cargo de una persona vive en un solo lugar: el texto de cargo de la hoja de
 * personal (users.cargo). El profesiograma no tiene otra copia: cada persona se
 * enlaza (users.cargo_id) con el cargo del catálogo que tenga el mismo nombre.
 * Estas funciones mantienen ese enlace cada vez que cambia el texto o el catálogo.
 */

/** Sin mayúsculas, tildes ni espacios dobles: así «Líder» y «LIDER » son el mismo cargo. */
export function normalizarCargo(texto: string | null | undefined): string {
  return (texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
}

export function cargoIdDeTexto(texto: string | null | undefined, catalogo: { id: string; nombre: string }[]): string | null {
  const buscado = normalizarCargo(texto)
  if (!buscado) return null
  return catalogo.find(c => normalizarCargo(c.nombre) === buscado)?.id ?? null
}

export async function catalogoDeEmpresa(companyId: string): Promise<{ id: string; nombre: string }[]> {
  const { data } = await supabase.from('salud_cargos').select('id, nombre').eq('company_id', companyId)
  return data ?? []
}

/** Enlaza una persona con el catálogo según el texto de su cargo. */
export async function vincularCargoUsuario(userId: string, texto: string | null | undefined): Promise<void> {
  const { data: persona } = await supabase.from('users').select('company_id').eq('id', userId).maybeSingle()
  if (!persona?.company_id) return
  const cargo_id = cargoIdDeTexto(texto, await catalogoDeEmpresa(persona.company_id))
  await supabase.from('users').update({ cargo_id }).eq('id', userId)
}

/** Enlaza a todos los trabajadores de la empresa. Devuelve cuántos cambiaron. */
export async function sincronizarCargosEmpresa(companyId: string): Promise<number> {
  const catalogo = await catalogoDeEmpresa(companyId)
  const { data: personas } = await supabase.from('users').select('id, cargo, cargo_id')
    .eq('company_id', companyId).eq('role', 'worker')
  let cambios = 0
  for (const p of personas ?? []) {
    const debeser = cargoIdDeTexto(p.cargo, catalogo)
    if (debeser === (p.cargo_id ?? null)) continue
    const { error } = await supabase.from('users').update({ cargo_id: debeser }).eq('id', p.id)
    if (!error) cambios++
  }
  return cambios
}
