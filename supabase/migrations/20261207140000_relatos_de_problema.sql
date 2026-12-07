-- Relatos de problema enviados pelo app (tela "Relatar problema").
-- Quem está logado grava com o próprio user_id e pode ver os próprios relatos.
-- Sem login também é possível relatar (ex.: problema para entrar), mas sem ler nada de volta.
create table public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  contact text check (char_length(contact) <= 200),
  description text not null check (char_length(description) between 5 and 5000),
  page text check (char_length(page) <= 300),
  app_version text not null check (char_length(app_version) <= 60),
  app_commit text check (char_length(app_commit) <= 60),
  app_built_at text check (char_length(app_built_at) <= 60),
  user_agent text check (char_length(user_agent) <= 600),
  diagnostics jsonb not null default '{}'::jsonb check (pg_column_size(diagnostics) <= 32768),
  image_paths text[] not null default '{}' check (cardinality(image_paths) <= 3),
  status text not null default 'novo' check (status in ('novo', 'analisando', 'resolvido', 'descartado')),
  resolution_note text
);

comment on table public.problem_reports is 'Relatos de problema do app Escala Certa, com versão e diagnóstico para análise.';

create index problem_reports_user_id_idx on public.problem_reports (user_id);
create index problem_reports_created_at_idx on public.problem_reports (created_at desc);

alter table public.problem_reports enable row level security;

revoke all on table public.problem_reports from anon, authenticated;
grant insert (id, contact, description, page, app_version, app_commit, app_built_at, user_agent, diagnostics, image_paths)
  on table public.problem_reports to anon, authenticated;
grant insert (user_id) on table public.problem_reports to authenticated;
grant select on table public.problem_reports to authenticated;

create policy "logado relata em nome próprio" on public.problem_reports
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'novo');

create policy "sem login relata sem dono" on public.problem_reports
  for insert to anon
  with check (user_id is null and status = 'novo');

create policy "logado vê os próprios relatos" on public.problem_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Imagens dos relatos: bucket privado, só imagens até 5 MB.
-- Caminho: <user_id ou "anonimo">/<id do relato>/<arquivo>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('relatos', 'relatos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "logado envia imagem na própria pasta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'relatos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "sem login envia imagem na pasta anonimo" on storage.objects
  for insert to anon
  with check (bucket_id = 'relatos' and (storage.foldername(name))[1] = 'anonimo');

create policy "logado vê as próprias imagens de relato" on storage.objects
  for select to authenticated
  using (bucket_id = 'relatos' and (storage.foldername(name))[1] = (select auth.uid())::text);
