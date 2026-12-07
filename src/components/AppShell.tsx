"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CalendarRange, Cloud, CloudOff, Download, HelpCircle, LayoutDashboard, MessageSquareWarning, RefreshCw, Scale, Settings, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Onboarding, openTutorial } from "./Onboarding";
import { BrandLockup, BrandMark } from "./Brand";
import { Modal } from "./ui";
import { openInstallHelp, PwaNotices } from "./PwaNotices";
import { installErrorLog } from "@/lib/errorLog";
import { VERSION_LABEL } from "@/lib/version";

const NAV = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/escala", label: "Escala", icon: CalendarRange },
  { href: "/equipe", label: "Equipe", icon: Users },
  { href: "/regras", label: "Regras 5x2", icon: Scale },
  { href: "/config", label: "Ajustes", icon: Settings },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return compact ? <BrandMark size={32} /> : <BrandLockup tone="dark" size={52} />;
}

function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { sync, cloudEnabled, saveError } = useStore();
  const base = "flex items-center gap-2 text-xs";
  if (saveError)
    return (
      <Link href="/config" className={`${base} font-semibold text-[#FCA5A5] hover:text-white`}>
        <CloudOff size={14} /> <span className={compact ? "sr-only" : ""}>Não foi possível salvar. Baixe um backup.</span>
      </Link>
    );
  if (!cloudEnabled || sync === "local")
    return (
      <span className={`${base} text-slate-400`}>
        <CloudOff size={14} /> <span className={compact ? "sr-only" : ""}>Salvo neste aparelho</span>
      </span>
    );
  const map = {
    desconectado: { t: "Entre para sincronizar", i: <CloudOff size={14} />, c: "text-slate-300" },
    sincronizando: { t: "Sincronizando…", i: <RefreshCw size={14} className="animate-spin" />, c: "text-slate-300" },
    sincronizado: { t: "Equipe sincronizada", i: <span className="relative grid h-3.5 w-3.5 place-items-center"><Cloud size={14} /><span className="absolute -right-0.5 -bottom-0.5 h-1.5 w-1.5 rounded-full bg-[#4ADE80] ring-2 ring-ink-900" /></span>, c: "text-slate-200" },
    erro: { t: "Falha ao sincronizar", i: <CloudOff size={14} />, c: "text-[#FCA5A5]" },
  } as const;
  const m = map[sync as keyof typeof map];
  return (
    <Link href="/config#conta" className={`${base} ${m.c} transition-colors hover:text-white`}>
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
      <p className="text-sm leading-relaxed text-neutral-600">
        Você já tem dados salvos na sua conta e também neste aparelho. Escolha qual versão continua. A outra fica guardada
        neste aparelho como cópia de segurança.
      </p>
      <div className="mt-4 space-y-2">
        <button onClick={() => resolveConflict("nuvem")} className="w-full rounded-xl border-2 border-brand-600 bg-brand-50 px-4 py-3 text-left transition-colors hover:bg-brand-100">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-900"><Cloud size={16} /> Usar os dados da conta (recomendado)</div>
          <div className="mt-0.5 text-xs text-neutral-600">{resumo(cloudConflict.remote)}</div>
        </button>
        <button onClick={() => resolveConflict("aparelho")} className="w-full rounded-xl border border-line px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-surface-muted">
          <div className="text-sm font-semibold text-ink-900">Usar os dados deste aparelho</div>
          <div className="mt-0.5 text-xs text-neutral-600">{resumo(cloudConflict.local)} · substitui os da conta</div>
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

  useEffect(installErrorLog, []);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  // abre o relato já com a tela de onde a pessoa veio
  const reportHref = path.startsWith("/suporte") ? "/suporte" : `/suporte?de=${encodeURIComponent(path)}`;

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col bg-ink-900 px-3 py-5 md:flex">
        <div className="px-2.5">
          <Logo />
        </div>
        <div className="mt-6 px-2.5">
          <div className="text-[11px] font-medium text-slate-400">Setor</div>
          <div className="mt-0.5 truncate text-sm font-semibold text-white">{ws.settings.storeName}</div>
        </div>
        <nav className="mt-5 flex flex-col gap-0.5" aria-label="Navegação principal">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = active(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  on ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <Icon size={18} strokeWidth={on ? 2.2 : 1.8} className={on ? "text-white" : "text-slate-400 group-hover:text-slate-200"} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-5 border-t border-white/[0.08] pt-4">
          <div className="flex flex-col gap-0.5">
            <button onClick={openTutorial} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-white">
              <HelpCircle size={18} strokeWidth={1.8} /> Como usar
            </button>
            <button onClick={openInstallHelp} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-white">
              <Download size={18} strokeWidth={1.8} /> Instalar app
            </button>
            <Link
              href={reportHref}
              aria-current={active("/suporte") ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors ${active("/suporte") ? "bg-white/[0.08] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"}`}
            >
              <MessageSquareWarning size={18} strokeWidth={1.8} /> Relatar problema
            </Link>
          </div>
        </div>
        <div className="mt-auto space-y-3 px-2.5">
          <SyncBadge />
          <p className="text-[11px] leading-relaxed text-slate-500">
            Ferramenta de apoio à EC 141/2026. Valide a escala com o RH e a convenção coletiva.
          </p>
          <Link href="/suporte" className="num block text-[11px] text-slate-500 transition-colors hover:text-slate-300" title="Versão do app (para relatar problemas)">
            Versão {VERSION_LABEL}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-ink-900 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] md:hidden">
          <BrandLockup tone="dark" size={40} />
          <div className="flex items-center gap-0.5">
            <span className="px-2"><SyncBadge compact /></span>
            <button onClick={openInstallHelp} className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white" aria-label="Instalar app"><Download size={18} /></button>
            <button onClick={openTutorial} className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white" aria-label="Como usar"><HelpCircle size={18} /></button>
            <Link href={reportHref} className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white" aria-label="Relatar problema"><MessageSquareWarning size={18} /></Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-9 xl:px-10">{children}</main>
      </div>

      <Onboarding />
      <CloudConflict />
      <PwaNotices />

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" aria-label="Navegação principal">
        {NAV.map(({ href, label, icon: Icon }) => {
          const on = active(href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium transition-colors ${on ? "text-brand-600" : "text-neutral-600"}`}>
              {on && <span className="absolute inset-x-5 top-0 h-[2px] rounded-b-full bg-brand-600" aria-hidden />}
              <Icon size={20} strokeWidth={on ? 2.2 : 1.8} />
              {label.replace(" 5x2", "")}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
