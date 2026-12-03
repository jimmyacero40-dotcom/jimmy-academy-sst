-- Principal o suplente, que no es lo mismo que el papel que ocupa.
--
-- El comité de convivencia tiene cuatro integrantes: dos principales y dos
-- suplentes. A las reuniones van los principales, así que el quórum se cuenta
-- sobre ellos: con cuatro integrantes el mínimo no es tres, es dos.
--
-- Va aparte del papel —presidente, secretario, representante— porque son dos
-- cosas distintas: alguien puede ser representante de los trabajadores y ser
-- suplente, y eso cambia si cuenta o no para el quórum.
alter table user_groups
  add column if not exists condicion_comite text
    check (condicion_comite is null or condicion_comite in ('principal', 'suplente'));

comment on column user_groups.condicion_comite is
  'principal o suplente dentro del comité. Solo los principales cuentan para el quórum.';
