"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { emptyWorkspace } from "./defaults";
import { getSupabase } from "./supabase";
import type { Workspace } from "./types";

const KEY = "escala-certa:workspace:v1";
const BACKUP_KEY = "escala-certa:workspace:v1:anterior"; // cópia da versão anterior, caso a gravação falhe no meio

type SyncState = "local" | "desconectado" | "sincronizando" | "sincronizado" | "erro";

interface StoreValue {
  ws: Workspace;
  ready: boolean;
  update: (fn: (w: Workspace) => Workspace) => void;
  replace: (w: Workspace) => void;
  sync: SyncState;
  /** Falha ao gravar no aparelho (ex.: armazenamento cheio). Os dados continuam na tela até salvar. */
  saveError: boolean;
  session: Session | null;
  cloudEnabled: boolean;
  signIn: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

// estado inicial estável (sem Date) para o pré-render; o real vem do aparelho após montar
const STATIC_EMPTY: Workspace = { ...emptyWorkspace(true), updatedAt: "" };

const Ctx = createContext<StoreValue | null>(null);

function normalize(parsed: Workspace): Workspace {
  const base = emptyWorkspace();
  return { ...base, ...parsed, settings: { ...base.settings, ...parsed.settings } };
}

function loadLocal(): Workspace {
  for (const key of [KEY, BACKUP_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return normalize(JSON.parse(raw) as Workspace);
    } catch {}
  }
  return emptyWorkspace();
}

/** Grava no aparelho guardando a versão anterior. Retorna false se não conseguiu. */
function saveLocal(w: Workspace): boolean {
  try {
    const raw = JSON.stringify(w);
    const prev = localStorage.getItem(KEY);
    if (prev && prev !== raw) localStorage.setItem(BACKUP_KEY, prev);
    localStorage.setItem(KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ws, setWs] = useState<Workspace>(STATIC_EMPTY);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const supabase = getSupabase();
  const [sync, setSync] = useState<SyncState>(supabase ? "desconectado" : "local");
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRemote = useRef<string>("");
  const [saveError, setSaveError] = useState(false);
  const wsRef = useRef(ws);
  const pendingPush = useRef<(() => Promise<void>) | null>(null);

  // carrega do aparelho
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratação do localStorage após montar
    setWs(loadLocal());
    setReady(true);
  }, []);

  // salva no aparelho a cada mudança
  useEffect(() => {
    wsRef.current = ws;
    if (!ready) return;
    const ok = saveLocal(ws);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reflete o resultado da gravação
    setSaveError(!ok);
  }, [ws, ready]);

  // pede ao navegador para não apagar os dados do app quando faltar espaço
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  // outra aba ou janela do app salvou: usa a versão mais nova
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== KEY || !ev.newValue) return;
      try {
        const other = normalize(JSON.parse(ev.newValue) as Workspace);
        setWs((local) => (other.updatedAt > local.updatedAt ? other : local));
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ao fechar, trocar de aba ou minimizar: grava de novo e envia na hora o que faltava para a nuvem
  useEffect(() => {
    const flush = () => {
      if (!ready) return;
      setSaveError(!saveLocal(wsRef.current));
      if (pendingPush.current) {
        if (pushTimer.current) clearTimeout(pushTimer.current);
        void pendingPush.current();
      }
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    const onBeforeUnload = (ev: BeforeUnloadEvent) => {
      flush();
      // se ainda há algo a caminho da nuvem, o navegador pergunta antes de fechar
      if (pendingPush.current) ev.preventDefault();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [ready]);

  // sessão Supabase
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // baixa da nuvem + tempo real
  useEffect(() => {
    if (!supabase || !session || !ready) return;
    let cancelled = false;
    (async () => {
      setSync("sincronizando");
      const { data, error } = await supabase.from("workspaces").select("data, updated_at").maybeSingle();
      if (cancelled) return;
      if (error) return setSync("erro");
      if (data?.data) {
        const remote = data.data as Workspace;
        setWs((local) => (remote.updatedAt > local.updatedAt ? remote : local));
        lastRemote.current = remote.updatedAt;
      }
      setSync("sincronizado");
    })();
    const channel = supabase
      .channel("workspace-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "workspaces", filter: `owner_id=eq.${session.user.id}` }, (payload) => {
        const remote = (payload.new as { data?: Workspace })?.data;
        if (remote && remote.updatedAt !== lastRemote.current) {
          lastRemote.current = remote.updatedAt;
          setWs((local) => (remote.updatedAt > local.updatedAt ? remote : local));
        }
      })
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [supabase, session, ready]);

  // envia para a nuvem (com atraso para agrupar edições)
  useEffect(() => {
    if (!supabase || !session || !ready) return;
    if (ws.updatedAt === lastRemote.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    const push = async () => {
      if (pendingPush.current !== push) return;
      setSync("sincronizando");
      const { error } = await supabase
        .from("workspaces")
        .upsert({ owner_id: session.user.id, data: ws, updated_at: new Date().toISOString() }, { onConflict: "owner_id" });
      if (error) return setSync("erro"); // fica pendente: tenta de novo ao voltar a internet ou na próxima mudança
      lastRemote.current = ws.updatedAt;
      if (pendingPush.current === push) pendingPush.current = null;
      setSync("sincronizado");
    };
    pendingPush.current = push;
    pushTimer.current = setTimeout(push, 800);
  }, [ws, supabase, session, ready]);

  // internet voltou: envia o que ficou pendente
  useEffect(() => {
    const onOnline = () => pendingPush.current?.();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const update = useCallback((fn: (w: Workspace) => Workspace) => {
    setWs((w) => ({ ...fn(w), updatedAt: new Date().toISOString() }));
  }, []);
  const replace = useCallback((w: Workspace) => setWs({ ...w, updatedAt: new Date().toISOString() }), []);

  const signIn = useCallback(
    async (email: string) => {
      if (!supabase) return "Nuvem não configurada.";
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
      return error ? error.message : null;
    },
    [supabase],
  );
  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setSync("desconectado");
  }, [supabase]);

  const value = useMemo<StoreValue>(
    () => ({ ws, ready, update, replace, sync, saveError, session, cloudEnabled: !!supabase, signIn, signOut }),
    [ws, ready, update, replace, sync, saveError, session, supabase, signIn, signOut],
  );
  return (
    <Ctx.Provider value={value}>
      {ready ? children : <div className="grid min-h-[60vh] place-items-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-ink-900" /></div>}
    </Ctx.Provider>
  );
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore fora do StoreProvider");
  return v;
}
