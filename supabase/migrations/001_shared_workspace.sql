begin;

create table public.nexa_workspace_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 80)
);

create table public.nexa_workspace (
  id boolean primary key default true check (id),
  revision bigint not null default 0,
  state jsonb check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.nexa_workspace (id) values (true);

alter table public.nexa_workspace_members enable row level security;
alter table public.nexa_workspace enable row level security;

revoke all on public.nexa_workspace_members, public.nexa_workspace from anon, authenticated;
grant select on public.nexa_workspace_members, public.nexa_workspace to authenticated;

create policy nexa_members_read_self on public.nexa_workspace_members
  for select to authenticated using (user_id = (select auth.uid()));

create policy nexa_workspace_read_members on public.nexa_workspace
  for select to authenticated using (
    exists (
      select 1 from public.nexa_workspace_members
      where user_id = (select auth.uid())
    )
  );

create function public.nexa_save_workspace(expected_revision bigint, next_state jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  saved_revision bigint;
begin
  if actor is null or not exists (
    select 1 from public.nexa_workspace_members where user_id = actor
  ) then
    raise exception 'Acceso denegado al espacio NEXA' using errcode = '42501';
  end if;

  if next_state is null or jsonb_typeof(next_state) <> 'object' then
    raise exception 'Estado de NEXA inválido' using errcode = '22023';
  end if;

  update public.nexa_workspace
  set state = next_state,
      revision = revision + 1,
      updated_at = now(),
      updated_by = actor
  where id and revision = expected_revision
  returning revision into saved_revision;

  if not found then
    raise exception 'NEXA cambió en otro equipo. Recarga antes de guardar.'
      using errcode = '40001';
  end if;

  return saved_revision;
end;
$$;

revoke all on function public.nexa_save_workspace(bigint, jsonb) from public, anon;
grant execute on function public.nexa_save_workspace(bigint, jsonb) to authenticated;

commit;
