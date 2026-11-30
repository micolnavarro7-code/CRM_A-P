-- =====================================================================
-- A&P Real Estate · CRM
-- Fase 1 de nuevas funciones: teléfono del inquilino, pagos de renta por mes
-- y comisión de gestión cobrada por mes.
--
-- Los meses pagados se guardan como jsonb con una lista de días 1 de mes
-- ("2026-03-01"), igual que la app los maneja en modo local.
-- =====================================================================

-- #4 · Teléfono del inquilino de cada habitación.
alter table rooms add column if not exists tenant_phone text;

-- #2 · Meses (día 1) en los que el inquilino ya ha pagado la renta.
alter table rooms add column if not exists rent_paid jsonb not null default '[]'::jsonb;

-- #5 · Meses (día 1) en los que el propietario ya nos ha pagado la comisión
--      de gestión (solo se usa en Huertas, Bardala y Puente Colgante).
alter table properties add column if not exists commission_paid jsonb not null default '[]'::jsonb;
