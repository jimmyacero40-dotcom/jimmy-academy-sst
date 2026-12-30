-- Observación basada en el comportamiento (AVC-FR32).
-- Una fila por hoja diligenciada. El consecutivo lo pone la plataforma (FR32-2026-001).
-- Los puntajes son seis, uno por categoría, cada uno 0, 1 o 2; el total es su suma.

CREATE TABLE IF NOT EXISTS obc_observaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  consecutivo text NOT NULL,
  fecha date NOT NULL,
  hora text,
  tipo_actividad text CHECK (tipo_actividad IN ('operativa', 'administrativa', 'mantenimiento', 'otra')),
  otra_actividad text,
  descripcion_actividad text NOT NULL,
  observado_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  observado_nombre text NOT NULL,
  observado_cargo text,
  area_proceso text,
  lugar_exacto text,
  observador_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  observador_nombre text NOT NULL,
  observador_cargo text,
  puntajes smallint[] NOT NULL CHECK (array_length(puntajes, 1) = 6),
  observaciones text[] NOT NULL DEFAULT '{}',
  total smallint NOT NULL CHECK (total BETWEEN 0 AND 12),
  nivel text NOT NULL CHECK (nivel IN ('adecuado', 'oportunidad', 'intervencion')),
  intervenciones text[] NOT NULL DEFAULT '{}',
  mensaje_clave text,
  respuesta_compromiso text,
  firma_observador text,
  firma_observado text,
  firma_observado_origen text CHECK (firma_observado_origen IN ('registrada', 'dibujada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE (company_id, consecutivo)
);

CREATE INDEX IF NOT EXISTS obc_observaciones_company_fecha
  ON obc_observaciones (company_id, fecha DESC);
