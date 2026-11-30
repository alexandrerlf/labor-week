"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";

/**
 * Aviso de resultado de uma ação ("Escala gerada"), com ação opcional (ex.: Desfazer).
 * - Anunciado por leitores de tela (role="status", aria-live="polite").
 * - Some sozinho depois de `duration`, mas pausa enquanto o mouse ou o foco estão nele.
 * - No celular fica acima da navegação inferior; no computador, no canto inferior direito.
 */
export interface ToastData {
  id: number;
  tone: "ok" | "warn";
  title: string;
  description?: ReactNode;
  action?: { label: string; onClick: () => void };
}

export function ActionToast({ toast, onClose, duration = 7000 }: { toast: ToastData | null; onClose: () => void; duration?: number }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(duration);
  const started = useRef(0);

  // reinicia o tempo a cada aviso novo
  useEffect(() => {
    remaining.current = duration;
  }, [toast?.id, duration]);

  useEffect(() => {
    if (!toast || paused) return;
    started.current = Date.now();
    const t = setTimeout(onClose, remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current -= Date.now() - started.current;
    };
  }, [toast, paused, onClose]);

  useEffect(() => {
    if (!toast) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toast, onClose]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[65] flex justify-center px-3 md:inset-x-auto md:bottom-6 md:right-6 md:px-0" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className="ec-toast-in pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xl border border-line bg-white shadow-[0_16px_40px_-12px_rgba(7,21,46,0.3)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="flex items-start gap-3 p-4 pr-10">
            {toast.tone === "ok" ? (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ok-500 text-white"><CheckCircle2 size={18} strokeWidth={2.5} /></span>
            ) : (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-warn-500 text-white"><AlertTriangle size={17} strokeWidth={2.5} /></span>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-ink-900">{toast.title}</div>
              {toast.description && <div className="mt-0.5 text-[13px] leading-relaxed text-neutral-600">{toast.description}</div>}
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action!.onClick();
                    onClose();
                  }}
                  className="mt-2 rounded-md text-[13px] font-semibold text-brand-600 hover:text-brand-700"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          </div>
          <button type="button" onClick={onClose} className="absolute right-2 top-2 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink-900" aria-label="Fechar aviso">
            <X size={15} />
          </button>
          {/* barra de tempo: mostra que o aviso vai sumir e para quando pausado */}
          <div className="h-0.5 bg-slate-100">
            <div
              key={`${toast.id}-bar`}
              className={`ec-toast-timer h-full ${toast.tone === "ok" ? "bg-ok-500" : "bg-warn-500"}`}
              style={{ animationDuration: `${duration}ms`, animationPlayState: paused ? "paused" : "running" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
