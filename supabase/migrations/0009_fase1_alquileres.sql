-- =====================================================================
-- A&P Real Estate · CRM
-- Fase 1 — Alquileres e inquilinos.
--
-- Amplía `rooms` para que el inquilino y su contrato (que seguimos guardando
-- embebidos en la habitación) puedan expresar lo que piden las pantallas de
-- Alquileres e Inquilinos: estado del contrato más allá de hecho/pendiente,
-- datos de contacto del inquilino, co-titulares, actualización de IPC y los
-- meses ya facturados (en paralelo a rent_paid).
--
-- Y añade a `properties` los costes fijos mensuales del piso (IBI, comunidad,
-- seguro). De momento solo forman parte del modelo; se usarán en la Fase 3
-- (liquidación del mes). Suministros ya viven en monthly_costs.
--
-- `contract_done` se mantiene: lo usan Contratos, el Panel y los avisos. La
-- app lo deja sincronizado con contract_status (firmado/adenda ⇒ hecho).
-- =====================================================================

-- Estado del contrato de una habitación.
do $$ begin
  create type contract_status as enum ('sin_firmar', 'en_revision', 'firmado', 'adenda', 'no_tiene');
exception
  when duplicate_object then null;
end $$;

alter table rooms add column if not exists contract_status contract_status not null default 'sin_firmar';
-- Para las habitaciones que ya existen, el nuevo estado sale del booleano previo.
update rooms set contract_status = case when contract_done then 'firmado' else 'sin_firmar' end
  where contract_status = 'sin_firmar';

-- Datos del inquilino (hasta ahora solo había nombre y teléfono).
alter table rooms add column if not exists tenant_email    text;
alter table rooms add column if not exists tenant_document text;
-- Co-titulares del contrato: [{ "name": "…", "phone": "…", "document": "…" }]
alter table rooms add column if not exists co_tenants      jsonb not null default '[]'::jsonb;

-- Actualización de renta por IPC: si el contrato la contempla y cuándo toca.
alter table rooms add column if not exists ipc_update boolean not null default false;
alter table rooms add column if not exists ipc_date   date;

-- Meses (día 1) ya facturados al inquilino, en paralelo a rent_paid (cobrados).
alter table rooms add column if not exists rent_invoiced jsonb not null default '[]'::jsonb;

-- Costes fijos mensuales del piso (se reparten por m² en la liquidación).
alter table properties add column if not exists ibi       numeric(12,2);
alter table properties add column if not exists comunidad numeric(12,2);
alter table properties add column if not exists seguro    numeric(12,2);
