-- Las actas de los comités, en la estructura del formato AVC-FR46.
--
-- El formato tiene nueve puntos y cada uno vive donde corresponde: los datos
-- de la reunión en la reunión, los asistentes en su tabla —porque además de
-- los integrantes hay invitados— y los compromisos en la suya, porque son los
-- que después se convierten en hallazgos de la Matriz de Mejoras.

create table if not exists comite_reuniones (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references companies(id) on delete cascade,
  comite_id     uuid not null references comites(id) on delete cascade,

  -- Consecutivo por comité y por año: COPASST-2026-001.
  numero_acta   text not null,
  tipo_reunion  text not null default 'ordinaria'
                check (tipo_reunion in ('ordinaria', 'extraordinaria')),

  fecha         date not null,
  lugar         text,
  hora_inicio   time,
  hora_fin      time,

  -- §3: si se aprobó el acta anterior. Nulo mientras no se decida.
  acta_anterior_aprobada boolean,

  novedades     text,          -- §5 revisión de novedades
  hallazgos     text,          -- §6 hallazgos y recomendaciones

  -- §9 cierre
  hora_cierre     time,
  proxima_reunion date,

  /*
   * Un acta firmada no se edita.
   *
   * Es un registro que se audita: si se pudiera cambiar después de que la
   * gente firmó, la firma no probaría nada. Una corrección se hace con acta
   * aclaratoria en la reunión siguiente. Lo único que entra después es el
   * número de la Matriz de Mejoras, porque el propio formato lo espera así.
   */
  estado        text not null default 'borrador'
                check (estado in ('borrador', 'firmada')),
  firmada_at    timestamptz,

  creada_por       uuid references users(id),
  creada_por_nombre text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists comite_reuniones_numero
  on comite_reuniones (comite_id, numero_acta);

-- §1 Verificación de asistencia. Los integrantes salen del grupo, pero a una
-- reunión también llegan invitados, y también firman.
create table if not exists comite_asistentes (
  id          uuid primary key default gen_random_uuid(),
  reunion_id  uuid not null references comite_reuniones(id) on delete cascade,
  user_id     uuid references users(id) on delete set null,

  -- Se copian al momento de la reunión: si la persona cambia de cargo después,
  -- el acta sigue diciendo con qué cargo asistió ese día.
  nombre      text not null,
  cedula      text,
  cargo       text,
  rol_comite  text,
  es_invitado boolean not null default false,
  /** Solo los principales cuentan para el quórum. */
  cuenta_quorum boolean not null default true,

  firma       text,
  firmado_at  timestamptz,
  orden       int not null default 0
);

create index if not exists comite_asistentes_reunion on comite_asistentes (reunion_id);

-- §7 Decisiones, acuerdos y compromisos. De aquí salen las solicitudes a la
-- Matriz de Mejoras, que es la columna «N° SEGUIMIENTO MT. MEJORAS» del
-- formato.
create table if not exists comite_compromisos (
  id          uuid primary key default gen_random_uuid(),
  reunion_id  uuid not null references comite_reuniones(id) on delete cascade,
  orden       int not null default 0,

  accion           text not null,
  responsable      text,
  fecha_compromiso date,
  evidencia        text,

  /*
   * El trámite hacia la matriz, con la revisión de SST en el medio.
   *
   * pendiente  el comité lo propuso y espera revisión
   * aprobado   SST lo abrió como hallazgo nuevo
   * adjuntado  SST lo sumó a un hallazgo que ya estaba abierto
   * rechazado  SST no lo pasa, y dice por qué
   * sin_tramite  no es una mejora: es un acuerdo interno del comité
   */
  estado_solicitud text not null default 'pendiente'
    check (estado_solicitud in ('pendiente', 'aprobado', 'adjuntado', 'rechazado', 'sin_tramite')),
  matriz_numero    text,
  revisado_por     uuid references users(id),
  revisado_por_nombre text,
  revisado_at      timestamptz,
  motivo_rechazo   text,

  created_at  timestamptz not null default now()
);

create index if not exists comite_compromisos_reunion on comite_compromisos (reunion_id);
create index if not exists comite_compromisos_estado on comite_compromisos (estado_solicitud);

alter table comite_reuniones  enable row level security;
alter table comite_asistentes enable row level security;
alter table comite_compromisos enable row level security;
