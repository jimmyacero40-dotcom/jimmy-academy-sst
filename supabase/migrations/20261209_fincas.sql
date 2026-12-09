-- Catálogo de fincas (sedes) de la Matriz de Mejoras.
--
-- Hasta ahora la finca era parte del texto de la zona («FINCA BLUE ESMERALDA -
-- BLOQUE 8»), así que no había forma de escoger entre fincas ni de corregir una
-- mal escrita. Con el catálogo se escoge de una lista y el usuario puede agregar,
-- renombrar o desactivar fincas sin tocar la base.

CREATE TABLE IF NOT EXISTS fincas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Una finca no se repite dentro de la misma empresa.
CREATE UNIQUE INDEX IF NOT EXISTS fincas_empresa_nombre_idx
  ON fincas (company_id, upper(nombre));

-- Siembra 1: lo que ya está escrito en la matriz, para no perder nada.
INSERT INTO fincas (company_id, nombre)
SELECT DISTINCT m.company_id, upper(trim(split_part(m.zona, ' - ', 1)))
  FROM matriz_registros m
 WHERE m.zona LIKE '% - %'
   AND trim(split_part(m.zona, ' - ', 1)) <> ''
ON CONFLICT DO NOTHING;

-- Siembra 2: las fincas que el usuario indicó el 2026-12-09. Se agregan a las
-- empresas que ya tienen matriz; si una empresa nueva necesita otras, se crean
-- desde la pantalla de fincas.
INSERT INTO fincas (company_id, nombre)
SELECT c.id, f.nombre
  FROM (SELECT DISTINCT company_id AS id FROM matriz_registros) c
 CROSS JOIN (VALUES
   ('FINCA BLUE ESMERALDA'),
   ('FINCA CASA DE TEJA'),
   ('FINCA ALSTRO'),
   ('FINCA VILLA BLUE BERRIES'),
   ('DREAM BERRIES')
 ) AS f(nombre)
ON CONFLICT DO NOTHING;
