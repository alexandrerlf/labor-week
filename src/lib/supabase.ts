import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Projeto Supabase "escala-certa". A URL e a chave publishable são públicas por natureza
 * (vão para o navegador de qualquer forma); os dados ficam protegidos pela RLS da tabela
 * `workspaces` (cada pessoa só lê e grava o próprio). As variáveis de ambiente, se definidas,
 * têm prioridade. Para rodar só no aparelho, defina NEXT_PUBLIC_SUPABASE_URL="off".
 */
const DEFAULT_URL = "https://rgqxwmqwjkavvewfdyjl.supabase.co";
const DEFAULT_KEY = "sb_publishable_xvnnf8vp3TbScShHjmHiKA_PSb43dOk";

let client: SupabaseClient | null | undefined;

/** Cliente Supabase do navegador. Retorna null no modo só local. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY;
  client = url !== "off" && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
  return client;
}
