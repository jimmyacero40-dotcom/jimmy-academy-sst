-- Salud ocupacional: matriz de exámenes médicos, recomendaciones médicas que
-- salen de ellos y las citas que el propio trabajador registra.
--
-- Lo que NO se guarda aquí: diagnósticos, historia clínica ni resultados de
-- laboratorio. La empresa solo necesita el concepto de aptitud, las
-- recomendaciones y el seguimiento; lo clínico queda con el prestador.

CREATE TABLE IF NOT EXISTS salud_examenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('ingreso','periodico','retiro','post_incapacidad','reintegro','cambio_ocupacion','otro')),
  nombre text NOT NULL,
  estado text NOT NULL DEFAULT 'programado' CHECK (estado IN ('programado','realizado','cancelado')),
  fecha_realizado date,
  vence date,
  prestador text,
  concepto text CHECK (concepto IN ('apto','apto_con_restricciones','aplazado','no_apto')),
  observacion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salud_examenes_user_idx ON salud_examenes (user_id);
CREATE INDEX IF NOT EXISTS salud_examenes_company_idx ON salud_examenes (company_id);

CREATE TABLE IF NOT EXISTS salud_recomendaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  examen_id uuid REFERENCES salud_examenes(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('restriccion','recomendacion','remision','seguimiento')),
  texto text NOT NULL,
  fecha_emision date NOT NULL DEFAULT current_date,
  fecha_limite date,
  -- borrador: solo la ve SST. por_firmar: el trabajador ya la puede leer y firmar.
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','por_firmar','firmada','cumplida','no_aplica')),
  publicada_at timestamptz,
  -- La firma es del trabajador: la escribe él y ningún administrador la edita.
  firma text,
  firmada_at timestamptz,
  firmada_nombre text,
  cumplida_at timestamptz,
  seguimiento text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salud_recomendaciones_user_idx ON salud_recomendaciones (user_id);
CREATE INDEX IF NOT EXISTS salud_recomendaciones_company_idx ON salud_recomendaciones (company_id);

-- Las citas las registra el trabajador con sus propias palabras. Pueden
-- vincularse a una recomendación para que SST vea qué cita respondió a cuál.
CREATE TABLE IF NOT EXISTS salud_citas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recomendacion_id uuid REFERENCES salud_recomendaciones(id) ON DELETE SET NULL,
  fecha date NOT NULL,
  hora text,
  lugar text,
  motivo text NOT NULL,
  estado text NOT NULL DEFAULT 'programada' CHECK (estado IN ('programada','asistio','no_asistio','cancelada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salud_citas_user_idx ON salud_citas (user_id);
CREATE INDEX IF NOT EXISTS salud_citas_company_idx ON salud_citas (company_id);
