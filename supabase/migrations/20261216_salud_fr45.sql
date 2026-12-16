-- Formato AVC-FR45 (notificación de resultados del examen).
--
-- requiere_firma: si SST decide que las recomendaciones de ese examen salen en
-- el formato para firma. Si no, la recomendación queda «divulgada»: el
-- trabajador la ve en su cuenta y queda el registro, sin firma.
ALTER TABLE salud_examenes ADD COLUMN IF NOT EXISTS requiere_firma boolean NOT NULL DEFAULT true;

ALTER TABLE salud_recomendaciones DROP CONSTRAINT IF EXISTS salud_recomendaciones_estado_check;
ALTER TABLE salud_recomendaciones ADD CONSTRAINT salud_recomendaciones_estado_check
  CHECK (estado IN ('borrador','por_firmar','divulgada','firmada','cumplida','no_aplica'));
