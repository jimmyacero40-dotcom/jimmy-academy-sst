-- Los comités: COPASST, convivencia laboral, brigadas y vial.
--
-- Un comité no se vuelve a escribir en cada acta. Se registra una vez —con su
-- vigencia, su documento de conformación y sus integrantes— y de ahí salen la
-- asistencia, el quórum y las firmas de todas sus reuniones.
--
-- Los integrantes no se cargan aparte: son el grupo que ya existe en Personal
-- (COPASST, COMITÉ DE CONVIVENCIA LABORAL, BRIGADISTAS). Lo único que faltaba
-- era el papel de cada uno dentro del comité, y eso va en `user_groups`.

create table if not exists comites (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references companies(id) on delete cascade,
  -- El grupo de Personal del que salen los integrantes.
  group_id      uuid references groups(id) on delete set null,

  tipo          text not null check (tipo in ('copasst', 'convivencia', 'brigadas', 'vial')),
  nombre        text not null,

  -- La vigencia dura dos años por ley; el fin se calcula del inicio, pero
  -- queda editable porque un comité se puede reconformar antes.
  vigencia_inicio date,
  vigencia_fin    date,

  -- El documento que le da validez: la resolución o el acta de conformación.
  documento_codigo text,
  documento_fecha  date,

  /*
   * Cada cuántos días debe reunirse. El COPASST y el de convivencia, cada mes.
   * De aquí sale la alerta de «lleva N días sin reunirse», que es lo primero
   * que pregunta una auditoría.
   */
  periodicidad_dias int not null default 30,

  /*
   * Reservado: las actas del comité de convivencia tratan casos con nombres de
   * personas y por ley son confidenciales. Cuando esto es cierto, solo las ven
   * sus propios integrantes y quien administre el SG-SST.
   */
  reservado     boolean not null default false,

  activo        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists comites_tipo_vigencia
  on comites (company_id, tipo, vigencia_inicio);

-- El papel de cada integrante dentro de su comité.
alter table user_groups
  add column if not exists rol_comite text;

comment on column user_groups.rol_comite is
  'Papel dentro del comité: presidente, secretario, representante del empleador '
  'o de los trabajadores, brigadista. Vacío en los grupos que no son comités.';

alter table comites enable row level security;
