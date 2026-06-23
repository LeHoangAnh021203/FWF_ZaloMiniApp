update public.vouchers
set
  reward_name = case reward_name
    when 'Sáng da' then 'DVCT sáng da'
    when 'Săn chắc da' then 'DVCT săn chắc da'
    when 'Chăm sóc mắt' then 'DVCT chăm sóc mắt'
    else reward_name
  end,
  updated_at = now()
where reward_name in ('Sáng da', 'Săn chắc da', 'Chăm sóc mắt');

update public.user_vouchers
set reward_name = case reward_name
  when 'Sáng da' then 'DVCT sáng da'
  when 'Săn chắc da' then 'DVCT săn chắc da'
  when 'Chăm sóc mắt' then 'DVCT chăm sóc mắt'
  else reward_name
end
where reward_name in ('Sáng da', 'Săn chắc da', 'Chăm sóc mắt');

insert into public.vouchers (code, reward_name, discount, expired_date, status, remaining_quantity)
values
  ('TAY1', 'DVCT chăm sóc da tay', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY2', 'DVCT chăm sóc da tay', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY3', 'DVCT chăm sóc da tay', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('TAY4', 'DVCT chăm sóc da tay', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1)
on conflict (code) do update set
  reward_name = excluded.reward_name,
  discount = excluded.discount,
  expired_date = excluded.expired_date,
  status = excluded.status,
  remaining_quantity = excluded.remaining_quantity,
  updated_at = now();
