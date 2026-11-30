-- Radar: el seguimiento de las acciones de mejora.
--
-- La matriz de mejoras vive en un Excel con fotos pegadas, y por eso no se
-- sube a la plataforma: el peso se lo lleva todo. Lo que sí hace falta es lo
-- otro —qué está pendiente, desde cuándo, de quién es y en qué va—, que es
-- texto y fechas.
--
-- Lo que nace de un reporte de acto, condición o sugerencia NO se copia aquí:
-- sigue viviendo en `hse_reports` y el Radar lo lee de allá. Copiarlo sería
-- tener el mismo dato en dos sitios y, tarde o temprano, dos versiones de la
-- verdad. Esta tabla es solo para lo que no nace de un reporte: inspecciones,
-- auditorías, COPASST, accidentes o la propia matriz.

CREATE TABLE IF NOT EXISTS acciones_mejora (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid REFERENCES companies(id) ON DELETE CASCADE,
  codigo          text,

  -- De dónde salió. Es lo primero que pregunta una auditoría.
  origen          text NOT NULL DEFAULT 'otro',
  origen_detalle  text,

  titulo          text NOT NULL,
  descripcion     text,
  area            text,
  lugar           text,

  prioridad       text NOT NULL DEFAULT 'media',

  -- Cuándo se detectó y para cuándo se comprometió. La segunda es la que
  -- permite decir si algo está vencido sin discutirlo.
  fecha_deteccion   date NOT NULL DEFAULT CURRENT_DATE,
  fecha_compromiso  date,

  responsable_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  responsable_nombre  text,

  estado          text NOT NULL DEFAULT 'abierta',

  -- El avance, en palabras. Sin fotos, a propósito.
  gestion             text,
  fecha_ejecucion     date,
  observaciones_cierre text,
  fecha_cierre        date,

  creada_por        uuid REFERENCES users(id) ON DELETE SET NULL,
  creada_por_nombre text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT acciones_mejora_origen_check CHECK (
    origen = ANY (ARRAY['inspeccion','auditoria','copasst','accidente','matriz','capacitacion','otro'])),
  CONSTRAINT acciones_mejora_prioridad_check CHECK (
    prioridad = ANY (ARRAY['alta','media','baja'])),
  CONSTRAINT acciones_mejora_estado_check CHECK (
    estado = ANY (ARRAY['abierta','en_gestion','ejecutada','cerrada']))
);

CREATE INDEX IF NOT EXISTS acciones_mejora_empresa_idx ON acciones_mejora (company_id, estado);
CREATE INDEX IF NOT EXISTS acciones_mejora_responsable_idx ON acciones_mejora (responsable_id);

-- Los reportes también necesitan un «para cuándo»: hasta ahora tenían fecha de
-- asignación y de cierre, pero nada que dijera si se pasaron del plazo.
ALTER TABLE hse_reports
  ADD COLUMN IF NOT EXISTS fecha_compromiso date;
