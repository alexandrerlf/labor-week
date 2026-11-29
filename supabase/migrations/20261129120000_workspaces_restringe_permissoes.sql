-- Defesa extra: quem não entrou (anon) não acessa a tabela; ninguém pelo app pode TRUNCATE (que ignora RLS).
revoke all on table public.workspaces from anon;
revoke truncate, references, trigger on table public.workspaces from authenticated;
