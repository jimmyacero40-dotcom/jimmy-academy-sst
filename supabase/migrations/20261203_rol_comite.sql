-- El rol «comite» faltaba en la restricción de la tabla, y crear el usuario
-- fallaba con un error de la base.
--
-- Es la segunda vez que pasa lo mismo (antes fue con el estado «devuelto» de
-- los reportes): la lista de roles vive en lib/permisos.ts y esta restricción
-- la repite. Quien agregue un rol allá tiene que agregarlo aquí, y por eso
-- queda escrito en el comentario de la restricción.
alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check
  check (role in (
    'superadmin', 'admin', 'portero', 'consulta', 'worker',
    'almacen', 'analista_sst', 'responsable', 'comite'
  ));

comment on constraint users_role_check on users is
  'Los roles válidos. Tiene que ir en línea con ROLES de lib/permisos.ts: '
  'si se agrega uno allá y no aquí, crear el usuario falla.';
