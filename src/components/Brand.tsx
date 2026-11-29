import { useId } from "react";

/**
 * Símbolo do Escala Certa (assets/escala-certa-mark.svg): calendário + check + curva ascendente.
 * Embutido como componente para ficar nítido em qualquer tamanho e não depender de rede.
 */
export function BrandMark({ size = 36, className = "", title = "Escala Certa" }: { size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const grad = `ec-blue-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" className={`shrink-0 ${className}`} {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      <defs>
        <linearGradient id={grad} x1="18" y1="14" x2="108" y2="116" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="30" fill="#0B1F44" />
      <path d="M34 29v-7M94 29v-7" stroke="#93C5FD" strokeWidth="9" strokeLinecap="round" />
      <rect x="22" y="27" width="84" height="76" rx="15" fill="#F8FAFC" />
      <path d="M22 46h84" stroke="#DCE7F7" strokeWidth="5" />
      <path d="m42 72 14 14 32-33" fill="none" stroke={`url(#${grad})`} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 100c20 17 55 17 82-4" fill="none" stroke="#3B82F6" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

/** Assinatura horizontal: símbolo + "Escala Certa". `tone` define o contraste com o fundo. */
export function BrandLockup({ tone = "dark", size = 36, tagline = true }: { tone?: "dark" | "light"; size?: number; tagline?: boolean }) {
  const onDark = tone === "dark";
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark size={size} title="" className={onDark ? "rounded-[24%] ring-1 ring-white/15" : ""} />
      <div className="leading-none">
        <div className={`text-[16px] font-bold tracking-[-0.02em] ${onDark ? "text-white" : "text-ink-900"}`}>
          Escala <span className={onDark ? "text-brand-300" : "text-brand-600"}>Certa</span>
        </div>
        {tagline && <div className={`mt-1 text-[11px] font-medium ${onDark ? "text-slate-400" : "text-neutral-600"}`}>Gestão de jornada</div>}
      </div>
    </div>
  );
}
