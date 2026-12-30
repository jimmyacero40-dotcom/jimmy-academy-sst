-- La firma del observado la pone el trabajador desde su Enfoque seguro, no SST.
-- firmada_at vacío = la hoja espera la firma del trabajador.
-- firma_huella = huella del contenido tal como lo firmó; firma_ip = desde dónde firmó.
ALTER TABLE obc_observaciones
  ADD COLUMN IF NOT EXISTS firmada_at timestamptz,
  ADD COLUMN IF NOT EXISTS firmada_nombre text,
  ADD COLUMN IF NOT EXISTS firma_huella text,
  ADD COLUMN IF NOT EXISTS firma_ip text;
