update public.vouchers
set
  status = 'EXPIRED',
  remaining_quantity = 0,
  updated_at = now()
where code in ('SANG_DA', 'SAN_CHAC_DA', 'CHAM_SOC_MAT');

insert into public.vouchers (code, reward_name, discount, expired_date, status, remaining_quantity)
values
  ('Z5AN', 'Sáng da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('5RKO', 'Săn chắc da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('LYJ2', 'Chăm sóc mắt', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('K2O5', 'Sáng da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('Q42Z', 'Săn chắc da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('CT67', 'Chăm sóc mắt', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('6FVW', 'Sáng da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('2CWM', 'Săn chắc da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('IO2A', 'Chăm sóc mắt', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1),
  ('F2XL', 'Sáng da', '299.000đ', '2026-07-31 23:59:59+07', 'ACTIVE', 1)
on conflict (code) do update set
  reward_name = excluded.reward_name,
  discount = excluded.discount,
  expired_date = excluded.expired_date,
  status = excluded.status,
  remaining_quantity = excluded.remaining_quantity,
  updated_at = now();
