-- Los hallazgos de las inspecciones, antes de entrar a la Matriz de Mejoras.
-- Al cerrar una inspección, cada no conforme llega aquí (pendiente). Quien
-- revisa puede unir varios que se parecen (por ejemplo, los extintores) en un
-- solo hallazgo, editar el texto y descartar lo que no aplica. Solo al aprobar
-- se crea el registro en la matriz, y el número queda en el elemento.

CREATE TABLE IF NOT EXISTS inspeccion_hallazgos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inspeccion_id uuid REFERENCES inspecciones(id) ON DELETE CASCADE,
  inspeccion_item_id uuid REFERENCES inspeccion_items(id) ON DELETE CASCADE,
  criterio_id text NOT NULL,
  formato_codigo text,
  consecutivo text,
  tarea text,
  zona text,
  descripcion text NOT NULL,
  responsable text,
  fecha date,
  grupo uuid,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobado', 'descartado')),
  matriz_numero text,
  matriz_registro_id uuid,
  revisado_por_nombre text,
  revisado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (inspeccion_item_id, criterio_id)
);

CREATE INDEX IF NOT EXISTS inspeccion_hallazgos_empresa_estado
  ON inspeccion_hallazgos (company_id, estado);
