-- La matriz de exámenes médicos pasa a ser una sola tabla, con las mismas
-- columnas del Excel: cada examen es una fila, y sus recomendaciones y su
-- seguimiento viven en esa misma fila. Así el histórico queda al lado sin
-- cortar ni pegar entre hojas, y no hace falta subir PDFs.

ALTER TABLE salud_examenes ADD COLUMN IF NOT EXISTS cargo text;
ALTER TABLE salud_examenes ADD COLUMN IF NOT EXISTS recomendaciones text;
ALTER TABLE salud_examenes ADD COLUMN IF NOT EXISTS accion text;
ALTER TABLE salud_examenes ADD COLUMN IF NOT EXISTS seguimiento text;
