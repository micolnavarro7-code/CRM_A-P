-- =====================================================================
-- Reservas individuales y resúmenes mensuales
--   El histórico se importa como una fila por mes y propiedad («resumen»).
--   En un resumen, entrada y salida son opcionales (sin fechas, el periodo
--   es `month`) y el canal puede ser «mixto», con el importe desglosado
--   por canal en channel_split:
--     {"booking": {"price", "platform_fee", "payout"}, "airbnb": {…}, "propia": {…}}
-- =====================================================================

create type booking_kind as enum ('reserva', 'resumen');

-- La app solo permite «mixto» en los resúmenes.
alter type booking_channel add value if not exists 'mixto';

alter table bookings
  add column kind            booking_kind not null default 'reserva',
  add column bookings_count  integer check (bookings_count >= 0),   -- nº de reservas del resumen
  add column nights_occupied integer check (nights_occupied >= 0),  -- noches ocupadas en el mes
  add column channel_split   jsonb,
  alter column check_in  drop not null,
  alter column check_out drop not null,
  add constraint bookings_fechas_reserva check (kind = 'resumen' or (check_in is not null and check_out is not null));
