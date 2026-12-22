-- Responsables compartidos de un registro de la matriz. El responsable de
-- siempre sigue siendo el principal; estos son las otras áreas que participan.
alter table matriz_registros
  add column if not exists responsables_compartidos text[] not null default '{}';
