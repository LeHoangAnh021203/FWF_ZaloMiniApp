alter table public.customers
  add column if not exists follow_count integer not null default 0,
  add column if not exists unfollow_count integer not null default 0,
  add column if not exists last_followed_at timestamptz,
  add column if not exists last_unfollowed_at timestamptz;

update public.customers
set
  follow_count = case when followed_oa = true and follow_count = 0 then 1 else follow_count end,
  last_followed_at = case
    when followed_oa = true and last_followed_at is null then updated_at
    else last_followed_at
  end;

create table if not exists public.customer_follow_events (
  id uuid primary key default gen_random_uuid(),
  zalo_user_id text not null references public.customers(zalo_user_id) on delete cascade,
  id_by_oa text,
  event_type text not null check (event_type in ('FOLLOW', 'UNFOLLOW')),
  followed_oa boolean not null,
  source text not null default 'APP_SYNC',
  created_at timestamptz not null default now()
);

create index if not exists customer_follow_events_zalo_user_id_created_at_idx
  on public.customer_follow_events (zalo_user_id, created_at desc);
