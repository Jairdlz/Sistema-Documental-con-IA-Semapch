alter table public.solicitudes_acceso enable row level security;

revoke all on table public.solicitudes_acceso from anon, authenticated;
grant all on table public.solicitudes_acceso to service_role;

insert into storage.buckets (id, name, public)
values ('expedientes-semapach', 'expedientes-semapach', false)
on conflict (id) do update set public = false;
