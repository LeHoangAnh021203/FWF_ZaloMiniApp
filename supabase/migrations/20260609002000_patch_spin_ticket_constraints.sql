alter table if exists public.spin_tickets
  drop constraint if exists spin_tickets_status_check;

update public.spin_tickets
set status = case
  when lower(status) in ('used', 'USED') then 'USED'
  else 'AVAILABLE'
end
where status not in ('AVAILABLE', 'USED');

alter table if exists public.spin_tickets
  add constraint spin_tickets_status_check check (status in ('AVAILABLE', 'USED'));
