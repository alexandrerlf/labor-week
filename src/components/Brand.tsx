import { useId } from "react";

/**
 * Símbolo do Escala Certa: calendário + check + curva (assets/escala-certa-*.svg).
 * Gerado a partir dos mesmos vetores dos arquivos da marca; embutido para ficar nítido em qualquer tamanho.
 *  - "icon": ícone do app (fundo degradê navy)
 *  - "mark": símbolo sem fundo, para fundos escuros
 *  - "mark-light": símbolo sem fundo, para fundos claros
 */
export type BrandVariant = "icon" | "mark" | "mark-light";

export function BrandMark({ size = 36, variant = "mark", className = "", title = "Escala Certa" }: { size?: number; variant?: BrandVariant; className?: string; title?: string }) {
  const p = "ec" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const a11y = title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true as const };
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" className={`shrink-0 ${className}`} {...a11y}>
      {variant === "icon" ? (
        <>
      <defs><linearGradient id={`${p}-acc`} x1="20" y1="60" x2="110" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor="#2AA0FF"/><stop offset="1" stopColor="#1A86F6"/></linearGradient>
      <mask id={`${p}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M-4 132V86.6H23.5C53.0 101.6 96.0 77.1 108.5 54.6L132 46.6V132Z" fill="#000"/></mask><linearGradient id={`${p}-bg`} x1="18" y1="4" x2="110" y2="124" gradientUnits="userSpaceOnUse"><stop stopColor="#0B4AA2"/><stop offset=".55" stopColor="#062F6E"/><stop offset="1" stopColor="#031A42"/></linearGradient>
      <linearGradient id={`${p}-hl`} x1="64" y1="0" x2="64" y2="40" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".22"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient></defs><rect width="128" height="128" rx="28" fill={`url(#${p}-bg)`}/><rect x=".75" y=".75" width="126.5" height="126.5" rx="27.25" fill="none" stroke={`url(#${p}-hl)`} strokeWidth="1.5"/>
      <g transform="translate(64 66) scale(1.0) translate(-64 -66)"><g mask={`url(#${p}-cut)`}><path d="M28.0 42.0a8.0 8.0 0 0 1 8.0 -8.0H88.5a8.0 8.0 0 0 1 8.0 8.0V120H88.7V52.0a3.0 3.0 0 0 0 -3.0 -3.0H38.8a3.0 3.0 0 0 0 -3.0 3.0V120H28.0Z" fill="#FFFFFF"/></g><rect x="42.9" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#FFFFFF" stroke="#0A3577" strokeWidth="4.0" paintOrder="stroke"/><rect x="74.0" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#FFFFFF" stroke="#0A3577" strokeWidth="4.0" paintOrder="stroke"/>
      <path d="M47.9 71.9L56.6 81.0L76.6 60.8" fill="none" stroke={`url(#${p}-acc)`} strokeWidth="8.0" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M23.5 91.0C38.0 113.5 86.0 117.0 108.5 59.0C96.0 81.5 53.0 106.0 23.5 91.0Z" fill={`url(#${p}-acc)`}/></g>
        </>
      ) : variant === "mark" ? (
        <>
      <defs><linearGradient id={`${p}-acc`} x1="20" y1="60" x2="110" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor="#2AA0FF"/><stop offset="1" stopColor="#1A86F6"/></linearGradient>
      <mask id={`${p}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M-4 132V86.6H23.5C53.0 101.6 96.0 77.1 108.5 54.6L132 46.6V132Z" fill="#000"/></mask></defs>
      <g transform="translate(64 66) scale(1.0) translate(-64 -66)"><g mask={`url(#${p}-cut)`}><path d="M28.0 42.0a8.0 8.0 0 0 1 8.0 -8.0H88.5a8.0 8.0 0 0 1 8.0 8.0V120H88.7V52.0a3.0 3.0 0 0 0 -3.0 -3.0H38.8a3.0 3.0 0 0 0 -3.0 3.0V120H28.0Z" fill="#FFFFFF"/></g><rect x="42.9" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#86BCFD" stroke="#0B1F44" strokeWidth="4.0" paintOrder="stroke"/><rect x="74.0" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#86BCFD" stroke="#0B1F44" strokeWidth="4.0" paintOrder="stroke"/>
      <path d="M47.9 71.9L56.6 81.0L76.6 60.8" fill="none" stroke={`url(#${p}-acc)`} strokeWidth="8.0" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M23.5 91.0C38.0 113.5 86.0 117.0 108.5 59.0C96.0 81.5 53.0 106.0 23.5 91.0Z" fill={`url(#${p}-acc)`}/></g>
        </>
      ) : (
        <>
      <defs><linearGradient id={`${p}-acc`} x1="20" y1="60" x2="110" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor="#2AA0FF"/><stop offset="1" stopColor="#1A86F6"/></linearGradient>
      <mask id={`${p}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="#fff"/><path d="M-4 132V86.6H23.5C53.0 101.6 96.0 77.1 108.5 54.6L132 46.6V132Z" fill="#000"/></mask></defs>
      <g transform="translate(64 66) scale(1.0) translate(-64 -66)"><g mask={`url(#${p}-cut)`}><path d="M28.0 42.0a8.0 8.0 0 0 1 8.0 -8.0H88.5a8.0 8.0 0 0 1 8.0 8.0V120H88.7V52.0a3.0 3.0 0 0 0 -3.0 -3.0H38.8a3.0 3.0 0 0 0 -3.0 3.0V120H28.0Z" fill="#0B1F44"/></g><rect x="42.9" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#0B1F44" stroke="#FFFFFF" strokeWidth="4.0" paintOrder="stroke"/><rect x="74.0" y="26.0" width="6.4" height="15.0" rx="3.2" fill="#0B1F44" stroke="#FFFFFF" strokeWidth="4.0" paintOrder="stroke"/>
      <path d="M47.9 71.9L56.6 81.0L76.6 60.8" fill="none" stroke={`url(#${p}-acc)`} strokeWidth="8.0" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M23.5 91.0C38.0 113.5 86.0 117.0 108.5 59.0C96.0 81.5 53.0 106.0 23.5 91.0Z" fill={`url(#${p}-acc)`}/></g>
        </>
      )}
    </svg>
  );
}

/** Assinatura "Escala / Certa" empilhada, em Plus Jakarta Sans ExtraBold. */
export function BrandLockup({ tone = "dark", size = 40, tagline = false }: { tone?: "dark" | "light"; size?: number; tagline?: boolean }) {
  const onDark = tone === "dark";
  const fs = Math.round(size * 0.46);
  return (
    <div className="flex items-center gap-2">
      <BrandMark size={size} variant={onDark ? "mark" : "mark-light"} title="" />
      <div className="font-extrabold leading-[0.95] tracking-[-0.035em]" style={{ fontSize: fs }}>
        <div className={onDark ? "text-white" : "text-ink-900"}>Escala</div>
        <div className="text-brand-400">Certa</div>
        {tagline && <div className={`mt-1.5 text-[11px] font-medium tracking-normal ${onDark ? "text-slate-400" : "text-neutral-600"}`}>Organização que funciona.</div>}
      </div>
    </div>
  );
}
