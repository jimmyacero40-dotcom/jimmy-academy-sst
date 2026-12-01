-- Poder trabajar cada registro dentro de la plataforma.
--
-- La matriz se sigue llevando en Excel, pero desde el Radar hay que poder
-- entrar a un hallazgo, corregirle el responsable, ponerle fecha compromiso o
-- escribir en qué va. El problema es que la siguiente carga del PDF borraría
-- esos cambios: por eso se anota qué campos se tocaron aquí, y la importación
-- los respeta en vez de pisarlos.

ALTER TABLE matriz_registros
  ADD COLUMN IF NOT EXISTS editado_en_plataforma text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS nota_interna text,
  ADD COLUMN IF NOT EXISTS editado_por_nombre text,
  ADD COLUMN IF NOT EXISTS editado_at timestamptz;
