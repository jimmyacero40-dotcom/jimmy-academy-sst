import type { Fila } from '@/lib/peligros-tabulacion'
import { PREGUNTAS } from '@/lib/peligros'
import { respuestasDe } from '@/lib/peligros-analisis'

/**
 * Las respuestas en CSV, una fila por trabajador y una columna por pregunta,
 * como las exporta Google Forms. Separador «;» y BOM para que Excel en
 * español lo abra con las columnas bien separadas.
 */
export function exportarRespuestasCSV(filas: Fila[], periodo: number) {
  const enviados = filas
    .filter(f => f.estado === 'Participó' && f.participacion)
    .sort((a, b) => (a.nombre ?? '').localeCompare(b.nombre ?? ''))

  const cabecera = ['Marca temporal', 'Trabajador', 'Cédula', 'Área', 'Cargo', 'Centro de trabajo',
    ...PREGUNTAS.map(q => `${q.n}. ${q.titulo}`)]

  const filasCsv = enviados.map(f => {
    const r = respuestasDe(f)
    const fecha = f.enviado_at ? new Date(f.enviado_at).toLocaleString('es-CO') : ''
    return [fecha, f.nombre ?? '', f.cedula ?? '', f.area ?? '', f.cargo ?? '', f.centro_trabajo ?? '',
      ...r.map(x => (x.respuesta === '—' ? '' : x.respuesta))]
  })

  const celda = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
  const csv = '﻿' + [cabecera, ...filasCsv].map(fila => fila.map(celda).join(';')).join('\r\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `respuestas-peligros-${periodo}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
