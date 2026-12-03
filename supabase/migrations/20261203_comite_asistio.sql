-- Quién asistió, y quién lo confirma.
--
-- Los suplentes no van a la reunión: van cuando falta su principal. Por eso
-- el acta arranca con los principales marcados como asistentes y los
-- suplentes en la lista pero sin asistir, listos por si hay que reemplazar a
-- alguien.
--
-- Y la firma no se dibuja con el mouse: cada integrante confirma desde su
-- propia cuenta que asistió, y la plataforma estampa la firma que él mismo
-- registró. Así la firma la da la persona, no quien está llenando el acta,
-- que es lo que la vuelve trazable.
alter table comite_asistentes
  add column if not exists asistio       boolean not null default true,
  add column if not exists confirmado_at timestamptz,
  add column if not exists confirmado_ip text;

comment on column comite_asistentes.asistio is
  'Si asistió a la reunión. Los suplentes arrancan en falso: solo van cuando falta el principal.';
comment on column comite_asistentes.confirmado_at is
  'Cuándo la persona confirmó su asistencia desde su cuenta. Es lo que hace trazable la firma.';
