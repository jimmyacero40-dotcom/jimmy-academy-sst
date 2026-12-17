-- IPS (prestadores de exámenes médicos ocupacionales) registradas por la empresa.
-- El examen escoge una IPS de esta lista. Se desactiva en vez de borrarse, para
-- no perder el nombre con que se hicieron exámenes anteriores.

CREATE TABLE IF NOT EXISTS salud_prestadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0 AND length(nombre) <= 160),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, nombre)
);

-- La IPS que ya aparecía en los exámenes cargados.
INSERT INTO salud_prestadores (company_id, nombre)
SELECT 'f0a03e35-7e02-40fa-bf9f-82bd157f1bc7', 'DRA NAYIVE NIÑO AGUILLON'
ON CONFLICT (company_id, nombre) DO NOTHING;
