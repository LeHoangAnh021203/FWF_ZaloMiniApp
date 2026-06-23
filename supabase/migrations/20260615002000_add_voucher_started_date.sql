alter table if exists public.vouchers
  add column if not exists started_date timestamptz;

update public.vouchers
set started_date = coalesce(started_date, created_at, now())
where started_date is null;

alter table if exists public.user_vouchers
  add column if not exists started_date timestamptz;

update public.user_vouchers user_voucher
set started_date = coalesce(user_voucher.started_date, voucher.started_date, user_voucher.created_at, now())
from public.vouchers voucher
where user_voucher.voucher_id = voucher.id
  and user_voucher.started_date is null;

update public.user_vouchers
set started_date = coalesce(started_date, created_at, now())
where started_date is null;
