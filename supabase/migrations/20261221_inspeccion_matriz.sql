-- La matriz de inspecciones por año: los meses en que toca cada inspección.
-- Sin filas para un año, la plataforma usa lo que trae el Excel. Al guardar
-- cambios, se guarda el año entero (los meses de cada inspección), así el
-- Excel nunca tiene que volver a leerse para mostrar lo que se acordó.

CREATE TABLE IF NOT EXISTS inspeccion_matriz (
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  anio integer NOT NULL,
  filas jsonb NOT NULL DEFAULT '[]'::jsonb,
  actualizado_por_nombre text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, anio)
);
