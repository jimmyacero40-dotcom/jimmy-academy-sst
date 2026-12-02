-- «¿Qué ha hecho SST?», que el Radar en Excel sí tenía y aquí faltaba.
--
-- Es la columna que defiende el trabajo del área en el comité: sin ella, un
-- asunto abierto hace 89 días parece abandonado, cuando lo que pasa es que
-- SST ya verificó, cotizó, registró y solicitó, y lo que falta es la decisión
-- de gerencia. Va aparte de «situación»: una cosa es cómo está el tema y otra
-- qué se ha hecho con él.

alter table radar_asuntos
  add column if not exists gestion_sst text;

comment on column radar_asuntos.gestion_sst is
  'Lo que ha hecho SST sobre el asunto. Va al informe de gerencia.';
