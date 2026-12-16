-- Profesiograma: catálogo de cargos con los exámenes que le corresponden a cada
-- uno en cada momento (ingreso, periódico, cambio de ocupación, reintegro y
-- egreso), su periodicidad y los factores de riesgo. Lo edita el superadmin.
--
-- Cada trabajador escoge su cargo del catálogo al entrar; de ahí salen los
-- exámenes que le tocan y sus alertas. Talento humano también lo usa para ver
-- qué exámenes debe hacer cada quien.

CREATE TABLE IF NOT EXISTS salud_cargos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0 AND length(nombre) <= 160),
  periodicidad_meses int NOT NULL DEFAULT 12 CHECK (periodicidad_meses BETWEEN 1 AND 60),
  factores text[] NOT NULL DEFAULT '{}',
  orden int NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, nombre)
);

CREATE TABLE IF NOT EXISTS salud_cargo_examenes (
  cargo_id uuid NOT NULL REFERENCES salud_cargos(id) ON DELETE CASCADE,
  bloque text NOT NULL CHECK (bloque IN ('ingreso','periodico','cambio_ocupacion','reintegro','egreso')),
  examen text NOT NULL CHECK (length(examen) <= 60),
  PRIMARY KEY (cargo_id, bloque, examen)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS cargo_id uuid REFERENCES salud_cargos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS users_cargo_id_idx ON users (cargo_id);

-- El rol de talento humano: consulta y edita personal y exámenes médicos, sin
-- poder cambiar cuentas ni permisos. Va en la misma entrega que ROLES de
-- lib/permisos.ts, porque la restricción de la tabla repite esa lista.
alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check
  check (role in (
    'superadmin', 'admin', 'portero', 'consulta', 'worker',
    'almacen', 'analista_sst', 'responsable', 'comite', 'talento_humano'
  ));

comment on constraint users_role_check on users is
  'Los roles válidos. Tiene que ir en línea con ROLES de lib/permisos.ts: '
  'si se agrega uno allá y no aquí, crear el usuario falla.';
