"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarRange, ChevronLeft, ChevronRight, Download, Settings, Share2, Sparkles, Users, Wand2 } from "lucide-react";
import { Button } from "./ui";

/**
 * Tutorial da primeira visita. Aparece sozinho uma vez e pode ser reaberto pelo menu ("Como usar")
 * disparando o evento `escala-certa:tutorial`.
 */

export const TUTORIAL_SEEN_KEY = "escala-certa:tutorial-visto";
export const TUTORIAL_EVENT = "escala-certa:tutorial";
export const TUTORIAL_CLOSED_EVENT = "escala-certa:tutorial-fechado";

export function openTutorial() {
  window.dispatchEvent(new Event(TUTORIAL_EVENT));
}

export function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

interface Step {
  icon: ReactNode;
  title: string;
  text: ReactNode;
  link?: { href: string; label: string };
}

const STEPS: Step[] = [
  {
    icon: <Sparkles size={26} />,
    title: "Bem-vinda ao Escala Certa",
    text: (
      <>
        Aqui você monta a escala do mês em poucos toques. O app distribui as <b>2 folgas por semana</b>, cobre o
        horário do setor, faz o <b>rodízio do fim do dia</b> e o <b>revezamento dos feriados</b>, e avisa se algo sair da regra.
      </>
    ),
  },
  {
    icon: <Users size={26} />,
    title: "1. Cadastre o time",
    text: (
      <>
        Em <b>Equipe</b>, use <b>“Modelo do setor”</b> para começar com as 8 pessoas e os horários já preenchidos, ou
        adicione cada pessoa. Marque quem <b>varia 1 semana no mês</b> e cadastre <b>férias e atestados</b>.
      </>
    ),
    link: { href: "/equipe", label: "Abrir Equipe" },
  },
  {
    icon: <Settings size={26} />,
    title: "2. Confira os horários e feriados",
    text: (
      <>
        Em <b>Ajustes</b> ficam o horário do setor (seg a sex 8h–20h, sábado 8h–18h), os turnos do sábado e do feriado
        (8h–14h e 12h–18h) e o calendário de feriados, que já vem com os <b>nacionais e os de Manaus</b>.
      </>
    ),
    link: { href: "/config", label: "Abrir Ajustes" },
  },
  {
    icon: <Wand2 size={26} />,
    title: "3. Gere a escala do mês",
    text: (
      <>
        Em <b>Escala</b>, escolha o mês e toque em <b>“Gerar escala automática”</b>. As escalas de cada mês ficam
        salvas para você reabrir e ajustar depois.
      </>
    ),
    link: { href: "/escala", label: "Abrir Escala" },
  },
  {
    icon: <AlertTriangle size={26} />,
    title: "4. Ajuste à mão com segurança",
    text: (
      <>
        Toque numa célula para trocar horário ou folga. Se a mudança quebrar uma regra (por exemplo, tirar uma das 2
        folgas), aparece um <b>aviso na hora</b> com a opção de desfazer. Seus ajustes ficam travados e são mantidos ao gerar de novo.
      </>
    ),
  },
  {
    icon: <Share2 size={26} />,
    title: "5. Compartilhe com o time",
    text: (
      <>
        Envie a semana pelo <b>WhatsApp</b> ou por e-mail, ou baixe em <b>PDF</b> e <b>Excel</b>. O <b>Painel</b> mostra
        quem trabalha hoje e quem está no turno agora.
      </>
    ),
  },
  {
    icon: <Download size={26} />,
    title: "6. Instale no celular",
    text: (
      <>
        O Escala Certa é um app instalável: fica na tela inicial, abre em tela cheia e <b>funciona sem internet</b>.
        Tudo é salvo no aparelho a cada mudança. Para guardar também na sua conta e usar no celular e no computador,
        entre com seu e-mail e senha em <b>Ajustes</b>.
      </>
    ),
  },
];

export function Onboarding() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    const show = () => {
      setI(0);
      setOpen(true);
    };
    if (!tutorialSeen()) show();
    window.addEventListener(TUTORIAL_EVENT, show);
    return () => window.removeEventListener(TUTORIAL_EVENT, show);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
    } catch {}
    setOpen(false);
    window.dispatchEvent(new Event(TUTORIAL_CLOSED_EVENT));
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setI((x) => Math.min(STEPS.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink-950/50 backdrop-blur-sm md:items-center md:p-6">
      <div role="dialog" aria-modal="true" aria-label="Tutorial" className="card w-full rounded-b-none md:max-w-md md:rounded-2xl">
        <div className="flex items-center justify-between px-5 pt-4">
          <span className="label">Como usar · {i + 1} de {STEPS.length}</span>
          <button onClick={close} className="text-xs font-medium text-slate-500 hover:text-ink-900">Pular</button>
        </div>
        <div className="px-6 pb-2 pt-5 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-ink-900 to-ink-700 text-gold-500">{step.icon}</div>
          <h2 className="text-lg font-semibold text-ink-900">{step.title}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-600">{step.text}</p>
          {step.link && (
            <Link href={step.link.href} onClick={close} className="mt-3 inline-block text-sm font-medium text-brand-600 underline">
              {step.link.label}
            </Link>
          )}
        </div>
        <div className="flex justify-center gap-1.5 py-3" aria-hidden>
          {STEPS.map((_, k) => (
            <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? "w-5 bg-ink-900" : "w-1.5 bg-slate-200"}`} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="ghost" disabled={i === 0} icon={<ChevronLeft size={16} />} onClick={() => setI(i - 1)}>Voltar</Button>
          {last ? (
            <Button variant="gold" icon={<CalendarRange size={16} />} onClick={close}>Começar</Button>
          ) : (
            <Button onClick={() => setI(i + 1)}>Próximo <ChevronRight size={16} /></Button>
          )}
        </div>
      </div>
    </div>
  );
}
