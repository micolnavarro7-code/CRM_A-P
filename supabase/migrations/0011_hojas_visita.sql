-- =====================================================================
-- A&P Real Estate · CRM
-- 0011 · Hojas de visita firmadas + mini-módulo de citas (visitas)
--
-- Añade:
--   · citas: visitas programadas (punto de entrada para generar la hoja).
--   · plantillas_hoja_visita: texto legal editable con {{variables}} y versión.
--   · hojas_visita: la hoja en sí (correlativo HV-2026-0001, estado, PDF…).
--   · hojas_visita_firmantes: uno o varios visitantes con su firma (PNG).
--   · hojas_visita_tokens: enlace público de firma remota (un solo uso, 48 h).
--
-- Novedad de seguridad: es el PRIMER dato con visibilidad POR AGENTE.
--   El resto del CRM es por workspace (0007): todo el equipo lo comparte.
--   Aquí, dentro del workspace, cada agente ve SOLO sus citas y hojas; un
--   administrador (team_members.role = 'admin') las ve todas. Para ello se
--   añade `role` a team_members y el helper is_admin().
--
-- El enlace de firma remota NO abre nada a anónimos en la base de datos: se
-- sirve desde Edge Functions con service_role y un token de un solo uso, así
-- que en la URL solo viaja el token (ningún dato personal).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Rol de equipo y nombre visible del agente
-- ---------------------------------------------------------------------
alter table team_members add column if not exists role text not null default 'member'; -- member | admin
alter table team_members add column if not exists name text;                           -- nombre que sale en la hoja

-- ¿El usuario autenticado es administrador? security definer para poder leer
-- team_members sin depender de su RLS (igual que current_workspace()).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where user_id = auth.uid() and role = 'admin'
  )
$$;

-- ---------------------------------------------------------------------
-- 2. Citas (visitas)
--   Mini-agenda: una fila por visita programada. Desde ella se genera la
--   hoja de visita (precarga inmueble, fecha, hora, agente y cliente).
-- ---------------------------------------------------------------------
create type cita_estado as enum ('pendiente', 'realizada', 'cancelada');

create table citas (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null default public.current_workspace(),
  property_id   uuid references properties(id) on delete set null,
  contact_id    uuid references contacts(id) on delete set null,
  agente_id     uuid not null default auth.uid(),      -- dueño de la cita (RLS por agente)
  titulo        text,
  fecha_hora    timestamptz not null,
  estado        cita_estado not null default 'pendiente',
  notes         text,
  created_at    timestamptz not null default now()
);
create index on citas (workspace_id);
create index on citas (agente_id);
create index on citas (property_id);
create index on citas (contact_id);
create index on citas (fecha_hora);

-- ---------------------------------------------------------------------
-- 3. Plantillas del texto legal
--   Texto con variables {{agencia}} {{cif}} {{inmueble}} {{fecha}}
--   {{plazo_meses}} {{honorarios}}. Solo una `activa` por workspace (la que
--   se propone al crear una hoja). La hoja congela el texto ya renderizado,
--   así que editar o cambiar la plantilla NO altera las hojas existentes.
-- ---------------------------------------------------------------------
create table plantillas_hoja_visita (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null default public.current_workspace(),
  nombre        text not null,
  texto         text not null,
  version       int not null default 1,
  activa        boolean not null default false,
  created_at    timestamptz not null default now()
);
create index on plantillas_hoja_visita (workspace_id);

-- ---------------------------------------------------------------------
-- 4. Hojas de visita
-- ---------------------------------------------------------------------
create type hoja_tipo_operacion as enum ('venta', 'alquiler', 'habitacion');
create type hoja_estado as enum ('borrador', 'pendiente_firma', 'firmada', 'anulada');

create table hojas_visita (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null default public.current_workspace(),
  numero            text,                                   -- HV-2026-0001 (lo pone la app; trigger de respaldo)
  inmueble_id       uuid references properties(id) on delete set null,
  cita_id           uuid references citas(id) on delete set null,
  agente_id         uuid not null default auth.uid(),       -- agente que la crea (RLS por agente)
  tipo_operacion    hoja_tipo_operacion not null,
  fecha_hora_visita timestamptz,
  estado            hoja_estado not null default 'borrador',
  pdf_path          text,                                   -- ruta en el bucket privado hojas-visita
  pdf_hash          text,                                   -- SHA-256 del PDF firmado
  -- Plantilla usada: id + versión + TEXTO YA RENDERIZADO (congelado).
  plantilla_id      uuid references plantillas_hoja_visita(id) on delete set null,
  plantilla_version int,
  texto_legal       text,                                   -- snapshot con las variables ya sustituidas
  -- Valores de las variables rellenables de la plantilla.
  plazo_meses       int,
  honorarios        text,
  -- Traza del firmante (del enlace remoto o del dispositivo de la visita).
  geolocalizacion   jsonb,                                  -- { lat, lng, acc } opcional
  firma_ip          text,
  firma_user_agent  text,
  motivo_anulacion  text,
  created_at        timestamptz not null default now(),
  unique (workspace_id, numero)
);
create index on hojas_visita (workspace_id);
create index on hojas_visita (agente_id);
create index on hojas_visita (inmueble_id);
create index on hojas_visita (cita_id);
create index on hojas_visita (estado);

