-- El arrastre de los compromisos entre actas, y su cierre.
--
-- Un compromiso abierto tiene que volver a aparecer en el punto 4 de la
-- siguiente acta hasta que se cierre. Para saber cuándo dejar de arrastrarlo
-- hace falta decir en qué acta se informó el cierre: no basta con que el
-- hallazgo esté cerrado en la matriz, porque el acta donde se informó ese
-- cierre debe seguir mostrándolo —ahí quedó la constancia— y las siguientes no.
--
-- No se crea tabla nueva: el compromiso ya existe y es el mismo registro que
-- se arrastra. Duplicarlo por cada acta sería perder el hilo de cuál es cuál.

alter table comite_compromisos
  add column if not exists cerrado_en_reunion_id uuid references comite_reuniones(id) on delete set null,
  add column if not exists cerrado_nota text,
  add column if not exists cerrado_at timestamptz,
  add column if not exists cerrado_por uuid references users(id) on delete set null,
  add column if not exists cerrado_por_nombre text;

comment on column comite_compromisos.cerrado_en_reunion_id is
  'El acta donde se informó el cierre. Esa acta lo sigue mostrando; las siguientes, no.';

-- Para traer los pendientes de un comité sin recorrer todas las actas.
create index if not exists comite_compromisos_cerrado_idx
  on comite_compromisos (cerrado_en_reunion_id);
