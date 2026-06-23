alter table if exists public.spin_tickets
  add column if not exists zalo_user_id text,
  add column if not exists id_by_oa text,
  add column if not exists source text not null default 'FOLLOW_OA',
  add column if not exists status text not null default 'AVAILABLE',
  add column if not exists used_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists spin_tickets_one_follow_ticket
  on public.spin_tickets (zalo_user_id, source)
  where source = 'FOLLOW_OA';
