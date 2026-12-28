-- Etiqueta corta de cada hallazgo: una frase o palabras clave para reconocerlo
-- en la lista ("Ausencia kit de derrames caseta de bombeo"). Solo vive en la
-- plataforma: no se escribe en el Excel ni la carga del PDF la toca.
alter table matriz_registros add column if not exists etiqueta text;
