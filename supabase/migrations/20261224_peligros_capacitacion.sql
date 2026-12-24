-- Peligros GTC 45 de cada capacitación. Aditivo: los cursos existentes quedan
-- con lista vacía y no cambia ninguna fila que ya tenga datos.
alter table trainings add column if not exists peligros text[] not null default '{}';
