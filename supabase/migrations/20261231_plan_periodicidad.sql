-- La plataforma ofrece Semestral (biannual) y Anual (annual), pero la restricción
-- solo aceptaba once, monthly, quarterly y yearly. Al elegir esas dos frecuencias
-- la base rechazaba el cambio. Se amplía la lista; yearly se mantiene por si ya
-- existe en algún otro sitio.

alter table plan_items drop constraint if exists plan_items_periodicity_check;
alter table plan_items add constraint plan_items_periodicity_check
  check (periodicity in ('once', 'monthly', 'quarterly', 'biannual', 'annual', 'yearly'));
