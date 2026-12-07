-- ═══════════════════════════════════════════════════════════════
-- INTEGRACIÓN con Gestión de Contratistas (lado AgroSafe)
-- Bandeja de entrada (staging) de hallazgos externos que llegan de
-- Gestión. NO es otra matriz: al aceptarse, se crea el registro
-- oficial en matriz_registros con su consecutivo.
-- Ejecuta UNA vez en el Supabase de AgroSafe.
-- ═══════════════════════════════════════════════════════════════

create table if not exists integracion_hallazgos (
  id                 uuid primary key default gen_random_uuid(),
  origen_sistema     text not null default 'gestion_contratistas',
  external_id        text not null unique,              -- idempotencia (id del hallazgo en Gestión)
  company_id         uuid references companies(id) on delete set null,  -- contratista resuelto por NIT
  contratista_nit    text,
  contratista_nombre text,
  inspeccion_id      text,
  inspeccion_fecha   date,
  zona               text,
  descripcion        text,
  propuesta          text,
  inspector          text,
  evidencia          text,
  estado             text not null default 'pendiente_revision',  -- pendiente_revision|aceptado|rechazado
  matriz_numero      text,                              -- consecutivo asignado al aceptar
  matriz_registro_id uuid references matriz_registros(id) on delete set null,
  motivo_rechazo     text,
  revisado_por       uuid references users(id) on delete set null,
  revisado_por_nombre text,
  revisado_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists integracion_hallazgos_estado_idx  on integracion_hallazgos (estado);
create index if not exists integracion_hallazgos_company_idx on integracion_hallazgos (company_id);

-- En el registro de la matriz queda dicho que vino de una inspección de Gestión,
-- para poder notificar de vuelta los cambios de estado.
alter table matriz_registros
  add column if not exists integracion_external_id text;
create index if not exists matriz_registros_integracion_idx on matriz_registros (integracion_external_id);
