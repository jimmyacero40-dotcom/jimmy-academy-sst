import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

/*
 * Nunca servir datos de caché.
 *
 * Next guarda las respuestas de `fetch` hechas en el servidor, y como
 * supabase-js consulta por `fetch`, una ruta podía responder con lo que había
 * en la base hace rato: un registro recién borrado seguía apareciendo y uno
 * recién creado no se veía. `dynamic = 'force-dynamic'` no lo evita, porque
 * ese ajuste es para la página, no para las consultas que salen de ella.
 */
export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
  global: {
    fetch: (url, opciones) => fetch(url, { ...opciones, cache: 'no-store' }),
  },
})
