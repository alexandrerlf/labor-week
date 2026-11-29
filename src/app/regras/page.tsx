import type { Metadata } from "next";
import { BookOpen, CheckCircle2, CalendarClock, Clock, Coffee, Handshake, Moon, Scale, Sun, Users } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Regras 5x2" };

const RULES = [
  { icon: CalendarClock, t: "2 folgas remuneradas por semana", d: "A partir de 16/12/2026, todo trabalhador tem dois dias de descanso semanal remunerado (DSR). As folgas precisam ser tiradas dentro do mesmo mês. Isso vale também para quem já trabalha 40h ou menos, como quem faz 6h por dia." },
  { icon: Clock, t: "42h por semana agora, 40h em 2027", d: "De 16/12/2026 a 15/12/2027 o limite é 42h semanais. A partir de 16/12/2027 cai para 40h. O salário não pode ser reduzido, nem de forma proporcional." },
  { icon: Sun, t: "Até 8h por dia", d: "O limite diário continua 8h. Na transição (até 15/12/2027) a jornada pode ir até 8h24 em 5 dias para fechar as 42h, por acordo/convenção coletiva ou pela liminar do STF. Sem acordo, use 8h por dia de segunda a sexta (40h)." },
  { icon: Users, t: "Domingo de preferência", d: "Uma das duas folgas deve ser, de preferência, no domingo. No comércio, a folga precisa cair no domingo pelo menos uma vez a cada 3 semanas (Lei 10.101/2000, art. 6º)." },
  { icon: Users, t: "Mulheres: domingo quinzenal", d: "Para mulheres que trabalham aos domingos, a CLT (art. 386) exige revezamento quinzenal: no máximo um domingo trabalhado seguido. O TST trata isso como regra que não pode ser negociada." },
  { icon: Moon, t: "Folga até o 7º dia", d: "O descanso não pode ficar para depois do 7º dia seguido de trabalho (OJ 410 do TST). O app vigia isso inclusive na virada de uma semana para outra." },
  { icon: Coffee, t: "Intervalos e descanso entre jornadas", d: "Mais de 6h por dia: intervalo de 1h a 2h. Entre 4h e 6h: 15 minutos (CLT art. 71). Entre o fim de um dia e o início do outro: no mínimo 11h (CLT art. 66)." },
  { icon: Handshake, t: "Acordos coletivos", d: "Convenção ou acordo coletivo pode criar outro regime de compensação (por exemplo, manter 6x1 com compensação no mesmo mês), desde que garanta os dois descansos. Bancos de horas calculados sobre 44h perdem efeito em 16/12/2026. Confira com o RH o que o sindicato dos comerciários da sua cidade fechou." },
];

const CHECKLIST = [
  "Cada pessoa tem no máximo 5 dias de trabalho e 2 de folga em cada semana",
  "Ninguém passa de 42h na semana (40h a partir de 16/12/2027) nem de 8h no dia, salvo acordo",
  "Folga no domingo ao menos 1x a cada 3 semanas; mulheres em domingos alternados",
  "Nenhuma sequência de 7 dias seguidos de trabalho",
  "11h de descanso entre jornadas e intervalo de almoço respeitado",
  "Salário mantido, com hora calculada pelo divisor 210 (e 200 a partir de dez/2027)",
  "Contratos e horários atualizados no eSocial e no controle de ponto",
];

const SOURCES = [
  ["Agência Brasil: Congresso promulga emenda do fim da 6x1", "https://agenciabrasil.ebc.com.br/politica/noticia/2026-10/congresso-promulga-emenda-do-fim-da-6x1-escala-5x2-comeca-em-60-dias"],
  ["Folha PE: Entenda o decreto que regulamenta o fim da escala 6x1", "https://www.folhape.com.br/economia/entenda-o-decreto-que-regulamenta-o-fim-da-escala-6x1/525173/"],
  ["Migalhas: EC 141/26 e fim da escala 6x1, mudanças e riscos para as empresas", "https://www.migalhas.com.br/depeso/467497/ec-141-26-e-fim-da-escala-6x1-mudanca-e-riscos-para-as-empresas"],
  ["Portal da Indústria: Emenda Constitucional nº 141/2026", "https://conexaotrabalho.portaldaindustria.com.br/noticias/detalhe/trabalhista/-geral/emenda-constitucional-n-1412026/"],
  ["Agência Brasil: Entenda a PEC que acaba com a escala 6x1", "https://agenciabrasil.ebc.com.br/politica/noticia/2026-05/entenda-pec-que-acaba-com-escala-6x1-mais-tempo-livre-e-mesmo-salario"],
];

export default function RegrasPage() {
  return (
    <>
      <PageHeader
        eyebrow="Guia para gestores"
        title="O que muda com a escala 5x2"
        subtitle="Resumo da Emenda Constitucional 141/2026 (fim da 6x1), promulgada em 16/10/2026, e do decreto de novembro que a regulamenta. As regras abaixo são as que o gerador e o verificador do app aplicam."
      />
      {/* Linha do tempo da transição: é uma sequência real de datas */}
      <ol className="mb-6 grid overflow-hidden rounded-2xl bg-ink-900 text-white md:grid-cols-3">
        {[
          ["16/12/2026", "Começa a 5x2", "2 folgas por semana e até 42h semanais."],
          ["Até 15/12/2027", "Transição", "Jornada de 8h24 por dia possível com acordo coletivo."],
          ["16/12/2027", "Limite de 40h", "O teto semanal cai para 40h."],
        ].map(([d, t, x], i) => (
          <li key={d} className={`relative px-5 py-5 md:px-6 ${i > 0 ? "border-t border-white/10 md:border-l md:border-t-0" : ""}`}>
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${i === 0 ? "bg-brand-500" : "bg-brand-300/60"}`} aria-hidden />
              <span className="num text-[13px] font-medium text-brand-300">{d}</span>
            </div>
            <div className="mt-2 font-semibold">{t}</div>
            <div className="mt-0.5 text-sm leading-relaxed text-slate-300">{x}</div>
          </li>
        ))}
      </ol>
      <div className="grid gap-4 md:grid-cols-2">
        {RULES.map(({ icon: Icon, t, d }) => (
          <Card key={t} className="p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon size={18} /></div>
              <div>
                <div className="font-semibold text-ink-900">{t}</div>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">{d}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Card className="mt-6 p-6">
        <div className="flex items-center gap-2 font-semibold text-ink-900"><Scale size={18} className="text-brand-600" /> Checklist do gestor</div>
        <ul className="mt-4 grid gap-x-6 gap-y-2.5 md:grid-cols-2">
          {CHECKLIST.map((c) => <li key={c} className="flex gap-2.5 text-sm leading-relaxed text-neutral-600"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand-600" />{c}</li>)}
        </ul>
      </Card>
      <Card className="mt-6 p-6">
        <div className="flex items-center gap-2 font-semibold text-ink-900"><BookOpen size={18} className="text-brand-600" /> Fontes</div>
        <ul className="mt-3 space-y-1.5">
          {SOURCES.map(([t, u]) => <li key={u}><a className="text-sm font-medium text-brand-600 underline-offset-2 hover:text-brand-700 hover:underline" href={u} target="_blank" rel="noreferrer">{t}</a></li>)}
        </ul>
        <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-neutral-600">Conteúdo informativo, atualizado em novembro de 2026. Não substitui a orientação do RH, do jurídico ou da convenção coletiva do sindicato local. Portarias do Ministério do Trabalho ainda podem detalhar pontos como fiscalização e multas.</p>
      </Card>
    </>
  );
}