-- Correlativo de respaldo: la app ya calcula el número (tiene todas las hojas
-- en memoria), pero si llega una hoja sin número lo generamos aquí por
-- workspace y año: HV-2026-0001, 0002…
create or replace function public.hoja_numero()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  y text := to_char(coalesce(new.created_at, now()), 'YYYY');
  n int;
begin
  if new.numero is not null and new.numero <> '' then
    return new;
  end if;
  select coalesce(max((substring(numero from 'HV-[0-9]{4}-([0-9]+)'))::int), 0) + 1
    into n
    from public.hojas_visita
    where workspace_id = new.workspace_id
      and numero like 'HV-' || y || '-%';
  new.numero := 'HV-' || y || '-' || lpad(n::text, 4, '0');
  return new;
end $$;

create trigger trg_hoja_numero
  before insert on hojas_visita
  for each row execute function public.hoja_numero();

-- ---------------------------------------------------------------------
-- 5. Firmantes (uno o varios por hoja)
-- ---------------------------------------------------------------------
create table hojas_visita_firmantes (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null default public.current_workspace(),
  hoja_id               uuid not null references hojas_visita(id) on delete cascade,
  contacto_id           uuid references contacts(id) on delete set null,
  nombre                text not null,
  dni                   text,
  telefono              text,
  email                 text,
  acepta_comunicaciones boolean not null default false,
  firma_path            text,            -- PNG en el bucket privado hojas-visita
  firmado_at            timestamptz,
  created_at            timestamptz not null default now()
);
create index on hojas_visita_firmantes (hoja_id);

-- ---------------------------------------------------------------------
-- 6. Tokens del enlace de firma remota (un solo uso, caducidad 48 h)
--   Sin RLS para anónimos: solo las Edge Functions (service_role) los tocan.
-- ---------------------------------------------------------------------
create table hojas_visita_tokens (
  token        text primary key,
  workspace_id uuid not null,
  hoja_id      uuid not null references hojas_visita(id) on delete cascade,
  expires_at   timestamptz not null,
  used_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index on hojas_visita_tokens (hoja_id);

-- ---------------------------------------------------------------------
-- 7. Filas nuevas → workspace del creador (como el resto del CRM, 0007)
-- ---------------------------------------------------------------------
-- (citas, plantillas, hojas y firmantes ya tienen el default current_workspace();
--  tokens se crea siempre desde la Edge Function con el workspace de la hoja.)

-- ---------------------------------------------------------------------
-- 8. RLS
--   · plantillas: por workspace (config de agencia). Leer todo el equipo;
--     crear/editar solo administradores.
--   · citas, hojas y firmantes: por workspace Y por agente (o admin).
-- ---------------------------------------------------------------------
alter table citas                   enable row level security;
alter table plantillas_hoja_visita  enable row level security;
alter table hojas_visita            enable row level security;
alter table hojas_visita_firmantes  enable row level security;
alter table hojas_visita_tokens     enable row level security;

-- Plantillas: lectura para el workspace; escritura solo admin.
create policy "plantillas_select" on plantillas_hoja_visita for select to authenticated
  using (workspace_id = public.current_workspace());
create policy "plantillas_write" on plantillas_hoja_visita for all to authenticated
  using (workspace_id = public.current_workspace() and public.is_admin())
  with check (workspace_id = public.current_workspace() and public.is_admin());

-- Citas: cada agente las suyas; admin, todas.
create policy "citas_rw" on citas for all to authenticated
  using (workspace_id = public.current_workspace() and (agente_id = auth.uid() or public.is_admin()))
  with check (workspace_id = public.current_workspace() and (agente_id = auth.uid() or public.is_admin()));

-- Hojas: cada agente las suyas; admin, todas.
create policy "hojas_rw" on hojas_visita for all to authenticated
  using (workspace_id = public.current_workspace() and (agente_id = auth.uid() or public.is_admin()))
  with check (workspace_id = public.current_workspace() and (agente_id = auth.uid() or public.is_admin()));

-- Firmantes: heredan el acceso de su hoja.
create policy "firmantes_rw" on hojas_visita_firmantes for all to authenticated
  using (exists (
    select 1 from public.hojas_visita h
    where h.id = hoja_id
      and h.workspace_id = public.current_workspace()
      and (h.agente_id = auth.uid() or public.is_admin())))
  with check (exists (
    select 1 from public.hojas_visita h
    where h.id = hoja_id
      and h.workspace_id = public.current_workspace()
      and (h.agente_id = auth.uid() or public.is_admin())));

-- Tokens: nadie desde el cliente (solo Edge Functions con service_role).
-- RLS activado sin políticas ⇒ el rol authenticated/anon no ve ni escribe nada.

-- ---------------------------------------------------------------------
-- 9. Storage: bucket privado para PDFs y firmas, aislado por workspace
--   Convención de ruta: "{workspace_id}/hojas/{hoja_id}/...". Se accede
--   siempre con URLs firmadas temporales. Las Edge Functions (service_role)
--   escriben los PDF; la app sube las firmas desde la visita.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('hojas-visita', 'hojas-visita', false)
on conflict do nothing;

create policy "hojas_visita_storage" on storage.objects for all to authenticated
  using (bucket_id = 'hojas-visita'
         and (storage.foldername(name))[1] = public.current_workspace()::text)
  with check (bucket_id = 'hojas-visita'
         and (storage.foldername(name))[1] = public.current_workspace()::text);
