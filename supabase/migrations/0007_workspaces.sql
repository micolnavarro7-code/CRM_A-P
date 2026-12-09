-- =====================================================================
-- A&P Real Estate · CRM
-- 0007 · Espacios de trabajo (multi-tenant)
--
-- Hasta ahora el CRM era de una sola empresa: cualquier miembro del equipo
-- veía y tocaba TODO. Esta migración introduce el concepto de "workspace":
--   · Cada miembro de team_members pertenece a un workspace.
--   · Cada fila de datos pertenece a un workspace.
--   · Las políticas pasan de "si eres miembro, ves todo" a
--     "ves solo las filas de tu workspace".
--
-- El equipo actual (y todos sus datos) queda en un único workspace, así que
-- no cambia nada para ellos. Un miembro nuevo recibe por defecto un workspace
-- propio y vacío (CRM de 0) y nadie ve lo del otro.
--
-- Reversible: para volver atrás, restaurar las políticas team_all_* de
-- 0001_schema.sql y quitar las columnas workspace_id.
-- =====================================================================

-- --- 1. Columna workspace_id (nullable de momento) -------------------
-- team_members primero: la función current_workspace() la referencia.
alter table team_members add column if not exists workspace_id uuid;

-- Workspace del usuario autenticado.
--   security definer → puede leer team_members sin depender de su RLS.
--   stable           → se puede usar en DEFAULT de columnas y en las políticas.
create or replace function public.current_workspace()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select workspace_id from public.team_members where user_id = auth.uid()
$$;

do $$
declare t text;
begin
  foreach t in array array['contacts','properties','rooms','bookings','monthly_costs',
    'transactions','commissions','deposits','invoices','remittances','maintenance_tickets','documents']
  loop
    execute format('alter table %I add column if not exists workspace_id uuid', t);
  end loop;
end $$;

-- --- 2. El equipo actual y TODOS los datos → un mismo workspace ------
do $$
declare team_ws uuid := gen_random_uuid();
declare t text;
begin
  update team_members set workspace_id = team_ws where workspace_id is null;
  foreach t in array array['contacts','properties','rooms','bookings','monthly_costs',
    'transactions','commissions','deposits','invoices','remittances','maintenance_tickets','documents']
  loop
    execute format('update %I set workspace_id = $1 where workspace_id is null', t) using team_ws;
  end loop;
end $$;

-- --- 3. Obligatorio + estampado automático --------------------------
-- Miembros nuevos → workspace propio (CRM de 0).
alter table team_members alter column workspace_id set not null;
alter table team_members alter column workspace_id set default gen_random_uuid();

-- Filas nuevas → el workspace del usuario que las crea (sin tocar la app).
do $$
declare t text;
begin
  foreach t in array array['contacts','properties','rooms','bookings','monthly_costs',
    'transactions','commissions','deposits','invoices','remittances','maintenance_tickets','documents']
  loop
    execute format('alter table %I alter column workspace_id set not null', t);
    execute format('alter table %I alter column workspace_id set default public.current_workspace()', t);
    execute format('create index if not exists %I on %I (workspace_id)', t || '_workspace_idx', t);
  end loop;
end $$;

-- --- 4. Políticas: cada quien ve solo su workspace ------------------
do $$
declare t text;
begin
  foreach t in array array['contacts','properties','rooms','bookings','monthly_costs',
    'transactions','commissions','deposits','invoices','remittances','maintenance_tickets','documents']
  loop
    execute format('drop policy if exists "team_all_%1$s" on %1$I', t);
    execute format($p$create policy "ws_all_%1$s" on %1$I for all to authenticated
      using (workspace_id = public.current_workspace())
      with check (workspace_id = public.current_workspace())$p$, t);
  end loop;
end $$;

-- --- 5. Storage: ficheros aislados por workspace --------------------
-- Convención: guardar los documentos bajo "{workspace_id}/...". La función
-- de subida (aún no implementada en la app) debe prefijar la ruta con el
-- workspace. Mientras no haya subidas, no afecta a nada.
drop policy if exists "team_documentos" on storage.objects;
create policy "ws_documentos" on storage.objects for all to authenticated
  using (bucket_id = 'documentos'
         and (storage.foldername(name))[1] = public.current_workspace()::text)
  with check (bucket_id = 'documentos'
         and (storage.foldername(name))[1] = public.current_workspace()::text);
