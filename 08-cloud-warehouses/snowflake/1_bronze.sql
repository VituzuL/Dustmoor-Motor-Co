-- Bronze: files land in a stage and COPY INTO appends them. COPY remembers each file, so a second run loads nothing twice.
create warehouse if not exists loading_wh warehouse_size = 'XSMALL' auto_suspend = 60 auto_resume = true;
create database if not exists dustmoor;
use database dustmoor;
create schema if not exists bronze;
create schema if not exists silver;
create schema if not exists gold;

create file format if not exists bronze.csv_file type = csv skip_header = 1 field_optionally_enclosed_by = '"' null_if = ('', 'NULL');
create stage if not exists bronze.landing file_format = bronze.csv_file;

create table if not exists bronze.leads_raw (lead_id string, created_at string, channel string, campaign string, country string, buyer string, _file string, _loaded_at timestamp_ntz);
create table if not exists bronze.bookings_raw (booking_id string, lead_id string, booked_at string, meeting_at string, status string, owner string, _file string, _loaded_at timestamp_ntz);
create table if not exists bronze.deals_raw (deal_id string, booking_id string, closed_at string, stage string, model string, units string, amount string, _file string, _loaded_at timestamp_ntz);
create table if not exists bronze.price_list_raw (model string, price string, valid_from string, _file string, _loaded_at timestamp_ntz);

copy into bronze.leads_raw from (select $1, $2, $3, $4, $5, $6, metadata$filename, current_timestamp()::timestamp_ntz from @bronze.landing/leads/) on_error = 'abort_statement';
copy into bronze.bookings_raw from (select $1, $2, $3, $4, $5, $6, metadata$filename, current_timestamp()::timestamp_ntz from @bronze.landing/bookings/) on_error = 'abort_statement';
copy into bronze.deals_raw from (select $1, $2, $3, $4, $5, $6, $7, metadata$filename, current_timestamp()::timestamp_ntz from @bronze.landing/deals/) on_error = 'abort_statement';
copy into bronze.price_list_raw from (select $1, $2, $3, metadata$filename, current_timestamp()::timestamp_ntz from @bronze.landing/price_list/) on_error = 'abort_statement';
