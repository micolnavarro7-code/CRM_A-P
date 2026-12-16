-- =====================================================================
-- A&P Real Estate · CRM
-- Fase 2 — Incidencias (mantenimiento).
--
-- Amplía maintenance_tickets para el tablero kanban y el enlace público:
--   · estado 'comunicada' (avisado al proveedor, aún sin empezar)
--   · categoría del problema, habitación afectada, responsable interno
--   · origen (interno | enlace público) y fotos (data URLs en jsonb)
--
-- Y habilita el ENLACE PÚBLICO sin login: una vista con solo los datos
-- imprescindibles de los pisos para que el inquilino elija el suyo, y una
-- política que deja a un anónimo CREAR (solo crear) una incidencia abierta
-- de origen público. Las fotos viajan como data URLs dentro del propio
-- insert, así que no hace falta abrir el Storage a anónimos.
-- =====================================================================

-- Nuevo estado entre «abierta» y «en_curso».
alter type ticket_status add value if not exists 'comunicada';

alter table maintenance_tickets add column if not exists room_id   uuid references rooms(id) on delete set null;
alter table maintenance_tickets add column if not exists category  text not null default 'otros';   -- fontaneria, electricidad, puertas_ventanas, electrodomesticos, otros
alter table maintenance_tickets add column if not exists assignee  text;                             -- responsable interno
alter table maintenance_tickets add column if not exists origin    text not null default 'interno';  -- interno | enlace_publico
alter table maintenance_tickets add column if not exists photos    jsonb not null default '[]'::jsonb;
create index if not exists maintenance_tickets_room_id_idx on maintenance_tickets (room_id);

-- ---------------------------------------------------------------------
-- Enlace público: vista mínima de pisos y sus habitaciones.
-- security_invoker = off ⇒ se ejecuta como propietaria y salta el RLS,
-- pero solo expone id, nombre, ciudad y habitaciones (nunca importes ni
-- datos de inquilinos). Solo alquiler por habitaciones y turístico.
-- ---------------------------------------------------------------------
create or replace view v_pisos_publicos with (security_invoker = off) as
select
  p.id, p.name, p.city, p.category,
  coalesce(
    jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.name) filter (where r.id is not null),
    '[]'::jsonb
  ) as rooms
from properties p
left join rooms r on r.property_id = p.id
where p.category in ('habitaciones', 'turistico')
group by p.id;

grant select on v_pisos_publicos to anon;

-- ---------------------------------------------------------------------
-- El anónimo solo puede INSERTAR incidencias abiertas de origen público.
-- No puede leer, editar ni borrar nada.
-- ---------------------------------------------------------------------
drop policy if exists "ticket_public_insert" on maintenance_tickets;
create policy "ticket_public_insert" on maintenance_tickets for insert to anon
  with check (origin = 'enlace_publico' and status = 'abierta');
