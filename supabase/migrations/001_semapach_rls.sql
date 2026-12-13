alter table public.usuarios enable row level security;
alter table public."Area" enable row level security;
alter table public."CategoriaTupa" enable row level security;
alter table public."Expediente" enable row level security;
alter table public."AnalisisIA" enable row level security;
alter table public."HistorialFlujo" enable row level security;
alter table public."LogReporte" enable row level security;
alter table public."AuditLog" enable row level security;

revoke all on table
  public.usuarios,
  public."Area",
  public."CategoriaTupa",
  public."Expediente",
  public."AnalisisIA",
  public."HistorialFlujo",
  public."LogReporte",
  public."AuditLog"
from anon, authenticated;

drop policy if exists "usuarios leen su perfil" on public.usuarios;
drop policy if exists "usuarios leen expedientes" on public."Expediente";
drop policy if exists "usuarios gestionan expedientes" on public."Expediente";
drop policy if exists "usuarios consultan analisis" on public."AnalisisIA";
drop policy if exists "usuarios gestionan analisis" on public."AnalisisIA";

insert into storage.buckets (id, name, public)
values ('expedientes-semapach', 'expedientes-semapach', false)
on conflict (id) do update set public = false;
