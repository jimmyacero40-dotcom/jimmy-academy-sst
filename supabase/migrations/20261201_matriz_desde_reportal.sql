-- Pasar un reporte de RePortal a la Matriz de Mejoras.
--
-- Lo que reporta un trabajador —un acto inseguro, una condición, una
-- sugerencia— termina siendo un hallazgo más de la matriz. Hasta ahora había
-- que volver a escribirlo a mano en el Excel.
--
-- Se guarda de qué reporte salió para no pasarlo dos veces y para poder volver
-- al reporte original, que es donde está lo que escribió el trabajador.

ALTER TABLE matriz_registros
  ADD COLUMN IF NOT EXISTS reporte_id uuid REFERENCES hse_reports(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS matriz_registros_reporte_idx
  ON matriz_registros (reporte_id) WHERE reporte_id IS NOT NULL;
