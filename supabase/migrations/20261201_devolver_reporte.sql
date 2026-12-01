-- Devolver un reporte cuando no hay con qué gestionarlo.
--
-- Pasaba esto: un trabajador escribe «puentes» y nadie sabe cuáles, dónde ni
-- para qué. El reporte se quedaba quieto en la bandeja, el trabajador creía
-- que lo estaban atendiendo y SST no podía hacer nada. Ahora se devuelve con
-- la pregunta concreta, y él puede responder desde su propia pantalla sin
-- volver a llenar la tarjeta entera.

alter table hse_reports
  -- Qué le falta, en palabras de quien lo va a gestionar.
  add column if not exists motivo_devolucion text,
  add column if not exists devuelto_at       timestamptz,
  add column if not exists devuelto_por      text,
  -- Lo que responde el trabajador. No pisa lo que escribió al principio:
  -- su tarjeta original queda intacta, esto se suma.
  add column if not exists ampliacion        text,
  add column if not exists ampliacion_at     timestamptz;

comment on column hse_reports.motivo_devolucion is
  'Lo que SST necesita saber para poder gestionar el reporte.';
comment on column hse_reports.ampliacion is
  'La respuesta del trabajador a esa pregunta. Se suma a la tarjeta, no la reemplaza.';
