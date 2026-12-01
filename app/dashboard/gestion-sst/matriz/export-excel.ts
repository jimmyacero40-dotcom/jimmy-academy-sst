/**
 * La matriz, de vuelta a Excel.
 *
 * Mismas columnas y en el mismo orden que el AVC-MT08, para poder pegarla en
 * el archivo de siempre sin acomodar nada. Las de fórmula —días abierta, días
 * de atraso, antigüedad, alerta— se calculan al exportar: así el archivo sale
 * con las cuentas hechas aunque se abra en un computador sin las fórmulas.
 */

import {
  COLUMNAS, diasAbierta, diasAtraso, antiguedad, alertaDe,
  type Registro,
} from '@/lib/matriz'

export async function exportarMatrizExcel(registros: Registro[], empresa = '') {
  const XLSX = await import('xlsx')

  const encabezado = [
    ...COLUMNAS.map(c => c.titulo),
    'ASUNTO DEL RADAR',
    'DÍAS ABIERTA', 'DÍAS DE ATRASO', 'RANGO DE ANTIGÜEDAD', 'ALERTA GERENCIAL',
    'ÚLTIMO MOVIMIENTO', 'EDITADO EN LA PLATAFORMA',
  ]

  const filas = registros.map(r => {
    const alerta = alertaDe(r)
    return [
      ...COLUMNAS.map(c => {
        const v = (r as any)[c.campo]
        // La foto no viaja: viaja dónde está.
        if (c.campo === 'foto_antes' || c.campo === 'foto_despues') {
          return v || 'Fotografía en el registro de Excel'
        }
        return v ?? ''
      }),
      r.asunto ? `${r.asunto.codigo ?? ''} ${r.asunto.titulo}`.trim() : '',
      diasAbierta(r) ?? '',
      diasAtraso(r) || '',
      antiguedad(r) ?? '',
      alerta?.label ?? '',
      r.movido_at ? String(r.movido_at).slice(0, 10) : '',
      (r.editado_en_plataforma ?? []).length ? 'SÍ' : '',
    ]
  })

  const hoja = XLSX.utils.aoa_to_sheet([
    ['MATRIZ DE MEJORAS DEL SG-SST · AVC-MT08'],
    [empresa, `Corte al ${new Date().toLocaleDateString('es-CO')}`, `${registros.length} registros`],
    [],
    encabezado,
    ...filas,
  ])

  hoja['!cols'] = [
    { wch: 11 }, { wch: 12 }, { wch: 12 }, { wch: 26 }, { wch: 24 }, { wch: 52 },
    { wch: 26 }, { wch: 16 }, { wch: 52 }, { wch: 30 }, { wch: 14 }, { wch: 16 },
    { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 30 }, { wch: 34 }, { wch: 12 },
    { wch: 44 }, { wch: 34 }, { wch: 14 },
    { wch: 34 }, { wch: 13 }, { wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 16 }, { wch: 20 },
  ]
  // Los títulos quedan fijos al desplazarse: con veintiocho columnas, sin eso
  // uno no sabe qué está mirando.
  hoja['!freeze'] = { xSplit: '1', ySplit: '4' }

  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, 'MATRIZ DE MEJORAS')
  XLSX.writeFile(libro, `matriz_de_mejoras_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
