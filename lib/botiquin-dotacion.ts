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
  /** Lo contado, o null si nadie lo ha anotado todavía. */
  cantidad: number | null
  /** Cuánto falta para llegar al ideal. Cero si está completo o no se ha contado. */
  falta: number
}

/** Cada insumo del botiquín frente a su ideal, con lo que falta. */
export function estadoDelBotiquin(datos: any): EstadoInsumo[] {
  const insumos = (datos?.insumos ?? {}) as Record<string, any>
  return dotacionIdeal().map(i => {
    const crudo = insumos[i.id]?.cantidad
    const cantidad = crudo === undefined || crudo === null || crudo === '' ? null : Number(crudo)
    const falta = cantidad === null || !Number.isFinite(cantidad) ? 0 : Math.max(0, i.ideal - cantidad)
    return { ...i, cantidad: cantidad !== null && Number.isFinite(cantidad) ? cantidad : null, falta }
  })
}

/** Los insumos por debajo del ideal, y cuántos no se han contado. */
export function alertasDelBotiquin(datos: any): { bajos: EstadoInsumo[]; sinContar: number } {
  const estado = estadoDelBotiquin(datos)
  return {
    bajos: estado.filter(e => e.falta > 0),
    sinContar: estado.filter(e => e.cantidad === null).length,
  }
}

export type RenglonCompra = InsumoIdeal & {
  /** Cuánto hay que comprar sumando todos los botiquines contados. */
  comprar: number
  /** En cuántos botiquines falta. */
  botiquines: number
}

/**
 * La lista de compras para terminar de dotar: lo que falta de cada insumo en
 * todos los botiquines activos. Un botiquín sin contar en un insumo no entra:
 * no se sabe si le falta, y comprar a ciegas sería adivinar.
 */
export function listaDeCompras(botiquines: { datos: any }[]): { renglones: RenglonCompra[]; botiquinesSinContar: number } {
  const renglones = new Map<string, RenglonCompra>(
    dotacionIdeal().map(i => [i.id, { ...i, comprar: 0, botiquines: 0 }]))
  let botiquinesSinContar = 0
  for (const b of botiquines) {
    const estado = estadoDelBotiquin(b.datos)
    if (estado.some(e => e.cantidad === null)) botiquinesSinContar++
    for (const e of estado) {
      if (e.falta <= 0) continue
      const r = renglones.get(e.id)!
      r.comprar += e.falta
      r.botiquines += 1
    }
  }
  return {
    renglones: [...renglones.values()].filter(r => r.comprar > 0),
    botiquinesSinContar,
  }
}
