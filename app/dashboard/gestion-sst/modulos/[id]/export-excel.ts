import { textoCompleto, NOMBRE_TIPO, type Modulo, type Pregunta } from '@/lib/modulos'
import { tabular, type FilaModulo } from '@/lib/modulos-tabulacion'

/**
 * El Excel de un módulo, con todas las preguntas y todas las respuestas:
 *  1. Respuestas: una fila por trabajador y una columna por pregunta, en el
 *     orden del formulario. Las columnas van numeradas para que no se mezclen
 *     dos preguntas con títulos parecidos.
 *  2. Respuestas por pregunta: una fila por cada respuesta, con la pregunta,
 *     el trabajador y lo que contestó. Sirve para leer las abiertas seguidas.
 *  3. Tabulación: el conteo de cada opción y el promedio de las escalas.
 *  4. Participación: por área, finca y cargo.
 */
export async function exportarModuloExcel(
  modulo: Modulo | null, preguntas: Pregunta[], filas: FilaModulo[],
) {
  const _mod = await import('xlsx')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const XLSX = (_mod as any).default ?? _mod
  const t = tabular(filas, preguntas)
  const ordenadas = [...preguntas].sort((a, b) => a.orden - b.orden)
  const etiqueta = (p: Pregunta) => `${p.orden}. ${p.titulo}`.replace(/\s+/g, ' ').trim()
  const fecha = (s?: string | null) => (s ? new Date(s).toLocaleDateString('es-CO') : '')

  // 1. Respuestas (ancha)
  const ancha = filas.map(f => {
    const fila: Record<string, string | number> = {
      'TRABAJADOR': f.nombre, 'CÉDULA': f.cedula ?? '', 'CARGO': f.cargo ?? '', 'ÁREA': f.area ?? '',
      'FINCA / CENTRO': f.centro_trabajo ?? '', 'ESTADO': f.estado, 'RESPONDIÓ EL': fecha(f.enviado_at),
    }
    for (const p of ordenadas) fila[etiqueta(p)] = f.respuestas ? textoCompleto(p, f.respuestas) : ''
    return fila
  })
  const ws1 = XLSX.utils.json_to_sheet(ancha.length ? ancha : [{ 'SIN RESPUESTAS': '' }])
  ws1['!cols'] = [{ wch: 30 }, { wch: 14 }, { wch: 22 }, { wch: 20 }, { wch: 24 }, { wch: 12 }, { wch: 16 },
    ...ordenadas.map(() => ({ wch: 44 }))]

  // 2. Respuestas por pregunta (larga: una fila por respuesta)
  const larga: Record<string, string | number>[] = []
  for (const p of ordenadas) {
    for (const f of filas) {
      if (!f.respuestas) continue
      const txt = textoCompleto(p, f.respuestas)
      if (!txt) continue
      larga.push({ 'Nº': p.orden, 'PREGUNTA': p.titulo, 'TRABAJADOR': f.nombre, 'CÉDULA': f.cedula ?? '',
        'ÁREA': f.area ?? '', 'FINCA / CENTRO': f.centro_trabajo ?? '', 'RESPUESTA': txt })
    }
  }
  const ws2 = XLSX.utils.json_to_sheet(larga.length ? larga : [{ 'SIN RESPUESTAS': '' }])
  ws2['!cols'] = [{ wch: 5 }, { wch: 60 }, { wch: 30 }, { wch: 14 }, { wch: 20 }, { wch: 24 }, { wch: 70 }]

  // 3. Tabulación
  const tab: Record<string, string | number>[] = []
  for (const r of t.preguntas) {
    for (const c of r.conteos) {
      tab.push({ 'Nº': r.pregunta.orden, 'PREGUNTA': r.pregunta.titulo, 'TIPO': NOMBRE_TIPO[r.pregunta.tipo],
        'OPCIÓN': c.etiqueta, 'TRABAJADORES': c.n, '% DE LOS QUE RESPONDIERON': c.pct })
    }
    if (r.promedio !== null) {
      tab.push({ 'Nº': r.pregunta.orden, 'PREGUNTA': r.pregunta.titulo, 'TIPO': NOMBRE_TIPO[r.pregunta.tipo],
        'OPCIÓN': 'PROMEDIO', 'TRABAJADORES': r.promedio, '% DE LOS QUE RESPONDIERON': '' })
    }
  }
  const ws3 = XLSX.utils.json_to_sheet(tab.length ? tab : [{ 'SIN RESPUESTAS': '' }])
  ws3['!cols'] = [{ wch: 5 }, { wch: 60 }, { wch: 14 }, { wch: 40 }, { wch: 14 }, { wch: 26 }]

  // 4. Participación
  const ws4 = XLSX.utils.json_to_sheet([
    ...t.porArea.map(c => ({ 'CORTE': 'ÁREA', 'VALOR': c.etiqueta, 'RESPONDIERON': c.n, '%': c.pct })),
    ...t.porCentro.map(c => ({ 'CORTE': 'FINCA / CENTRO', 'VALOR': c.etiqueta, 'RESPONDIERON': c.n, '%': c.pct })),
    ...t.porCargo.map(c => ({ 'CORTE': 'CARGO', 'VALOR': c.etiqueta, 'RESPONDIERON': c.n, '%': c.pct })),
  ])
  ws4['!cols'] = [{ wch: 16 }, { wch: 40 }, { wch: 14 }, { wch: 10 }]

  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, ws1, 'Respuestas')
  XLSX.utils.book_append_sheet(libro, ws2, 'Respuestas por pregunta')
  XLSX.utils.book_append_sheet(libro, ws3, 'Tabulación')
  XLSX.utils.book_append_sheet(libro, ws4, 'Participación')
  XLSX.writeFile(libro, `${modulo?.nombre ?? 'MÓDULO'} ${modulo?.periodo ?? ''}.xlsx`)
}
