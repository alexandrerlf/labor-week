// Assistente opcional: um modelo pequeno (SLM) comenta a escala gerada pelo motor de regras.
// O motor determinístico continua sendo a fonte da verdade; a IA só explica e sugere.
// Ativação: defina AI_GATEWAY_API_KEY (Vercel AI Gateway) e NEXT_PUBLIC_AI_ENABLED=1.
// Modelo padrão pequeno e barato; troque com AI_MODEL.

export async function POST(req: Request) {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key) return Response.json({ error: "Assistente não configurado." }, { status: 501 });

  const body = (await req.json().catch(() => null)) as { text?: string; violations?: string[] } | null;
  if (!body?.text || body.text.length > 20_000) return Response.json({ error: "Pedido inválido." }, { status: 400 });

  const system =
    "Você é um assistente de RH para gerentes de loja de varejo no Brasil. A escala segue a 5x2 (EC 141/2026): " +
    "2 folgas semanais, até 42h por semana (40h a partir de 16/12/2027), até 8h por dia, folga no domingo ao menos 1x a cada 3 semanas no comércio, " +
    "domingos alternados para mulheres (CLT 386), 11h entre jornadas e folga até o 7º dia. Responda em português do Brasil, em no máximo 6 tópicos curtos, " +
    "com sugestões práticas para equilibrar cobertura e justiça entre as pessoas. Não invente regras.";

  const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.AI_MODEL ?? "google/gemini-2.5-flash-lite",
      max_tokens: 600,
      messages: [
        { role: "system", content: system },
        { role: "user", content: `Escala da semana:\n${body.text}\n\nProblemas detectados pelo verificador:\n${(body.violations ?? []).join("\n") || "nenhum"}` },
      ],
    }),
  });
  if (!res.ok) return Response.json({ error: "O assistente não respondeu agora. Tente de novo." }, { status: 502 });
  const data = await res.json();
  return Response.json({ text: data.choices?.[0]?.message?.content ?? "" });
}
