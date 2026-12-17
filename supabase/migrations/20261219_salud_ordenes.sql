-- Órdenes de examen médico ocupacional que Talento Humano envía a una IPS para
-- personas que va a contratar (o ya contrató). Cada orden tiene un número
-- consecutivo por empresa. No se borran: quedan como registro de lo solicitado.

CREATE TABLE IF NOT EXISTS salud_ordenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  numero integer NOT NULL,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  prestador text NOT NULL,
  tipo text NOT NULL,
  cargo text,
  examenes jsonb NOT NULL DEFAULT '[]'::jsonb,
  personas jsonb NOT NULL DEFAULT '[]'::jsonb,
  notas text,
  creado_por uuid,
  creado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, numero)
);
