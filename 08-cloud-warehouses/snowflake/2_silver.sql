-- Silver: only new rows are read (watermark), the last version of each key wins, and MERGE makes a second run harmless.
create table if not exists silver.leads (lead_id string, created_at timestamp_ntz, channel string, campaign string, country string, buyer string, _loaded_at timestamp_ntz);
create table if not exists silver.bookings (booking_id string, lead_id string, booked_at timestamp_ntz, meeting_at timestamp_ntz, status string, owner string, _loaded_at timestamp_ntz);
create table if not exists silver.deals (deal_id string, booking_id string, closed_at timestamp_ntz, stage string, model string, units int, amount number(12, 2), _loaded_at timestamp_ntz);
create table if not exists silver.model_price (model string, price number(12, 2), valid_from date, valid_to date, is_current boolean);

merge into silver.leads as t
using (
  select lead_id,
    try_cast(created_at as timestamp_ntz) as created_at,
    case lower(trim(channel)) when 'paid social' then 'Paid Social' when 'paid search' then 'Paid Search' when 'email' then 'Email'
      when 'organic search' then 'Organic Search' when 'referral' then 'Referral' else 'Unmapped' end as channel,
    coalesce(campaign, '(not tracked)') as campaign,
    country,
    initcap(buyer) as buyer, _loaded_at
  from bronze.leads_raw
  where _loaded_at > (select coalesce(max(_loaded_at), cast('1900-01-01' as timestamp_ntz)) from silver.leads)
  qualify row_number() over (partition by lead_id order by _loaded_at desc) = 1
) as s
on t.lead_id = s.lead_id
when matched then update set created_at = s.created_at, channel = s.channel, campaign = s.campaign, country = s.country, buyer = s.buyer, _loaded_at = s._loaded_at
when not matched then insert (lead_id, created_at, channel, campaign, country, buyer, _loaded_at) values (s.lead_id, s.created_at, s.channel, s.campaign, s.country, s.buyer, s._loaded_at);

merge into silver.bookings as t
using (
  select booking_id,
    lead_id,
    try_cast(booked_at as timestamp_ntz) as booked_at,
    try_cast(meeting_at as timestamp_ntz) as meeting_at,
    status,
    owner, _loaded_at
  from bronze.bookings_raw
  where _loaded_at > (select coalesce(max(_loaded_at), cast('1900-01-01' as timestamp_ntz)) from silver.bookings)
  qualify row_number() over (partition by booking_id order by _loaded_at desc) = 1
) as s
on t.booking_id = s.booking_id
when matched then update set lead_id = s.lead_id, booked_at = s.booked_at, meeting_at = s.meeting_at, status = s.status, owner = s.owner, _loaded_at = s._loaded_at
when not matched then insert (booking_id, lead_id, booked_at, meeting_at, status, owner, _loaded_at) values (s.booking_id, s.lead_id, s.booked_at, s.meeting_at, s.status, s.owner, s._loaded_at);

merge into silver.deals as t
using (
  select deal_id,
    booking_id,
    try_cast(closed_at as timestamp_ntz) as closed_at,
    stage,
    model,
    try_cast(units as int) as units,
    try_cast(amount as number(12, 2)) as amount, _loaded_at
  from bronze.deals_raw
  where _loaded_at > (select coalesce(max(_loaded_at), cast('1900-01-01' as timestamp_ntz)) from silver.deals)
  qualify row_number() over (partition by deal_id order by _loaded_at desc) = 1
) as s
on t.deal_id = s.deal_id
when matched then update set booking_id = s.booking_id, closed_at = s.closed_at, stage = s.stage, model = s.model, units = s.units, amount = s.amount, _loaded_at = s._loaded_at
when not matched then insert (deal_id, booking_id, closed_at, stage, model, units, amount, _loaded_at) values (s.deal_id, s.booking_id, s.closed_at, s.stage, s.model, s.units, s.amount, s._loaded_at);

-- Price list with history (SCD type 2). A price change closes the old row and opens a new one, so old deals keep the old price.
merge into silver.model_price as t
using (
  select model, try_cast(price as number(12, 2)) as price, cast(valid_from as date) as valid_from
  from bronze.price_list_raw
  qualify row_number() over (partition by model order by cast(valid_from as date) desc, _loaded_at desc) = 1
) as s
on t.model = s.model and t.is_current
when matched and t.price <> s.price then update set valid_to = s.valid_from, is_current = false;

insert into silver.model_price
select s.model, s.price, s.valid_from, null, true
from (
  select model, try_cast(price as number(12, 2)) as price, cast(valid_from as date) as valid_from
  from bronze.price_list_raw
  qualify row_number() over (partition by model order by cast(valid_from as date) desc, _loaded_at desc) = 1
) as s
where not exists (select 1 from silver.model_price as t where t.model = s.model and t.is_current);
