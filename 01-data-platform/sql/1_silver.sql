-- Silver: one clean row per real-world event. Fix types, names and duplicates here, never in a dashboard.
create or replace table silver.ads as
select distinct cast(date as date) as date, channel, campaign, impressions, clicks, spend
from bronze.ads;

create or replace table silver.leads as
select
  lead_id,
  created_at,
  case lower(trim(channel))
    when 'paid social' then 'Paid Social'
    when 'paid search' then 'Paid Search'
    when 'email' then 'Email'
    when 'organic search' then 'Organic Search'
    when 'referral' then 'Referral'
    else 'Unmapped'
  end as channel,
  coalesce(campaign, '(not tracked)') as campaign,
  country,
  case buyer when 'rider' then 'Rider' when 'dealer' then 'Dealer' when 'club' then 'Club' else 'Unmapped' end as buyer
from bronze.leads
qualify row_number() over (partition by lead_id order by created_at) = 1;

create or replace table silver.bookings as select * from bronze.bookings;
create or replace table silver.deals as select * from bronze.deals;
create or replace table silver.sensors as select * from bronze.sensors;
create or replace table silver.failures as select * from bronze.failures;
create or replace table silver.production as
select * replace (cast(date as date) as date), total_units - scrap_units as good_units from bronze.production;
create or replace table silver.downtime as select * replace (cast(date as date) as date) from bronze.downtime;
