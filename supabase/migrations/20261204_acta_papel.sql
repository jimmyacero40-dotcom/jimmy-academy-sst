-- Las actas que se firmaron en papel, antes de que existiera la plataforma.
--
-- Se cargan para tener el histórico completo, pero sus firmas están en el
-- original escaneado, no aquí. Marcarlas así es lo único honesto: no se les
-- puede poner una firma digital que nadie dio, y tampoco pueden quedar como
-- borrador esperando confirmaciones de reuniones que ocurrieron hace meses.
alter table comite_reuniones
  add column if not exists firmada_en_papel boolean not null default false,
  add column if not exists soporte          text;

comment on column comite_reuniones.firmada_en_papel is
  'El acta se firmó en papel. Las firmas están en el escaneado original, no en la plataforma.';
comment on column comite_reuniones.soporte is
  'Dónde está el original firmado.';
