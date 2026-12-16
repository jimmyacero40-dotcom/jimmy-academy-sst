-- Evidencia de la firma de una recomendación médica: la huella del texto que
-- se firmó, la IP y la cédula de quien firmó. Así se puede demostrar qué texto
-- firmó, cuándo y desde dónde, sin guardar ningún PDF.
ALTER TABLE salud_recomendaciones ADD COLUMN IF NOT EXISTS firma_huella text;
ALTER TABLE salud_recomendaciones ADD COLUMN IF NOT EXISTS firma_ip text;
ALTER TABLE salud_recomendaciones ADD COLUMN IF NOT EXISTS firma_cedula text;
