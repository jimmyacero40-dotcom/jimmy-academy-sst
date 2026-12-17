-- Copia de cada imagen de firma con que el trabajador firmó una recomendación,
-- identificada por su huella (SHA-256 de la imagen). La misma firma se guarda
-- una sola vez aunque firme muchas recomendaciones: así no se repite la imagen,
-- y si después el trabajador cambia su firma registrada, la que firmó antes
-- sigue completa como prueba.

CREATE TABLE IF NOT EXISTS salud_firmas_imagen (
  huella text PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  imagen text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- La recomendación apunta a su imagen. Las firmadas antes tienen la imagen en
-- la columna «firma»; las nuevas, en salud_firmas_imagen.
ALTER TABLE salud_recomendaciones ADD COLUMN IF NOT EXISTS firma_imagen_huella text;
ALTER TABLE salud_recomendaciones ADD COLUMN IF NOT EXISTS firma_origen text
  CHECK (firma_origen IN ('dibujada', 'registrada'));
