-- =====================================================================
-- v_resumen_mensual: «reservas» cuenta igual que la app (contarReservas en calc.ts):
-- cada fila «reserva» suma 1 y cada resumen mensual su bookings_count.
-- Un resumen sin bookings_count no suma nada.
-- Solo cambia esa columna; el resto es la vista de 0001_schema.sql.
-- =====================================================================
create or replace view v_resumen_mensual with (security_invoker = on) as
with meses as (
  select p.id as property_id, generate_series(
           date_trunc('year', current_date)::date,
           (date_trunc('year', current_date) + interval '11 months')::date,
           interval '1 month')::date as month
  from properties p
),
res as (
  select property_id, month,
         sum(price) total, sum(platform_fee) comision,
         sum(cleaning) limpieza, sum(net_profit) beneficio,
         count(*) filter (where kind = 'reserva') + coalesce(sum(bookings_count), 0) reservas
  from bookings group by 1, 2
)
select
  m.property_id, m.month, p.business_model,
  coalesce(r.total, 0)      as total,
  coalesce(r.comision, 0)   as comision,
  coalesce(r.limpieza, 0)   as limpieza,
  coalesce(r.beneficio, 0)  as beneficio,
  coalesce(r.reservas, 0)   as reservas,
  round(coalesce(r.beneficio, 0) * p.agency_pct, 2)                       as parte_agencia,
  round(coalesce(r.beneficio, 0) * p.agency_pct / 1.21, 2)                as fact_si,
  round(coalesce(r.beneficio, 0) * (1 - p.agency_pct)
        + case when p.cleaning_by_owner then coalesce(r.limpieza, 0) else 0 end, 2) as pago_propietario,
  coalesce(c.rent, 0) as alquiler, coalesce(c.electricity, 0) as luz,
  coalesce(c.water, 0) as agua, coalesce(c.internet, 0) as internet,
  coalesce(r.beneficio, 0) - coalesce(c.rent, 0) - coalesce(c.electricity, 0)
    - coalesce(c.water, 0) - coalesce(c.internet, 0)                     as balance,
  case when coalesce(r.beneficio, 0) = 0 then null
       else (coalesce(r.beneficio, 0) - coalesce(c.rent, 0) - coalesce(c.electricity, 0)
             - coalesce(c.water, 0) - coalesce(c.internet, 0)) / r.beneficio end as pct
from meses m
join properties p on p.id = m.property_id
left join res r on r.property_id = m.property_id and r.month = m.month
left join monthly_costs c on c.property_id = m.property_id and c.month = m.month;
