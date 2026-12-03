-- Meses (día 1, "YYYY-MM-01") en los que el propietario ya ha pagado la comisión de gestión.
-- La app lo enviaba al guardar propiedades, pero la columna faltaba en el esquema.
alter table public.properties
  add column if not exists commission_paid jsonb not null default '[]'::jsonb;
