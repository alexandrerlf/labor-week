-- Consulta mínima chamada uma vez por dia pela tarefa agendada da Vercel
-- (src/app/api/manter-ativo) para o projeto gratuito não pausar por inatividade.
create or replace function public.keep_alive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$ select now() $$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;
