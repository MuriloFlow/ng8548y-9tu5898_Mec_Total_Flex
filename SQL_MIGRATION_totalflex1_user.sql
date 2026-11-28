-- Usuário extra para acesso compartilhado (atendente)
-- Login: totalflex1  ·  Senha: @totalflex1

insert into public.employees(id, company_id, name, role, phone, active)
values (
  '00000000-0000-4000-8000-000000000012',
  '00000000-0000-4000-8000-000000000001',
  'Acesso Cliente',
  'attendant',
  null,
  true
)
on conflict (id) do update
set name = excluded.name,
    role = excluded.role,
    active = excluded.active,
    updated_at = now();

insert into public.app_users(id, company_id, employee_id, username, display_name, password_hash, role, active)
values (
  '00000000-0000-4000-8000-000000000022',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000012',
  'totalflex1',
  'Acesso Cliente',
  crypt('@totalflex1', gen_salt('bf')),
  'attendant',
  true
)
on conflict (username) do update
set display_name = excluded.display_name,
    password_hash = excluded.password_hash,
    role = excluded.role,
    active = excluded.active,
    updated_at = now();

select username, role, active from public.app_users where username in ('totalflex', 'totalflex1');