-- =====================================================================
-- A&P Real Estate · CRM
-- Datos de ejemplo de HOJAS DE VISITA (opcional).
--
-- Ejecútalo UNA VEZ después de 0011_hojas_visita.sql si quieres cargar una
-- plantilla activa y cinco hojas de ejemplo en distintos estados sobre la base
-- de datos real. Es idempotente: no duplica si ya hay plantilla u hojas.
--
-- En modo local (sin Supabase) estos ejemplos ya se cargan solos (seed de la
-- app). Este script es solo para el proyecto Supabase ya poblado.
-- =====================================================================
do $$
declare
  ws        uuid;
  agente    uuid;
  plant     uuid;
  props     uuid[];
  p1        uuid;
  p2        uuid;
  p3        uuid;
  p4        uuid;
  p5        uuid;
  texto     text;
  hid       uuid;
begin
  -- Workspace y agente (preferimos un administrador).
  select workspace_id into ws from team_members order by created_at limit 1;
  if ws is null then raise notice 'No hay team_members: nada que sembrar.'; return; end if;
  select user_id into agente from team_members where workspace_id = ws order by (role = 'admin') desc, created_at limit 1;

  -- Si ya hay hojas en el workspace, no tocamos nada.
  if exists (select 1 from hojas_visita where workspace_id = ws) then
    raise notice 'Ya hay hojas de visita: no se siembran ejemplos.';
    return;
  end if;

  -- Plantilla activa (si no existe ya una).
  select id into plant from plantillas_hoja_visita where workspace_id = ws and activa limit 1;
  if plant is null then
    insert into plantillas_hoja_visita (workspace_id, nombre, texto, version, activa)
    values (ws, 'Hoja de visita estándar',
      'HOJA DE VISITA' || chr(10) || chr(10) ||
      '{{agencia}}, con CIF {{cif}}, deja constancia de que el firmante ha visitado, acompañado por un agente de la Agencia, el inmueble {{inmueble}}, con fecha {{fecha}}.' || chr(10) || chr(10) ||
      'Si formaliza la compra o el arrendamiento de este inmueble en un plazo de {{plazo_meses}} meses, se devengarán honorarios de {{honorarios}}.' || chr(10) || chr(10) ||
      'PROTECCIÓN DE DATOS. Los datos se tratan por {{agencia}} para gestionar la visita; puede ejercer sus derechos ante la Agencia.',
      1, true)
    returning id into plant;
  end if;

  -- Hasta 5 propiedades del workspace para repartir las hojas.
  select array_agg(id order by created_at) into props from (select id, created_at from properties where workspace_id = ws limit 5) q;
  if props is null then raise notice 'No hay propiedades: nada que sembrar.'; return; end if;
  p1 := props[1]; p2 := coalesce(props[2], p1); p3 := coalesce(props[3], p1); p4 := coalesce(props[4], p1); p5 := coalesce(props[5], p1);

  -- Texto legal congelado de ejemplo (sustitución básica de variables).
  texto := (select texto from plantillas_hoja_visita where id = plant);
  texto := replace(replace(texto, '{{agencia}}', 'A&P Real Estate S.L.'), '{{cif}}', 'B00000000');

  -- 1) Firmada
  insert into hojas_visita (workspace_id, inmueble_id, agente_id, tipo_operacion, fecha_hora_visita, estado, plantilla_id, plantilla_version, texto_legal, plazo_meses, honorarios, firma_ip, firma_user_agent)
  values (ws, p1, agente, 'habitacion', now() - interval '20 days', 'firmada', plant, 1, texto, 12, 'una mensualidad de renta + IVA', '83.45.12.9', 'Mozilla/5.0 (iPhone)')
  returning id into hid;
  insert into hojas_visita_firmantes (workspace_id, hoja_id, nombre, dni, telefono, email, acepta_comunicaciones, firmado_at)
  values (ws, hid, 'Carlos Ibáñez', '51234567A', '600 111 222', 'carlos.ibanez@correo.com', true, now() - interval '20 days');

  -- 2) Firmada (venta, dos firmantes)
  insert into hojas_visita (workspace_id, inmueble_id, agente_id, tipo_operacion, fecha_hora_visita, estado, plantilla_id, plantilla_version, texto_legal, plazo_meses, honorarios)
  values (ws, p2, agente, 'venta', now() - interval '14 days', 'firmada', plant, 1, texto, 12, 'el 3 % del precio de compraventa + IVA')
  returning id into hid;
  insert into hojas_visita_firmantes (workspace_id, hoja_id, nombre, dni, telefono, email, firmado_at) values
    (ws, hid, 'Marta Gil Prado', '70111222B', '655 010 203', 'marta.gil@correo.com', now() - interval '14 days'),
    (ws, hid, 'Javier Soto Ruiz', '70333444C', '655 010 204', 'javier.soto@correo.com', now() - interval '14 days');

  -- 3) Pendiente de firma
  insert into hojas_visita (workspace_id, inmueble_id, agente_id, tipo_operacion, fecha_hora_visita, estado, plantilla_id, plantilla_version, texto_legal, plazo_meses, honorarios)
  values (ws, p3, agente, 'alquiler', now() + interval '1 day', 'pendiente_firma', plant, 1, texto, 12, 'una mensualidad de renta + IVA')
  returning id into hid;
  insert into hojas_visita_firmantes (workspace_id, hoja_id, nombre, telefono, email)
  values (ws, hid, 'Elena Navarro', '622 334 455', 'elena.navarro@correo.com');

  -- 4) Borrador
  insert into hojas_visita (workspace_id, inmueble_id, agente_id, tipo_operacion, fecha_hora_visita, estado, plantilla_id, plantilla_version, plazo_meses)
  values (ws, p4, agente, 'alquiler', now() + interval '3 days', 'borrador', plant, 1, 12);

  -- 5) Anulada
  insert into hojas_visita (workspace_id, inmueble_id, agente_id, tipo_operacion, fecha_hora_visita, estado, plantilla_id, plantilla_version, texto_legal, motivo_anulacion)
  values (ws, p5, agente, 'habitacion', now() - interval '30 days', 'anulada', plant, 1, texto, 'El cliente no se presentó a la visita.');

  raise notice 'Hojas de visita de ejemplo creadas en el workspace %.', ws;
end $$;
