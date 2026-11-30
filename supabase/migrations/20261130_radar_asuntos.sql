-- El Radar por asuntos, alimentado por la Matriz de Mejoras.
--
-- Hasta ahora el Radar listaba acciones sueltas. Gerencia no decide sobre
-- R-115: decide sobre «protección contra caídas en reservorios», que son doce
-- registros juntos. Por eso el Radar pasa a ser una lista de ASUNTOS, y cada
-- asunto agrupa los registros de la matriz y los reportes de RePortal que le
-- pertenecen.
--
-- Y lo más importante: el movimiento deja de contarse por lo que uno escriba.
-- Cada vez que se sube la matriz se compara registro por registro; el que
-- cambió deja su fecha de movimiento. Así «lleva 20 días quieto» significa que
-- de verdad no pasó nada, y no que no hubo tiempo de redactar el informe.

CREATE TABLE IF NOT EXISTS matriz_registros (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid REFERENCES companies(id) ON DELETE CASCADE,
  numero        text NOT NULL,              -- R-113

  fecha             date,
  zona              text,
  descripcion       text,
  origen            text,
  tipo_accion       text,
  propuesta         text,
  prioridad         text,
  fecha_solicitud   date,
  responsable       text,
  fecha_ejecucion   date,
  evidencia_cierre  text,
  estado            text,                   -- ABIERTA / CERRADA / EN PROCESO
  observaciones     text,
  accion_eficaz     text,
  fecha_compromiso  date,
  dias_atraso       text,
  estado_gestion    text,
  antiguedad        text,

  -- Para saber qué cambió entre una carga y la siguiente.
  huella        text,
  movido_at     timestamptz NOT NULL DEFAULT now(),
  visto_at      timestamptz NOT NULL DEFAULT now(),

  importado_por        uuid REFERENCES users(id) ON DELETE SET NULL,
  importado_por_nombre text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  UNIQUE (company_id, numero)
);

CREATE INDEX IF NOT EXISTS matriz_registros_estado_idx ON matriz_registros (company_id, estado);

CREATE TABLE IF NOT EXISTS radar_asuntos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid REFERENCES companies(id) ON DELETE CASCADE,
  codigo        text,                       -- RAD-01
  titulo        text NOT NULL,

  prioridad     text NOT NULL DEFAULT 'media',   -- inmediata/alta/media/baja
  -- Qué se espera de gerencia. Es la columna que ordena el informe.
  nivel         text NOT NULL DEFAULT 'seguimiento',
  estado        text NOT NULL DEFAULT 'en_gestion',

  situacion            text,   -- cómo está hoy
  decision_requerida   text,   -- qué necesitamos de Gerencia
  responsable          text,   -- GERENCIA, MANTENIMIENTO, SST…

  fecha_apertura  date NOT NULL DEFAULT CURRENT_DATE,
  -- Desde cuándo está esperando que gerencia decida. Es el cronómetro que
  -- cambia la conversación: «lleva 88 días esperando una directriz».
  espera_desde    date,
  fecha_cierre    date,

  -- Si alguna vez hay que fijarlo a mano; normalmente se calcula solo.
  ultimo_movimiento date,

  creado_por        uuid REFERENCES users(id) ON DELETE SET NULL,
  creado_por_nombre text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT radar_asuntos_nivel_check CHECK (
    nivel = ANY (ARRAY['decision','apoyo','seguimiento','informativo'])),
  CONSTRAINT radar_asuntos_prioridad_check CHECK (
    prioridad = ANY (ARRAY['inmediata','alta','media','baja'])),
  CONSTRAINT radar_asuntos_estado_check CHECK (
    estado = ANY (ARRAY['pendiente_definicion','pendiente_decision','en_gestion','avance','cerrado']))
);

-- Qué registros de la matriz pertenecen a cada asunto.
CREATE TABLE IF NOT EXISTS asunto_registros (
  asunto_id uuid REFERENCES radar_asuntos(id) ON DELETE CASCADE,
  numero    text NOT NULL,
  PRIMARY KEY (asunto_id, numero)
);

-- Y qué reportes de RePortal. Se marca en el reporte, que sigue siendo suyo.
ALTER TABLE hse_reports
  ADD COLUMN IF NOT EXISTS asunto_id uuid REFERENCES radar_asuntos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS hse_reports_asunto_idx ON hse_reports (asunto_id);
