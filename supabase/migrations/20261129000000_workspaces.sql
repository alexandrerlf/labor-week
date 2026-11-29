-- Escala Certa: um "workspace" por gestor(a), guardado como JSON.
-- Cada pessoa só lê e escreve o próprio workspace (RLS).

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;

create policy "dono lê o próprio workspace"
  on public.workspaces for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "dono cria o próprio workspace"
  on public.workspaces for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "dono atualiza o próprio workspace"
  on public.workspaces for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "dono apaga o próprio workspace"
  on public.workspaces for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- Painel ao vivo: mudanças chegam em tempo real em todos os aparelhos do gestor.
alter publication supabase_realtime add table public.workspaces;
