-- =====================================================================
-- A&P Real Estate · CRM
-- Alquiler convencional (piso entero) dentro de la categoría «habitaciones».
--
-- Un piso de habitaciones puede explotarse de dos formas (properties.rental_mode):
--   · habitaciones → una habitación y un contrato por inquilino (lo de siempre).
--   · convencional → el piso completo a un solo inquilino con un único contrato.
--
-- En ambos casos el inquilino y su contrato siguen viviendo en `rooms`: en
-- convencional hay una sola «unidad» que representa la vivienda completa, así
-- que toda la maquinaria de Alquileres, Inquilinos y Contratos sirve igual.
--
-- Se amplía `rooms` con lo propio de un arrendamiento de vivienda: fianza,
-- duración del contrato, nº de ocupantes, mascotas, gastos repercutidos y el
-- reparto de suministros (quién paga cada cosa). En «por habitaciones» quedan
-- a null / valores por defecto.
-- =====================================================================

-- Modo de explotación del piso (solo relevante en la categoría «habitaciones»).
alter table properties add column if not exists rental_mode text not null default 'habitaciones';  -- habitaciones | convencional

-- Fianza / depósito del contrato.
alter table rooms add column if not exists deposit               numeric(12,2);  -- importe de la fianza (€)
alter table rooms add column if not exists deposit_date          date;           -- fecha de entrega
alter table rooms add column if not exists deposit_returned_date date;           -- fecha de devolución (null = no devuelta)

-- Plazo y ocupación de la vivienda.
alter table rooms add column if not exists duration_months       int;            -- duración del contrato en meses
alter table rooms add column if not exists occupants             int;            -- nº de personas que viven en la vivienda
alter table rooms add column if not exists pets                  boolean not null default false;  -- se permiten mascotas

-- Gastos repercutidos aparte de la renta y reparto de suministros.
alter table rooms add column if not exists extra_charges         numeric(12,2);  -- € /mes además de la renta
-- utilities: { "agua": "inquilino", "luz": "propietario", "gas": "incluido", ... }
alter table rooms add column if not exists utilities             jsonb not null default '{}'::jsonb;
