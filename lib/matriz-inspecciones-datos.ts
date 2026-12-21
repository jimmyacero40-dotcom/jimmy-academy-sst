// La matriz de inspecciones del Excel «COMPONENTE INSPECCIONES AVC.xlsx».
// Se copió tal cual del Excel: textos, frecuencias y meses salen de las hojas
// «Periodicidad Inspecciones» (2026) y «Cronograma 2027» (2027). Si el Excel
// cambia, se vuelve a generar desde él; no se reescribe a mano.
//
// El número de inspección no es consecutivo (no hay un 6): se conserva igual
// que en el Excel. Los meses van de 1 (enero) a 12 (diciembre).

import type { FilaMatriz } from './matriz-inspecciones'

type SemillaFila = Omit<FilaMatriz, 'frecuencia_id'>

export const MATRIZ_SEMILLA: Record<number, SemillaFila[]> = {
  2026: [
    {
      "n": 1,
      "inspeccion": "INSPECCIÓN A BOTIQUINES DE EMERGENCIA",
      "frecuencia": "Mensual",
      "formato": "AVC-FR42 FORMATO DE INSPECCIÓN A BOTIQUINES DE EMERGENCIA.xlsx",
      "aplicado_a": "Todos los botiquines ubicados en oficinas, áreas operativas, vehículos, invernaderos y demás frentes de trabajo.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 2,
      "inspeccion": "INSPECCIONES DE CAMILLAS",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR34 FORMATO INSPECCIONES DE CAMILLAS.xlsx",
      "aplicado_a": "Todas las camillas destinadas para atención de emergencias en las instalaciones de la empresa.",
      "meses": [
        8,
        11
      ]
    },
    {
      "n": 3,
      "inspeccion": "INSPECCIÓN A EXTINTORES",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR20 FORMATO DE INSPECCIÓN A EXTINTORES.xlsx",
      "aplicado_a": "Todos los extintores instalados en oficinas, almacenes, casetas, invernaderos, vehículos y demás áreas de la empresa.",
      "meses": [
        8,
        10,
        12
      ]
    },
    {
      "n": 4,
      "inspeccion": "INSPECCIÓN DE ACTIVIDADES EN CAMPO",
      "frecuencia": "Semanal",
      "formato": "AVC-FR33 FORMATO INSPECCIÓN DE ACTIVIDADES EN CAMPO.xlsx",
      "aplicado_a": "Actividades ejecutadas en cultivos, invernaderos y demás áreas de las fincas por parte de contratistas",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 5,
      "inspeccion": "OBSERVACIÓN BASADA EN EL COMPORTAMIENTO (OBC)",
      "frecuencia": "Quincenal",
      "formato": "AVC-FR32 FORMATO DE OBSERVACIÓN BASADA EN EL COMPORTAMIENTO (OBC).xlsx",
      "aplicado_a": "Comportamientos y prácticas de los trabajadores durante la ejecución de sus actividades en todas las áreas de la empresa.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 7,
      "inspeccion": "INSPECCIONES NO PLANEADAS SG-SST",
      "frecuencia": "Aleatoria",
      "formato": "AVC-FR31 FORMATO DE INSPECCIONES NO PLANEADAS SG-SST.xlsx",
      "aplicado_a": "Cualquier área, proceso, equipo o actividad donde se identifique una condición o acto que requiera verificación inmediata.",
      "meses": []
    },
    {
      "n": 8,
      "inspeccion": "INSPECCIÓN PUNTOS ECOLÓGICOS",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR30 FORMATO DE INSPECCIÓN PUNTOS ECOLÓGICOS.xlsx",
      "aplicado_a": "Todos los puntos ecológicos y áreas destinadas para la segregación y almacenamiento temporal de residuos.",
      "meses": [
        8,
        10,
        12
      ]
    },
    {
      "n": 9,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN OFICINAS Y ZONAS COMUNES",
      "frecuencia": "Mensual",
      "formato": "AVC-FR29 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN OFICINAS Y ZONAS COMUNES.xlsx",
      "aplicado_a": "Oficinas administrativas, comedores, baterías sanitarias, pasillos, parqueaderos y demás zonas comunes.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 10,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN INVERNADEROS",
      "frecuencia": "Mensual (invernaderos al azar)",
      "formato": "AVC-FR28 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN INVERNADEROS.xlsx",
      "aplicado_a": "Todos los invernaderos destinados a la producción agrícola.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 11,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN CASETAS",
      "frecuencia": "Mensual",
      "formato": "AVC-FR27 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN CASETAS.xlsx",
      "aplicado_a": "Casetas de fertirriego, preparación de mezclas, bombeo, almacenamiento y demás casetas operativas.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 12,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN ALMACÉN",
      "frecuencia": "Mensual",
      "formato": "AVC-FR26 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN ALMACEN.xlsx",
      "aplicado_a": "Almacenes de insumos, herramientas, repuestos, productos químicos y materiales.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 13,
      "inspeccion": "INSPECCIÓN EPP",
      "frecuencia": "Mensual",
      "formato": "AVC-FR25 FORMATO DE INSPECCIÓN EPP.xlsx",
      "aplicado_a": "Elementos de protección personal suministrados a trabajadores propios durante la ejecución de sus actividades.",
      "meses": [
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 14,
      "inspeccion": "INSPECCIÓN DUCHAS Y LAVAOJOS DE EMERGENCIA",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR24 FORMATO DE INSPECCIÓN DUCHAS Y LAVAOJOS DE EMERGENCIA.xlsx",
      "aplicado_a": "Duchas y estaciones lavaojos instaladas en áreas con riesgo de exposición a sustancias químicas.",
      "meses": [
        8,
        10,
        12
      ]
    },
    {
      "n": 15,
      "inspeccion": "INSPECCIÓN DE SEÑALIZACIÓN",
      "frecuencia": "Semestral",
      "formato": "AVC-FR23 FORMATO DE INSPECCIÓN DE SEÑALIZACIÓN.xlsx",
      "aplicado_a": "Señales de seguridad, rutas de evacuación, demarcaciones y avisos instalados en las instalaciones de la empresa.",
      "meses": [
        8
      ]
    },
    {
      "n": 16,
      "inspeccion": "INSPECCIÓN A TIJERAS DE PODAR",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR22 FORMATO DE INSPECCIÓN A TIJERAS DE PODAR.xlsx",
      "aplicado_a": "Tijeras de podar utilizadas en las labores agrícolas de cultivo y mantenimiento.",
      "meses": [
        8,
        10,
        12
      ]
    },
    {
      "n": 17,
      "inspeccion": "INSPECCIÓN A RESERVORIOS",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR21 FORMATO DE INSPECCIÓN A RESERVORIOS.xlsx",
      "aplicado_a": "Todos los reservorios de agua y sus zonas perimetrales.",
      "meses": [
        8,
        11
      ]
    },
    {
      "n": 18,
      "inspeccion": "INSPECCIÓN A KIT DE DERRAMES",
      "frecuencia": "Bimensual",
      "formato": "",
      "aplicado_a": "Todos los kits de derrame que hay en finca",
      "meses": [
        8,
        10,
        12
      ]
    }
  ],
  2027: [
    {
      "n": 1,
      "inspeccion": "INSPECCIÓN A BOTIQUINES DE EMERGENCIA",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR42 FORMATO DE INSPECCIÓN A BOTIQUINES DE EMERGENCIA.xlsx",
      "aplicado_a": "Todos los botiquines ubicados en oficinas, áreas operativas, vehículos, invernaderos y demás frentes de trabajo.",
      "meses": [
        2,
        4,
        6,
        8,
        10,
        12
      ]
    },
    {
      "n": 2,
      "inspeccion": "INSPECCIONES DE CAMILLAS",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR34 FORMATO INSPECCIONES DE CAMILLAS.xlsx",
      "aplicado_a": "Todas las camillas destinadas para atención de emergencias en las instalaciones de la empresa.",
      "meses": [
        2,
        5,
        8,
        11
      ]
    },
    {
      "n": 3,
      "inspeccion": "INSPECCIÓN A EXTINTORES",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR20 FORMATO DE INSPECCIÓN A EXTINTORES.xlsx",
      "aplicado_a": "Todos los extintores instalados en oficinas, almacenes, casetas, invernaderos, vehículos y demás áreas de la empresa.",
      "meses": [
        2,
        5,
        8,
        11
      ]
    },
    {
      "n": 4,
      "inspeccion": "INSPECCIÓN DE ACTIVIDADES EN CAMPO",
      "frecuencia": "Semanal",
      "formato": "AVC-FR33 FORMATO INSPECCIÓN DE ACTIVIDADES EN CAMPO.xlsx",
      "aplicado_a": "Actividades ejecutadas en cultivos, invernaderos y demás áreas de las fincas por parte de contratistas",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 5,
      "inspeccion": "OBSERVACIÓN BASADA EN EL COMPORTAMIENTO (OBC)",
      "frecuencia": "Mensual",
      "formato": "AVC-FR32 FORMATO DE OBSERVACIÓN BASADA EN EL COMPORTAMIENTO (OBC).xlsx",
      "aplicado_a": "Comportamientos y prácticas de los trabajadores durante la ejecución de sus actividades en todas las áreas de la empresa.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 7,
      "inspeccion": "INSPECCIONES NO PLANEADAS SG-SST",
      "frecuencia": "Aleatoria",
      "formato": "AVC-FR31 FORMATO DE INSPECCIONES NO PLANEADAS SG-SST.xlsx",
      "aplicado_a": "Cualquier área, proceso, equipo o actividad donde se identifique una condición o acto que requiera verificación inmediata.",
      "meses": []
    },
    {
      "n": 8,
      "inspeccion": "INSPECCIÓN PUNTOS ECOLÓGICOS",
      "frecuencia": "Bimensual",
      "formato": "AVC-FR30 FORMATO DE INSPECCIÓN PUNTOS ECOLÓGICOS.xlsx",
      "aplicado_a": "Todos los puntos ecológicos y áreas destinadas para la segregación y almacenamiento temporal de residuos.",
      "meses": [
        2,
        4,
        6,
        8,
        10,
        12
      ]
    },
    {
      "n": 9,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN OFICINAS Y ZONAS COMUNES",
      "frecuencia": "Mensual",
      "formato": "AVC-FR29 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN OFICINAS Y ZONAS COMUNES.xlsx",
      "aplicado_a": "Oficinas administrativas, comedores, baterías sanitarias, pasillos, parqueaderos y demás zonas comunes.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 10,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN INVERNADEROS",
      "frecuencia": "Mensual (invernaderos al azar)",
      "formato": "AVC-FR28 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN INVERNADEROS.xlsx",
      "aplicado_a": "Todos los invernaderos destinados a la producción agrícola.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 11,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN CASETAS",
      "frecuencia": "Mensual",
      "formato": "AVC-FR27 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN CASETAS.xlsx",
      "aplicado_a": "Casetas de fertirriego, preparación de mezclas, bombeo, almacenamiento y demás casetas operativas.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 12,
      "inspeccion": "INSPECCIÓN INTEGRAL DE SEGURIDAD EN ALMACÉN",
      "frecuencia": "Mensual",
      "formato": "AVC-FR26 FORMATO DE INSPECCIÓN INTEGRAL DE SEGURIDAD EN ALMACEN.xlsx",
      "aplicado_a": "Almacenes de insumos, herramientas, repuestos, productos químicos y materiales.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 13,
      "inspeccion": "INSPECCIÓN EPP",
      "frecuencia": "Mensual",
      "formato": "AVC-FR25 FORMATO DE INSPECCIÓN EPP.xlsx",
      "aplicado_a": "Elementos de protección personal suministrados a trabajadores propios durante la ejecución de sus actividades.",
      "meses": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    },
    {
      "n": 14,
      "inspeccion": "INSPECCIÓN DUCHAS Y LAVAOJOS DE EMERGENCIA",
      "frecuencia": "trimestral",
      "formato": "AVC-FR24 FORMATO DE INSPECCIÓN DUCHAS Y LAVAOJOS DE EMERGENCIA.xlsx",
      "aplicado_a": "Duchas y estaciones lavaojos instaladas en áreas con riesgo de exposición a sustancias químicas.",
      "meses": [
        2,
        5,
        8,
        11
      ]
    },
    {
      "n": 15,
      "inspeccion": "INSPECCIÓN DE SEÑALIZACIÓN",
      "frecuencia": "Semestral",
      "formato": "AVC-FR23 FORMATO DE INSPECCIÓN DE SEÑALIZACIÓN.xlsx",
      "aplicado_a": "Señales de seguridad, rutas de evacuación, demarcaciones y avisos instalados en las instalaciones de la empresa.",
      "meses": [
        2,
        8
      ]
    },
    {
      "n": 16,
      "inspeccion": "INSPECCIÓN A TIJERAS DE PODAR",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR22 FORMATO DE INSPECCIÓN A TIJERAS DE PODAR.xlsx",
      "aplicado_a": "Tijeras de podar utilizadas en las labores agrícolas de cultivo y mantenimiento.",
      "meses": [
        2,
        5,
        8,
        11
      ]
    },
    {
      "n": 17,
      "inspeccion": "INSPECCIÓN A RESERVORIOS",
      "frecuencia": "Trimestral",
      "formato": "AVC-FR21 FORMATO DE INSPECCIÓN A RESERVORIOS.xlsx",
      "aplicado_a": "Todos los reservorios de agua y sus zonas perimetrales.",
      "meses": [
        2,
        5,
        8,
        11
      ]
    },
    {
      "n": 18,
      "inspeccion": "INSPECCIÓN A KIT DE DERRAMES",
      "frecuencia": "Trimestral",
      "formato": "",
      "aplicado_a": "Todos los kits de derrame que hay en finca",
      "meses": [
        2,
        5,
        8,
        11
      ]
    }
  ],
}
