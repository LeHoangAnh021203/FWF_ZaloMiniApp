create extension if not exists pgcrypto;

create table if not exists public.customers (
  zalo_user_id text primary key,
  id_by_oa text,
  name text,
  avatar text,
  followed_oa boolean default false,
  follow_count integer not null default 0,
  unfollow_count integer not null default 0,
  last_followed_at timestamptz,
  last_unfollowed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  reward_name text not null,
  discount text not null,
  started_date timestamptz,
  expired_date timestamptz not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'USED', 'EXPIRED')),
  remaining_quantity integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.spin_tickets (
  id uuid primary key default gen_random_uuid(),
  zalo_user_id text not null references public.customers(zalo_user_id) on delete cascade,
  id_by_oa text,
  source text not null default 'FOLLOW_OA',
  status text not null default 'AVAILABLE' check (status in ('AVAILABLE', 'USED')),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists spin_tickets_one_follow_ticket
  on public.spin_tickets (zalo_user_id, source)
  where source = 'FOLLOW_OA';

create table if not exists public.user_vouchers (
  id uuid primary key default gen_random_uuid(),
  zalo_user_id text not null references public.customers(zalo_user_id) on delete cascade,
  voucher_id uuid references public.vouchers(id) on delete set null,
  spin_ticket_id uuid references public.spin_tickets(id) on delete set null,
  code text not null unique,
  reward_name text not null,
  discount text not null,
  started_date timestamptz,
  expired_date timestamptz not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'USED', 'EXPIRED')),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_vouchers_zalo_user_id_idx on public.user_vouchers (zalo_user_id);

insert into public.vouchers (code, reward_name, discount, started_date, expired_date, status, remaining_quantity)
values
  ('Z5AN', 'DVCT sáng da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('5RKO', 'DVCT săn chắc da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('LYJ2', 'DVCT chăm sóc mắt', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('K2O5', 'DVCT sáng da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('Q42Z', 'DVCT săn chắc da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('CT67', 'DVCT chăm sóc mắt', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('6FVW', 'DVCT sáng da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('2CWM', 'DVCT săn chắc da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('IO2A', 'DVCT chăm sóc mắt', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('F2XL', 'DVCT sáng da', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY1', 'DVCT chăm sóc da tay', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY2', 'DVCT chăm sóc da tay', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY3', 'DVCT chăm sóc da tay', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY4', 'DVCT chăm sóc da tay', '299.000đ', '2026-06-15 00:00:00+07', '2026-07-31 23:59:59+07', 'ACTIVE', 1)
on conflict (code) do update set
  reward_name = excluded.reward_name,
  discount = excluded.discount,
  started_date = excluded.started_date,
  expired_date = excluded.expired_date,
  status = excluded.status,
  remaining_quantity = excluded.remaining_quantity,
  updated_at = now();
