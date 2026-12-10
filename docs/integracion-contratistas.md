# Qué debe mandar Gestión de Contratistas

Para que un hallazgo de inspección llegue bien a la Matriz de Mejoras.

## El problema que esto resuelve

Un ítem de una lista de chequeo tiene **cuatro datos distintos**, y hasta
ahora llegaban revueltos en dos campos:

- El **requisito** —«Se delimita el área (conos, cinta, sirenas)»— llegaba
  como `descripcion`. Está escrito en positivo: dice qué se exigía, no qué
  falló. En la matriz se lee como si el hallazgo fuera que las cosas están
  bien.
- Lo que el **inspector vio** —«En especial en el bloque 7, donde está el
  módulo sin señalización»— llegaba pegado al final de `propuesta`, que es
  el otro campo.

El resultado: la descripción de la condición no decía qué no cumplió, y la
propuesta traía dos cosas mezcladas.

## El envío

`POST /api/integracion/hallazgos`

Cabecera: `Authorization: Bearer <INTEGRACION_SECRET>`

```json
{
  "hallazgos": [
    {
      "external_id": "d9c360ae-0bfe-431d-aed5-d54bc3f65694",
      "contratista_nit": "900123456",
      "contratista_nombre": "CONSTRUCTORA EJEMPLO S.A.S.",
      "inspeccion_id": "...",
      "inspeccion_fecha": "2026-12-09",
      "zona": "FINCA BLUE ESMERALDA - BLOQUE 7",
      "inspector": "Nombre de quien inspeccionó",

      "item": "4.2",
      "respuesta": "NO CUMPLE",
      "criterio": "Se delimita el área (conos, cinta, sirenas, avisos, barricadas)",
      "observacion": "El módulo del bloque 7 está sin señalización ni delimitación",
      "propuesta": "Instalar y mantener la señalización y delimitación del área de trabajo",

      "evidencia": "url de la foto"
    }
  ]
}
```

## Los cuatro campos del ítem

| Campo | Qué es | Ejemplo |
|---|---|---|
| `criterio` | El requisito, tal como está escrito en la lista de chequeo. Va en positivo, no se cambia. | `Se delimita el área (conos, cinta, sirenas, avisos, barricadas)` |
| `observacion` | **Lo que el inspector escribió**: qué vio, dónde, en qué equipo. Es el dato de lo que no cumplió. | `El módulo del bloque 7 está sin señalización` |
| `respuesta` | Cómo se respondió el ítem. | `NO CUMPLE`, `CUMPLE PARCIAL` |
| `item` | El numeral dentro del formato. | `4.2` |

Y aparte:

| Campo | Qué es |
|---|---|
| `propuesta` | **Solo** lo que se propone para mejorar. Sin la coletilla del caso concreto: eso va en `observacion`. |

## Qué arma la plataforma con eso

La descripción de la condición se construye de lo más concreto a lo más
general. Con el ejemplo de arriba queda:

> **No cumple (ítem 4.2):** Se delimita el área (conos, cinta, sirenas,
> avisos, barricadas). El módulo del bloque 7 está sin señalización ni
> delimitación.

Y la propuesta queda limpia:

> Instalar y mantener la señalización y delimitación del área de trabajo.

## Mientras tanto

Los cuatro campos son **opcionales**. Si se sigue mandando solo `descripcion`,
esa se trata como el criterio y queda «No cumple: \<lo que se mandó\>». Nada se
rompe; simplemente la descripción no tendrá el detalle de lo que el inspector
vio, que es lo que de verdad sirve para corregir.

## Un defecto detectado

En el hallazgo que entró como **R-184**, el requisito y la propuesta no
corresponden al mismo ítem: el requisito habla de almacenamiento seguro de
materiales y la propuesta es de bloqueo y etiquetado (LOTO). Parece que el
emparejamiento se hizo por la palabra «etiquetado». Vale la pena revisar cómo
se escoge la propuesta de cada ítem del lado de Gestión de Contratistas.

## Reenviar no duplica

El envío es idempotente por `external_id`. Reenviar el mismo hallazgo
devuelve su estado actual y no crea otro registro ni pisa lo que SST ya haya
decidido. Para corregir un hallazgo ya enviado hay que mandarlo con otro
`external_id`, o corregirlo en la bandeja antes de pasarlo a la matriz.
