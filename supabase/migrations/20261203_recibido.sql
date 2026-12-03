-- Quién recibió la solicitud, y cuándo.
--
-- El formato AVC-FR54 pide «Nombre y firma de quien recibe la solicitud». El
-- nombre y la firma ya tenían columna; faltaba dejar constancia de cuándo y
-- de qué cuenta lo hizo, que es lo que vuelve comprobable el acuse.
alter table hse_reports
  add column if not exists recibido_at  timestamptz,
  add column if not exists recibido_por uuid references users(id);

comment on column hse_reports.recibido_at is
  'Cuándo quedó sellado el acuse de recibo del reporte.';
