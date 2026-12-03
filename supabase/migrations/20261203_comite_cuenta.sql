-- La cuenta que opera cada comité.
--
-- Es una cuenta de oficio, como la del almacén: pertenece al puesto, no a una
-- persona. El trabajador que además es presidente del COPASST conserva su
-- propia cuenta para su perfil y sus capacitaciones; la del comité es otra y
-- sirve para levantar las actas.
--
-- No se amarra metiéndola al grupo, porque entonces aparecería como un
-- integrante más y contaría para el quórum siendo que no es una persona.
alter table comites
  add column if not exists cuenta_id uuid references users(id) on delete set null;

create unique index if not exists comites_cuenta_unica
  on comites (cuenta_id) where cuenta_id is not null;

comment on column comites.cuenta_id is
  'Cuenta de oficio que levanta las actas de este comité. Una cuenta, un comité.';
