import { handleSchedule } from "@vercel/schedules";
import { supabaseConfig } from "@/lib/supabase";

/**
 * Tarefa diária (Vercel Schedules, ver vercel.json): faz uma consulta mínima no Supabase
 * para o projeto gratuito não ser pausado por 7 dias sem uso. Função privada: só o agendador
 * da Vercel consegue chamá-la, não existe URL pública.
 */
export const POST = handleSchedule(async (metadata) => {
  const { url, key } = supabaseConfig();
  if (url === "off") return;
  const res = await fetch(`${url}/rest/v1/rpc/keep_alive`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase respondeu ${res.status}: ${await res.text()}`);
  console.log(`${metadata.name} ${metadata.executionId}: Supabase ativo (${await res.json()})`);
});
