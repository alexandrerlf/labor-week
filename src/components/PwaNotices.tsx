"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, PlusSquare, RefreshCw, Share, WifiOff, X } from "lucide-react";
import { BrandMark } from "./Brand";
import { Button } from "./ui";
import { TUTORIAL_CLOSED_EVENT, tutorialSeen } from "./Onboarding";

/**
 * Avisos do app instalável (PWA):
 *  - convite para instalar, explicando o que o app faz (botão nativo no Android/Chrome/Edge; passo a passo no iPhone);
 *  - sem internet: tudo continua funcionando e salvo no aparelho;
 *  - nova versão disponível;
 *  - app instalado.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const INSTALL_DISMISSED_KEY = "escala-certa:instalar-dispensado";
const REMIND_AFTER_DAYS = 14;
export const INSTALL_EVENT = "escala-certa:instalar";

export function openInstallHelp() {
  window.dispatchEvent(new Event(INSTALL_EVENT));
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function dismissedRecently() {
  try {
    const t = Number(localStorage.getItem(INSTALL_DISMISSED_KEY) || 0);
    return Date.now() - t < REMIND_AFTER_DAYS * 86400000;
  } catch {
    return false;
  }
}

type Toast = { kind: "offline" | "online" | "update" | "installed"; text: string };

export function PwaNotices() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [ios, setIos] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  // convite para instalar
  useEffect(() => {
    if (isStandalone()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detecção do aparelho só existe no navegador
    setIos(isIos());
    const maybeShow = () => {
      if (!isStandalone() && tutorialSeen() && !dismissedRecently()) setShowInstall(true);
    };
    const onPrompt = (e: Event) => {
      e.preventDefault(); // guarda o convite nativo para o nosso botão "Instalar"
      setDeferred(e as BeforeInstallPromptEvent);
      maybeShow();
    };
    const onInstalled = () => {
      setShowInstall(false);
      setDeferred(null);
      setToast({ kind: "installed", text: "App instalado! Abra o Escala Certa pela tela inicial." });
    };
    const onManual = () => setShowInstall(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(TUTORIAL_CLOSED_EVENT, maybeShow);
    window.addEventListener(INSTALL_EVENT, onManual);
    // iPhone não tem convite nativo: mostra o passo a passo depois de alguns segundos
    const t = isIos() ? setTimeout(maybeShow, 4000) : undefined;
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(TUTORIAL_CLOSED_EVENT, maybeShow);
      window.removeEventListener(INSTALL_EVENT, onManual);
      if (t) clearTimeout(t);
    };
  }, []);

  // internet caiu / voltou
  useEffect(() => {
    const off = () => setToast({ kind: "offline", text: "Sem internet. Pode continuar: tudo fica salvo no aparelho." });
    const on = () => setToast({ kind: "online", text: "Internet de volta." });
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);

  // nova versão publicada: o service worker novo assume e avisamos para recarregar
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let hadController = !!navigator.serviceWorker.controller;
    const onChange = () => {
      if (hadController) setToast({ kind: "update", text: "Nova versão do app disponível." });
      hadController = true;
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);

  // avisos rápidos somem sozinhos
  useEffect(() => {
    if (!toast || toast.kind === "update" || toast.kind === "offline") return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const dismissInstall = () => {
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {}
    setShowInstall(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") setShowInstall(false);
  };

  return (
    <>
      {showInstall && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:bottom-4 md:right-4 md:left-auto md:justify-end md:p-0">
          <div role="dialog" aria-label="Instalar o app" className="relative w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-[0_16px_40px_-12px_rgba(7,21,46,0.28)]">
            <button onClick={dismissInstall} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900" aria-label="Agora não">
              <X size={16} />
            </button>
            <div className="flex items-start gap-3">
              <BrandMark size={44} variant="icon" />
              <div className="min-w-0 pr-6">
                <div className="font-semibold text-ink-900">Instale o Escala Certa</div>
                <p className="mt-0.5 text-xs text-slate-500">Use como um aplicativo, direto da tela inicial.</p>
              </div>
            </div>
            <ul className="mt-4 space-y-1.5 text-sm text-neutral-600">
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-500" />Abre com um toque, em tela cheia</li>
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-500" />Funciona sem internet</li>
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-500" />Escalas e ajustes ficam salvos no aparelho</li>
              <li className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-500" />Compartilha a escala pelo WhatsApp e em PDF</li>
            </ul>
            {deferred && (
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="ghost" onClick={dismissInstall}>Agora não</Button>
                <Button icon={<Download size={16} />} onClick={install}>Instalar</Button>
              </div>
            )}
            {!deferred && ios && (
              <ol className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <li className="flex items-center gap-2">1. Toque em <Share size={16} className="text-brand-600" /> <b>Compartilhar</b> no Safari</li>
                <li className="flex items-center gap-2">2. Escolha <PlusSquare size={16} /> <b>Adicionar à Tela de Início</b></li>
                <li>3. Toque em <b>Adicionar</b></li>
              </ol>
            )}
            {!deferred && !ios && (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                No menu do navegador (⋮), escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.
              </p>
            )}
            {!deferred && (
              <div className="mt-3 flex justify-end">
                <Button variant="secondary" onClick={dismissInstall}>Entendi</Button>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-0 top-3 z-[70] flex justify-center px-3 md:top-4">
          <div role="status" className="flex max-w-md items-center gap-3 rounded-xl bg-ink-900 px-4 py-3 text-sm text-white shadow-[0_12px_32px_-12px_rgba(7,21,46,0.45)]">
            {toast.kind === "offline" && <WifiOff size={16} className="shrink-0 text-brand-300" />}
            {(toast.kind === "online" || toast.kind === "installed") && <CheckCircle2 size={16} className="shrink-0 text-[#4ADE80]" />}
            {toast.kind === "update" && <RefreshCw size={16} className="shrink-0 text-brand-300" />}
            <span>{toast.text}</span>
            {toast.kind === "update" ? (
              <button onClick={() => location.reload()} className="ml-1 shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-ink-900">Atualizar</button>
            ) : (
              <button onClick={() => setToast(null)} className="shrink-0 text-slate-400 hover:text-white" aria-label="Fechar aviso"><X size={14} /></button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
