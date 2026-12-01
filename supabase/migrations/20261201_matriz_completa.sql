-- La Matriz de Mejoras completa, con los mismos campos del Excel.
--
-- La idea es que las dos matrices sean casi idénticas: lo que se sube desde el
-- PDF cae en los mismos campos, y lo que se descargue de aquí en Excel se pega
-- en el archivo sin tener que acomodar nada.
--
-- Las fotos no se guardan: pesan y ya están en el Excel. Se deja el campo para
-- escribir dónde está la evidencia —«foto en el registro de Excel», un nombre
-- de archivo, un enlace—, que es lo que de verdad hace falta para encontrarla.
--
-- Lo que el Excel calcula con fórmulas —días abierta, días de atraso, rango de
-- antigüedad, alerta gerencial, periodos, columnas normalizadas— no se guarda:
-- se calcula aquí también. Un dato calculado que además se almacena termina
-- discrepando de su propia fórmula.

ALTER TABLE matriz_registros
  ADD COLUMN IF NOT EXISTS mes                    text,
  ADD COLUMN IF NOT EXISTS tarea                  text,
  ADD COLUMN IF NOT EXISTS foto_antes             text,
  ADD COLUMN IF NOT EXISTS foto_despues           text,
  ADD COLUMN IF NOT EXISTS resultado_verificacion text,
  -- Quién lo creó cuando se registra aquí y no viene del PDF.
  ADD COLUMN IF NOT EXISTS creado_por             uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS creado_por_nombre      text,
  ADD COLUMN IF NOT EXISTS origen_dato            text NOT NULL DEFAULT 'matriz';

COMMENT ON COLUMN matriz_registros.origen_dato IS
  'De dónde salió el registro: «matriz» si vino del PDF, «plataforma» si se creó aquí.';

CREATE INDEX IF NOT EXISTS matriz_registros_zona_idx ON matriz_registros (company_id, zona);
