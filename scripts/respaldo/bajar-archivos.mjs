// Copia de los archivos de Supabase Storage a una carpeta local, para subirla a
// Cloudflare R2. Recorre todos los baldes que existan, sin lista fija, así que
// un balde nuevo queda respaldado sin tocar este archivo.
//
// Uso:  node scripts/respaldo/bajar-archivos.mjs <carpeta-destino> [--simular]
//   --simular  solo cuenta los archivos de cada balde, sin bajarlos.
//
// Variables: SUPABASE_URL (o NEXT_PUBLIC_SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from '@supabase/supabase-js'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

const destino = resolve(process.argv[2] ?? 'respaldo/archivos')
const simular = process.argv.includes('--simular')
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
const clave = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !clave) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(1)
}

const supa = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } })
const PAGINA = 1000

/** Repite una operación ante fallos de red: en una tarea nocturna no debe caerse por un corte breve. */
async function reintentar(nombre, fn, intentos = 4) {
  let ultimo
  for (let i = 1; i <= intentos; i++) {
    try {
      return await fn()
    } catch (e) {
      ultimo = e
      if (i < intentos) await new Promise(r => setTimeout(r, 2000 * i))
    }
  }
  throw new Error(`${nombre}: ${ultimo?.message ?? ultimo}`)
}

/** Todos los archivos de un balde, entrando en las carpetas. */
async function listar(balde, carpeta = '') {
  const archivos = []
  let offset = 0
  for (;;) {
    const { data, error } = await reintentar(`${balde}/${carpeta}`, () => supa.storage.from(balde).list(carpeta, {
      limit: PAGINA, offset, sortBy: { column: 'name', order: 'asc' },
    }).then(r => { if (r.error) throw new Error(r.error.message); return r }))
    if (!data?.length) break
    for (const item of data) {
      const ruta = carpeta ? `${carpeta}/${item.name}` : item.name
      // En Storage, una carpeta no tiene id; un archivo sí.
      if (item.id === null) archivos.push(...(await listar(balde, ruta)))
      else archivos.push({ ruta, tamano: Number(item.metadata?.size ?? 0) })
    }
    if (data.length < PAGINA) break
    offset += data.length
  }
  return archivos
}

/** Ejecuta fn sobre los elementos con n trabajos a la vez. */
async function enLotes(items, n, fn) {
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const item = items[i++]
      await fn(item)
    }
  }))
}

const { data: baldes, error: errBaldes } = await supa.storage.listBuckets()
if (errBaldes) {
  console.error(`No se pudieron listar los baldes: ${errBaldes.message}`)
  process.exit(1)
}

let total = 0
let bytes = 0
const fallos = []

for (const balde of baldes ?? []) {
  const archivos = await listar(balde.name)
  const tam = archivos.reduce((a, f) => a + f.tamano, 0)
  console.log(`${balde.name}: ${archivos.length} archivo(s), ${(tam / 1024 / 1024).toFixed(1)} MB`)
  total += archivos.length
  bytes += tam
  if (simular) continue

  await enLotes(archivos, 4, async (f) => {
    try {
      const data = await reintentar(f.ruta, async () => {
        const r = await supa.storage.from(balde.name).download(f.ruta)
        if (r.error || !r.data) throw new Error(r.error?.message ?? 'sin datos')
        return r.data
      })
      const ruta = join(destino, balde.name, f.ruta)
      await mkdir(dirname(ruta), { recursive: true })
      await writeFile(ruta, Buffer.from(await data.arrayBuffer()))
    } catch (e) {
      fallos.push(`${balde.name}/${f.ruta}: ${e.message}`)
    }
  })
}

console.log(`Total: ${total} archivo(s), ${(bytes / 1024 / 1024).toFixed(1)} MB${simular ? ' (simulación, no se bajó nada)' : ''}`)

if (fallos.length) {
  console.error(`${fallos.length} archivo(s) no se pudieron bajar:`)
  for (const f of fallos.slice(0, 20)) console.error(' - ' + f)
  process.exit(1)
}
