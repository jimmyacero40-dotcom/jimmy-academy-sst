-- Matriz del plan anual: quién responde por cada actividad y con qué recursos.
--
-- responsable: quién dicta o responde. La fuente de recursos (propios, ARL,
-- EPS, otros) se deduce de aquí en la matriz y en el Excel; no se guarda aparte.
-- recursos: texto libre de lo que se necesita (sala, multimedia, materiales…).
-- Ambas son opcionales: una actividad sin responsable se ve tal cual, sin
-- inventar nada.

alter table plan_items
  add column if not exists responsable text,
  add column if not exists recursos    text;

alter table plan_items drop constraint if exists plan_items_responsable_check;
alter table plan_items add constraint plan_items_responsable_check
  check (responsable is null or responsable in ('lider_sst', 'analista_sst', 'recurso_externo', 'eps', 'arl'));
