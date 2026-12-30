-- Each check returns the number of bad rows. Zero means pass.
-- name | layer | severity | query
Lead IDs are unique | silver | critical | select count(*) - count(distinct lead_id) from silver.leads
Every channel is mapped | silver | critical | select count(*) from silver.leads where channel = 'Unmapped'
Every booking has a lead | silver | critical | select count(*) from silver.bookings b anti join silver.leads l using (lead_id)
Every deal has a booking | silver | critical | select count(*) from silver.deals d anti join silver.bookings b using (booking_id)
Meetings happen after booking | silver | warning | select count(*) from silver.bookings where meeting_at < booked_at
Ad spend is never negative | silver | critical | select count(*) from silver.ads where spend < 0
Ad days have no duplicates | silver | critical | select count(*) - count(distinct (date, channel, campaign)) from silver.ads
Good units never exceed total | silver | critical | select count(*) from silver.production where good_units > total_units
Gold spend equals silver spend | gold | critical | select cast(abs((select sum(spend) from gold.marketing_daily) - (select sum(spend) from silver.ads)) > 0.01 as int)
Gold leads equal silver leads | gold | critical | select abs((select sum(leads) from gold.marketing_daily) - (select count(*) from silver.leads))
Gold wins equal won deals | gold | critical | select abs((select sum(wins) from gold.marketing_daily) - (select count(*) from silver.deals where stage = 'won'))
Cohort wins equal won deals | gold | critical | select abs((select sum(wins) from gold.campaign_cohort) - (select count(*) from silver.deals where stage = 'won'))
Cohort spend equals silver spend | gold | critical | select cast(abs((select sum(spend) from gold.campaign_cohort) - (select sum(spend) from silver.ads)) > 0.01 as int)
Rep revenue equals won revenue | gold | critical | select cast(abs((select sum(revenue) from gold.sales_rep_daily) - (select sum(amount) from silver.deals where stage = 'won')) > 0.01 as int)
OEE stays between 0 and 1 | gold | critical | select count(*) from gold.factory_daily where good_ideal_minutes > planned_minutes
No day is missing in marketing | gold | warning | select datediff('day', min(date), max(date)) + 1 - count(distinct date) from gold.marketing_daily
Untracked campaigns under 5% | gold | warning | select cast(avg(cast(campaign = '(not tracked)' and channel in ('Paid Social','Paid Search','Email') as int)) > 0.05 as int) from silver.leads
Model revenue equals won revenue | gold | critical | select cast(abs((select sum(revenue) from gold.model_daily) - (select sum(amount) from silver.deals where stage = 'won')) > 0.01 as int)
