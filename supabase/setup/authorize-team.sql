-- Crea primero las dos cuentas en Authentication > Users.
-- Sustituye ambos correos de ejemplo por los correos de esas cuentas.
do $$
declare
  owner_email constant text := 'tu-correo@example.com';
  pato_email constant text := 'correo-del-pato@example.com';
  owner_id uuid;
  pato_id uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(owner_email);
  select id into pato_id from auth.users where lower(email) = lower(pato_email);

  if owner_id is null or pato_id is null or owner_id = pato_id then
    raise exception 'Crea dos cuentas distintas en Authentication > Users y revisa los correos.';
  end if;

  insert into public.nexa_workspace_members (user_id, display_name)
  values (owner_id, 'José Miguel'), (pato_id, 'Pato')
  on conflict (user_id) do update set display_name = excluded.display_name;
end;
$$;
