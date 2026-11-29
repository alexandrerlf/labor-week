"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CalendarRange, Cloud, CloudOff, Download, HelpCircle, LayoutDashboard, RefreshCw, Scale, Settings, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Onboarding, openTutorial } from "./Onboarding";
import { Modal } from "./ui";
import { openInstallHelp, PwaNotices } from "./PwaNotices";

const NAV = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/escala", label: "Escala", icon: CalendarRange },
  { href: "/equipe", label: "Equipe", icon: Users },
  { href: "/regras", label: "Regras 5x2", icon: Scale },
  { href: "/config", label: "Ajustes", icon: Settings },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#d8b55d] to-[#b98f33] text-ink-950 shadow-inner">
        <span className="text-[13px] font-black tracking-tighter">5·2</span>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-tight text-white">Escala Certa</div>
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Gestão de jornada</div>
        </div>
      )}
    </div>
  );
}

function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { sync, cloudEnabled, saveError } = useStore();
  if (saveError)
    return (
      <Link href="/config" className="flex items-center gap-1.5 text-[11px] font-semibold text-red-400">
        <CloudOff size={13} /> Não foi possível salvar: baixe um backup
      </Link>
    );
  if (!cloudEnabled || sync === "local")
    return (
      <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <CloudOff size={13} /> <span className={compact ? "sr-only" : ""}>Salvo neste aparelho</span>
      </span>
    );
  const map = {
    desconectado: { t: "Entre para sincronizar", i: <CloudOff size={13} /> },
    sincronizando: { t: "Sincronizando…", i: <RefreshCw size={13} className="animate-spin" /> },
    sincronizado: { t: "Ao vivo na nuvem", i: <Cloud size={13} className="text-emerald-400" /> },
    erro: { t: "Erro ao sincronizar", i: <CloudOff size={13} className="text-red-400" /> },
  } as const;
  const m = map[sync as keyof typeof map];
  return (
    <Link href="/config" className="flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-white">
      {m.i} <span className={compact ? "sr-only" : ""}>{m.t}</span>
    </Link>
  );
}

function resumo(w: { employees: unknown[]; schedules: { name: string }[]; updatedAt: string }) {
  const quando = w.updatedAt ? new Date(w.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  return `${w.employees.length} pessoa(s), ${w.schedules.length} escala(s) · alterado em ${quando}`;
}

function CloudConflict() {
  const { cloudConflict, resolveConflict } = useStore();
  if (!cloudConflict) return null;
  return (
    <Modal open onClose={() => {}} title="Qual versão você quer usar?">
      <p className="text-sm text-slate-600">
        Você já tem dados salvos na sua conta e também neste aparelho. Escolha qual versão continua. A outra fica guardada
        neste aparelho como cópia de segurança.
      </p>
      <div className="mt-4 space-y-2">
        <button onClick={() => resolveConflict("nuvem")} className="w-full rounded-xl border border-ink-900 bg-slate-50 px-4 py-3 text-left">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-900"><Cloud size={16} /> Usar os dados da conta (recomendado)</div>
          <div className="mt-0.5 text-xs text-slate-500">{resumo(cloudConflict.remote)}</div>
        </button>
        <button onClick={() => resolveConflict("aparelho")} className="w-full rounded-xl border border-line px-4 py-3 text-left hover:border-slate-300">
          <div className="text-sm font-semibold text-ink-900">Usar os dados deste aparelho</div>
          <div className="mt-0.5 text-xs text-slate-500">{resumo(cloudConflict.local)} · substitui os da conta</div>
        </button>
      </div>
    </Modal>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ws } = useStore();

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
  }, []);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-ink-900 px-4 py-6 md:flex">
        <div className="px-2">
          <Logo />
        </div>
        <div className="mt-8 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Loja</div>
          <div className="truncate text-sm font-medium text-white">{ws.settings.storeName}</div>
        </div>
        <nav className="mt-6 flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                active(href) ? "bg-white text-ink-900 shadow-sm" : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-6 flex flex-col gap-1">
          <button onClick={openTutorial} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white">
            <HelpCircle size={17} /> Como usar
          </button>
          <button onClick={openInstallHelp} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white">
            <Download size={17} /> Instalar app
          </button>
        </div>
        <div className="mt-auto space-y-3 px-2">
          <SyncBadge />
          <div className="text-[10px] leading-relaxed text-slate-500">
            Regras da EC 141/2026 (fim da 6x1). Ferramenta de apoio: confirme com o RH e a convenção coletiva.
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-ink-900 px-4 py-3 md:hidden">
          <Logo />
          <div className="flex items-center gap-1">
            <SyncBadge compact />
            <button onClick={openInstallHelp} className="rounded-lg p-2 text-slate-300 hover:text-white" aria-label="Instalar app"><Download size={18} /></button>
            <button onClick={openTutorial} className="rounded-lg p-2 text-slate-300 hover:text-white" aria-label="Como usar"><HelpCircle size={18} /></button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-8">{children}</main>
      </div>

      <Onboarding />
      <CloudConflict />
      <PwaNotices />

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[10px] ${active(href) ? "text-ink-900" : "text-slate-400"}`}>
            <Icon size={20} strokeWidth={active(href) ? 2.4 : 1.8} />
            {label.replace(" 5x2", "")}
          </Link>
        ))}
      </nav>
    </div>
  );
}
