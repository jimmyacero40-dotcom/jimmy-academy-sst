-- Un hallazgo, un sitio donde se gestiona.
--
-- Hasta ahora lo que reportaba un trabajador se gestionaba en RePortal —estado,
-- responsable, plazo, intervención, cierre— y además se volvía a gestionar en
-- la matriz. Doble trabajo, y dos versiones de en qué va la misma cosa. Tanto
-- que RePortal tenía un campo para anotar a mano el número de la matriz.
--
-- Desde ahora RePortal recibe y la matriz gestiona.

-- ── Varios reportes pueden ser el mismo hallazgo ──
-- Dos trabajadores reportan lo mismo con días de diferencia. Antes eso eran
-- dos hallazgos; ahora el segundo se adjunta al que ya está abierto, sin
-- perder la constancia de que alguien más lo reportó.
CREATE TABLE IF NOT EXISTS registro_reportes (
  reporte_id  uuid PRIMARY KEY REFERENCES hse_reports(id) ON DELETE CASCADE,
  company_id  uuid REFERENCES companies(id) ON DELETE CASCADE,
  numero      text NOT NULL,
  adjuntado_por_nombre text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS registro_reportes_numero_idx ON registro_reportes (company_id, numero);

-- Lo que ya estuviera enlazado por el camino anterior se pasa aquí.
INSERT INTO registro_reportes (reporte_id, company_id, numero)
SELECT reporte_id, company_id, numero FROM matriz_registros WHERE reporte_id IS NOT NULL
ON CONFLICT (reporte_id) DO NOTHING;

-- ── El responsable del hallazgo puede ser una cuenta real ──
-- Para que «Mis acciones» le muestre lo suyo sin adivinar por el nombre.
ALTER TABLE matriz_registros
  ADD COLUMN IF NOT EXISTS responsable_id uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS matriz_registros_responsable_id_idx ON matriz_registros (responsable_id);

-- ── En el reporte queda dicho dónde se gestiona ──
ALTER TABLE hse_reports
  ADD COLUMN IF NOT EXISTS matriz_numero text;
