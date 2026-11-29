"use client";

import { X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";

/**
 * Componentes base do Escala Certa (identidade em BRAND-GUIDELINES.md):
 * azul é a cor de ação, navy é estrutura, verde/âmbar/vermelho só para estados reais.
 */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700",
  secondary: "border border-line bg-white text-ink-900 hover:border-line-strong hover:bg-surface-muted",
  ghost: "text-neutral-600 hover:bg-ink-900/[0.05] hover:text-ink-900",
  danger: "bg-bad-50 text-bad-600 hover:bg-[#FADBD8]",
  dark: "bg-ink-900 text-white hover:bg-ink-800",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  icon,
  children,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; icon?: ReactNode }) {
  const sz = size === "sm" ? "h-8 px-3 text-xs gap-1.5 rounded-lg" : "h-10 px-4 text-sm gap-2 rounded-xl";
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:pointer-events-none disabled:opacity-45 ${sz} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`card ${className}`}>{children}</div>;
}

/** Título da seção do card, com ação opcional à direita */
export function CardHeader({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="label">{title}</h2>
        {hint && <p className="meta mt-0.5">{hint}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[13px] font-medium text-brand-600">{eyebrow}</div>}
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink-900 md:text-[30px]">{title}</h1>
        {subtitle && <div className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-neutral-600">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 no-print">{actions}</div>}
    </div>
  );
}

const TONES = {
  neutral: "bg-slate-100 text-slate-700",
  ok: "bg-ok-50 text-ok-600",
  warn: "bg-warn-50 text-warn-600",
  bad: "bg-bad-50 text-bad-600",
  brand: "bg-brand-50 text-brand-700",
  navy: "bg-ink-900 text-white",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${TONES[tone]} ${className}`}>{children}</span>;
}

export function Stat({ label, value, hint, icon, tone = "neutral" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" }) {
  const accent = { neutral: "text-neutral-600", ok: "text-ok-600", warn: "text-warn-600", bad: "text-bad-600" }[tone];
  const dot = { neutral: "bg-slate-300", ok: "bg-ok-600", warn: "bg-warn-600", bad: "bg-bad-600" }[tone];
  return (
    <Card className="p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-neutral-600">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />
          <span className="truncate">{label}</span>
        </div>
        {icon && <div className={`hidden shrink-0 md:block ${accent}`}>{icon}</div>}
      </div>
      <div className="num mt-2 text-[28px] font-semibold leading-none tracking-tight text-ink-900 md:text-[32px]">{value}</div>
      {hint && <div className="mt-2 text-xs text-neutral-600">{hint}</div>}
    </Card>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-900">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-relaxed text-neutral-600">{hint}</span>}
    </label>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/45 md:items-center md:p-6" onClick={onClose}>
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-[0_24px_48px_-12px_rgba(7,21,46,0.25)] md:rounded-2xl ${wide ? "md:max-w-3xl" : "md:max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold tracking-tight text-ink-900">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink-900" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface-muted px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</div>
      <h3 className="text-lg font-semibold tracking-tight text-ink-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-neutral-600">{text}</p>
      {action && <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div>}
    </Card>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${value === o.value ? "bg-white text-ink-900 shadow-[0_1px_2px_rgba(11,31,68,0.08)]" : "text-neutral-600 hover:text-ink-900"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Tons sóbrios derivados da paleta (navy/azul/ardósia), sem gradiente
const AVATAR_TONES = ["#0B1F44", "#1E3A6F", "#2563EB", "#334E7E", "#1D4ED8", "#475569"];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
  const idx = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) % AVATAR_TONES.length;
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: AVATAR_TONES[idx], fontSize: Math.max(10, Math.round(size * 0.34)) }}
      aria-hidden
    >
      {initials}
    </div>
  );
}
