-- Gold: the only layer that dashboards and the assistant read. One definition per metric.

-- Grain: day x channel. Each event counts on the day it happened:
-- leads on creation, bookings on booking, meetings on the meeting day, wins on the closing day.
create or replace table gold.marketing_daily as
with events as (
  select date, channel, spend, clicks, 0 as leads, 0 as bookings, 0 as due, 0 as attended, 0 as wins, 0 as revenue
  from silver.ads
  union all
  select cast(created_at as date), channel, 0, 0, 1, 0, 0, 0, 0, 0 from silver.leads
  union all
  select cast(b.booked_at as date), l.channel, 0, 0, 0, 1, 0, 0, 0, 0
  from silver.bookings b join silver.leads l using (lead_id)
  union all
  select cast(b.meeting_at as date), l.channel, 0, 0, 0, 0, 1, cast(b.status = 'attended' as int), 0, 0
  from silver.bookings b join silver.leads l using (lead_id)
  where b.status <> 'scheduled'
  union all
  select cast(d.closed_at as date), l.channel, 0, 0, 0, 0, 0, 0, 1, d.amount
  from silver.deals d join silver.bookings b using (booking_id) join silver.leads l using (lead_id)
  where d.stage = 'won'
)
select date, channel,
  round(sum(spend), 2) as spend, sum(clicks) as clicks, sum(leads) as leads, sum(bookings) as bookings,
  sum(due) as meetings_due, sum(attended) as meetings_attended, sum(wins) as wins, round(sum(revenue), 2) as revenue
from events
where date <= (select max(date) from silver.ads)
group by all;

-- Grain: campaign, by month the lead arrived (cohort). Answers "did this campaign bring customers?"
create or replace table gold.campaign_cohort as
with cost as (
  select date_trunc('month', date) as month, channel, campaign, sum(spend) as spend from silver.ads group by all
), people as (
  select date_trunc('month', l.created_at)::date as month, l.channel, l.campaign,
    count(*) as leads, count(b.booking_id) as bookings,
    count(*) filter (b.status = 'attended') as meetings_attended,
    count(*) filter (d.stage = 'won') as wins,
    coalesce(sum(d.amount) filter (d.stage = 'won'), 0) as revenue
  from silver.leads l
  left join silver.bookings b using (lead_id)
  left join silver.deals d using (booking_id)
  group by all
)
select month, channel, campaign, round(coalesce(spend, 0), 2) as spend,
  coalesce(leads, 0) as leads, coalesce(bookings, 0) as bookings,
  coalesce(meetings_attended, 0) as meetings_attended, coalesce(wins, 0) as wins, round(coalesce(revenue, 0), 2) as revenue
from people full join cost using (month, channel, campaign);

create or replace table gold.sales_rep_daily as
select cast(b.meeting_at as date) as date, b.owner,
  count(*) as meetings_due,
  count(*) filter (b.status = 'attended') as meetings_attended,
  count(*) filter (d.stage = 'won') as wins,
  round(coalesce(sum(d.amount) filter (d.stage = 'won'), 0), 2) as revenue
from silver.bookings b left join silver.deals d using (booking_id)
where b.status <> 'scheduled'
group by all;

-- OEE = availability x performance x quality. Keep the parts, so any period can be re-aggregated.
create or replace table gold.factory_daily as
with stops as (select date, line, sum(minutes) as downtime_minutes from silver.downtime group by all)
select p.date, p.line, p.planned_minutes, least(coalesce(s.downtime_minutes, 0), 470) as downtime_minutes,
  p.total_units * p.ideal_minutes_per_unit as ideal_minutes, p.total_units, p.good_units,
  p.good_units * p.ideal_minutes_per_unit as good_ideal_minutes
from silver.production p left join stops s using (date, line);

create or replace table gold.downtime_daily as
select date, line, reason, sum(minutes) as minutes from silver.downtime group by all;

-- Grain: closing day x model x buyer type. Answers "which motorcycle sells, and to whom?"
create or replace table gold.model_daily as
select cast(d.closed_at as date) as date, d.model, l.buyer, l.country,
  count(*) as wins, sum(d.units) as units, round(sum(d.amount), 2) as revenue
from silver.deals d join silver.bookings b using (booking_id) join silver.leads l using (lead_id)
where d.stage = 'won'
group by all;
