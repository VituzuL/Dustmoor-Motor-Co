-- Gold: what people read. Each event counts on the day it happened, the same rule as in 01-data-platform.
create or replace table gold.sales_daily using delta cluster by (date) as
with events as (
  select cast(created_at as date) as date, channel, 1 as leads, 0 as wins, 0 as revenue from silver.leads
  union all
  select cast(d.closed_at as date), l.channel, 0, 1, d.amount
  from silver.deals as d
  join silver.bookings as b on b.booking_id = d.booking_id
  join silver.leads as l on l.lead_id = b.lead_id
  where d.stage = 'won'
)
select date, channel, sum(leads) as leads, sum(wins) as wins, sum(revenue) as revenue
from events
group by date, channel;

-- Discount against the price that was valid on the closing day, not against today's price.
create or replace table gold.discount_by_model using delta as
select d.model, date_trunc('month', d.closed_at) as month, sum(d.units) as units,
  1 - sum(d.amount) / sum(d.units * p.price) as discount
from silver.deals as d
join silver.model_price as p
  on p.model = d.model and cast(d.closed_at as date) >= p.valid_from and (p.valid_to is null or cast(d.closed_at as date) < p.valid_to)
where d.stage = 'won'
group by d.model, date_trunc('month', d.closed_at);
