import { insumosDeBotiquin } from './inspecciones'

/**
 * Lo que debe tener cada botiquín, tomado de los nombres de los insumos en el
 * AVC-FR42 («Curas (30 unidades)», «Tapabocas (10 unidades)»...). Si la hoja
 * cambia un número, se cambia aquí también.
 *
 * La unidad es la que la hoja nombra: «paquete» para las gasas y bajalenguas
 * (paquete x 20), «pares» para los guantes (10 pares). Por eso la cantidad
 * anotada en el inventario se cuenta en esa misma unidad.
 */
const IDEAL: Record<string, { ideal: number; unidad: string }> = {
  gasas: { ideal: 1, unidad: 'paquete' },
  esparadrapo: { ideal: 1, unidad: 'rollo' },
  bajalenguas: { ideal: 1, unidad: 'paquete' },
  guantes: { ideal: 10, unidad: 'pares' },
  venda_elastica_2: { ideal: 1, unidad: 'unidad' },
  venda_elastica_3: { ideal: 1, unidad: 'unidad' },
  venda_elastica_5: { ideal: 1, unidad: 'unidad' },
  venda_algodon_3: { ideal: 1, unidad: 'unidad' },
  venda_algodon_5: { ideal: 1, unidad: 'unidad' },
  yodopovidona: { ideal: 1, unidad: 'unidad' },
  solucion_salina: { ideal: 2, unidad: 'unidades' },
  termometro: { ideal: 1, unidad: 'unidad' },
  alcohol: { ideal: 1, unidad: 'unidad' },
  curas: { ideal: 30, unidad: 'unidades' },
  tapabocas: { ideal: 10, unidad: 'unidades' },
}

export type InsumoIdeal = { id: string; titulo: string; ideal: number; unidad: string }

/** Los insumos con su cantidad ideal. Un insumo sin ideal conocido no se alerta. */
export function dotacionIdeal(): InsumoIdeal[] {
  return insumosDeBotiquin()
    .filter(i => IDEAL[i.id])
    .map(i => ({ id: i.id, titulo: i.titulo, ...IDEAL[i.id] }))
}

export type EstadoInsumo = InsumoIdeal & {
  /** Lo que se anotó. Lo que no se anota se toma como cero: no lo tiene. */
  cantidad: number
  /** Cuánto hay que comprar para llegar al ideal. */
  falta: number
}

/**
 * Cada insumo del botiquín frente a su ideal. Lo que no se anotó cuenta como
 * cero: si no está anotado es porque no lo tiene, así que se compra completo.
 */
export function estadoDelBotiquin(datos: any): EstadoInsumo[] {
  const insumos = (datos?.insumos ?? {}) as Record<string, any>
  return dotacionIdeal().map(i => {
    const n = Number(insumos[i.id]?.cantidad)
    const cantidad = Number.isFinite(n) && n > 0 ? n : 0
    return { ...i, cantidad, falta: Math.max(0, i.ideal - cantidad) }
  })
}

/** Los insumos por debajo del ideal, con cuánto comprar de cada uno. */
export function alertasDelBotiquin(datos: any): { bajos: EstadoInsumo[] } {
  return { bajos: estadoDelBotiquin(datos).filter(e => e.falta > 0) }
}

export type RenglonCompra = InsumoIdeal & {
  /** Cuánto hay que comprar sumando todos los botiquines. */
  comprar: number
  /** En cuántos botiquines falta. */
  botiquines: number
}

/** La lista de compras para terminar de dotar: lo que falta de cada insumo en todos los botiquines activos. */
export function listaDeCompras(botiquines: { datos: any }[]): { renglones: RenglonCompra[] } {
  const renglones = new Map<string, RenglonCompra>(
    dotacionIdeal().map(i => [i.id, { ...i, comprar: 0, botiquines: 0 }]))
  for (const b of botiquines) {
    for (const e of estadoDelBotiquin(b.datos)) {
      if (e.falta <= 0) continue
      const r = renglones.get(e.id)!
      r.comprar += e.falta
      r.botiquines += 1
    }
  }
  return { renglones: [...renglones.values()].filter(r => r.comprar > 0) }
}
