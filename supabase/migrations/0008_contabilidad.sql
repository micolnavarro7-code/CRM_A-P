-- =====================================================================
-- A&P Real Estate · CRM
-- 0008 · Contabilidad interna de gestión
--
-- Amplía la tabla transactions para llevar el dinero real que entra y sale
-- (forma de pago, empresa/personal, justificante) y añade los socios, para
-- tratar los gastos personales pagados por la empresa como cuenta con el
-- socio (anticipo o retribución) en vez de gasto deducible.
--
-- Reutiliza el modelo de espacios de trabajo de 0007: cada fila lleva
-- workspace_id (default public.current_workspace()) y las políticas filtran
-- por workspace.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Socios (para el marcado empresa/personal). Se gestionan desde Ajustes.
-- ---------------------------------------------------------------------
create table partners (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  created_at   timestamptz not null default now(),
  workspace_id uuid not null default public.current_workspace()
);
create index partners_workspace_idx on partners (workspace_id);

alter table partners enable row level security;
create policy "ws_all_partners" on partners for all to authenticated
  using (workspace_id = public.current_workspace())
  with check (workspace_id = public.current_workspace());

-- ---------------------------------------------------------------------
-- Campos nuevos de contabilidad en transactions.
--   Todos con valor por defecto para no romper las filas existentes.
--   status (conciliado|pendiente) sigue siendo el estado de conciliación y
--   kind (ingreso|gasto) el signo del importe.
-- ---------------------------------------------------------------------
alter table transactions
  add column payment_method text not null default 'banco'
    check (payment_method in ('banco', 'bizum', 'efectivo')),
  -- empresa = contabilidad de la empresa; personal = gasto del socio pagado
  -- por la empresa (no deducible), que queda como cuenta con el socio.
  add column scope text not null default 'empresa'
    check (scope in ('empresa', 'personal')),
  add column partner_id uuid references partners(id) on delete set null,
  add column partner_entry text
    check (partner_entry in ('anticipo', 'retribucion')),
  add column has_receipt boolean not null default false,
  -- nº o referencia de factura/justificante; de su prefijo sale la serie (GES, TUR, CUE, ALQ…)
  add column invoice_ref text;

create index transactions_payment_method_idx on transactions (payment_method);
create index transactions_partner_idx on transactions (partner_id);
