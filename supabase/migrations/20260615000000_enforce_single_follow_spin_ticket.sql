with ranked_follow_tickets as (
  select
    id,
    row_number() over (
      partition by zalo_user_id, source
      order by
        case when status = 'USED' then 0 else 1 end,
        created_at asc,
        id asc
    ) as keep_rank
  from public.spin_tickets
  where source = 'FOLLOW_OA'
)
delete from public.spin_tickets
where id in (
  select id
  from ranked_follow_tickets
  where keep_rank > 1
);

drop index if exists public.spin_tickets_one_follow_ticket;

create unique index if not exists spin_tickets_one_follow_ticket
  on public.spin_tickets (zalo_user_id, source)
  where source = 'FOLLOW_OA';
