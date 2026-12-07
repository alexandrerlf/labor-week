"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { emptyWorkspace } from "./defaults";
import { getSupabase } from "./supabase";
import type { Weekday, Workspace } from "./types";

const KEY = "escala-certa:workspace:v1";
const BACKUP_KEY = "escala-certa:workspace:v1:anterior"; // cópia da versão anterior, caso a gravação falhe no meio
const SYNC_USER_KEY = "escala-certa:conta-sincronizada"; // conta que já sincronizou neste aparelho
const DISCARDED_KEY = "escala-certa:copia-descartada"; // versão não escolhida no primeiro login (para recuperar)

type SyncState = "local" | "desconectado" | "sincronizando" | "sincronizado" | "erro";

interface StoreValue {
  ws: Workspace;
  ready: boolean;
  update: (fn: (w: Workspace) => Workspace) => void;
  replace: (w: Workspace) => void;
  sync: SyncState;
  /** Falha ao gravar no aparelho (ex.: armazenamento cheio). Os dados continuam na tela até salvar. */
  saveError: boolean;
  /** Primeiro login neste aparelho com dados aqui e na nuvem: a pessoa escolhe qual versão usar */
  cloudConflict: { remote: Workspace; local: Workspace } | null;
  resolveConflict: (keep: "nuvem" | "aparelho") => void;
  changePassword: (password: string) => Promise<string | null>;
  session: Session | null;
  cloudEnabled: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

// estado inicial estável (sem Date) para o pré-render; o real vem do aparelho após montar
const STATIC_EMPTY: Workspace = { ...emptyWorkspace(true), updatedAt: "" };

const Ctx = createContext<StoreValue | null>(null);

function normalize(parsed: Workspace): Workspace {
  const base = emptyWorkspace();
  return migrateSectorRules(migrateSaturday({ ...base, ...parsed, settings: { ...base.settings, ...parsed.settings } }));
}

/**
 * Regras do setor de dez/2026, aplicadas uma vez em quem já usa o modelo do setor (sábado com equipes alternadas):
 *  - a folga da semana cai de terça a sexta (se o campo não existir, ou se ainda estiver na versão
 *    anterior desta regra, só terça e sexta);
 *  - quando a Thais entra no rodízio 14–20, o Isaac cobre o horário dela (só se o campo ainda não existir).
 */
function migrateSectorRules(w: Workspace): Workspace {
  if (!w.settings.dayHours?.[6]?.alternate) return w;
  const find = (n: string) => w.employees.find((e) => new RegExp(`^${n}\\b`, "i").test(e.name.trim()));
  const thais = find("tha[ií]s"), isaac = find("isaac");
  let employees = w.employees;
  if (thais && isaac && thais.lateCoveredBy === undefined) {
    employees = employees.map((e) => (e.id === thais.id ? { ...e, lateCoveredBy: isaac.id } : e));
  }
  const off = w.settings.allowedOffDays;
  const outdated = off === undefined || (off.length === 2 && off.includes(2) && off.includes(5));
  const settings = outdated ? { ...w.settings, allowedOffDays: [2, 3, 4, 5] as Weekday[] } : w.settings;
  return employees === w.employees && settings === w.settings ? w : { ...w, employees, settings };
}

/**
 * Sábado do setor (regra de nov/2026): a versão anterior do modelo tinha 2 turnos (8–14 e 12–18).
 * Passa para 4 pessoas (8–14, 9–15, 11–17 e 12–18 com Isaac ou Dallyne) em equipes alternadas,
 * mantendo equipe e escalas. Só mexe se a configuração ainda for exatamente a antiga.
 */
function migrateSaturday(w: Workspace): Workspace {
  const sat = w.settings.dayHours?.[6];
  const old = sat?.shifts?.map((t) => `${t.start}-${t.end}`).join(",") === "08:00-14:00,12:00-18:00";
  if (!sat || !old || sat.alternate) return w;
  const ids = w.employees.filter((e) => /^(isaac|dallyne)\b/i.test(e.name.trim())).map((e) => e.id);
  return {
    ...w,
    settings: {
      ...w.settings,
      minStaff: w.settings.minStaff.map((n, i) => (i === 6 ? 4 : n)),
      dayHours: {
        ...w.settings.dayHours,
        6: {
          ...sat,
          alternate: true,
          shifts: [
            { start: "08:00", end: "14:00" },
            { start: "09:00", end: "15:00" },
            { start: "11:00", end: "17:00" },
            { start: "12:00", end: "18:00", ...(ids.length ? { eligible: ids } : {}) },
          ],
        },
      },
    },
  };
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
  // só envia para a nuvem depois de ler o que já está lá (evita sobrescrever a escala de outro aparelho)
  const [cloudReady, setCloudReady] = useState(false);
  const cloudReadyRef = useRef(false);
  const [cloudConflict, setCloudConflict] = useState<{ remote: Workspace; local: Workspace } | null>(null);
  const [retry, setRetry] = useState(0);
  const markCloudReady = useCallback((v: boolean) => {
    cloudReadyRef.current = v;
    setCloudReady(v);
  }, []);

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
      if (error) return setSync("erro"); // não envia nada até conseguir ler (tenta de novo quando a internet voltar)
      const userId = session.user.id;
      let syncedUser: string | null = null;
      try { syncedUser = localStorage.getItem(SYNC_USER_KEY); } catch {}
      if (data?.data) {
        const remote = normalize(data.data as Workspace);
        lastRemote.current = remote.updatedAt;
        const local = wsRef.current;
        const localEmpty = local.employees.length === 0 && local.schedules.length === 0;
        if (syncedUser === userId) {
          setWs((l) => (remote.updatedAt > l.updatedAt ? remote : l));
        } else if (localEmpty) {
          setWs(remote);
        } else {
          // dados diferentes aqui e na nuvem no primeiro login: pergunta antes de juntar
          setCloudConflict({ remote, local });
          setSync("sincronizado");
          return;
        }
      }
      try { localStorage.setItem(SYNC_USER_KEY, userId); } catch {}
      markCloudReady(true);
      setSync("sincronizado");
    })();
    const channel = supabase
      .channel("workspace-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "workspaces", filter: `owner_id=eq.${session.user.id}` }, (payload) => {
        const remote = (payload.new as { data?: Workspace })?.data;
        if (remote && cloudReadyRef.current && remote.updatedAt !== lastRemote.current) {
          lastRemote.current = remote.updatedAt;
          setWs((local) => (remote.updatedAt > local.updatedAt ? remote : local));
        }
      })
      .subscribe();
    return () => {
      cancelled = true;
      markCloudReady(false); // troca de conta ou nova tentativa: volta a ler a nuvem antes de enviar
      supabase.removeChannel(channel);
    };
  }, [supabase, session, ready, retry, markCloudReady]);

  // envia para a nuvem (com atraso para agrupar edições)
  useEffect(() => {
    if (!supabase || !session || !ready || !cloudReady) return;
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
  }, [ws, supabase, session, ready, cloudReady]);

  // internet voltou: envia o que ficou pendente (ou tenta ler a nuvem de novo, se não tinha conseguido)
  useEffect(() => {
    const onOnline = () => {
      if (!cloudReadyRef.current) setRetry((n) => n + 1);
      else pendingPush.current?.();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const update = useCallback((fn: (w: Workspace) => Workspace) => {
    setWs((w) => ({ ...fn(w), updatedAt: new Date().toISOString() }));
  }, []);
  const replace = useCallback((w: Workspace) => setWs({ ...w, updatedAt: new Date().toISOString() }), []);

  // uso só do gestor: e-mail e senha, sem envio de e-mail. A conta é criada no painel do Supabase.
  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) return "Nuvem não configurada.";
      if (typeof navigator !== "undefined" && !navigator.onLine) return "Sem internet. Conecte-se e tente de novo.";
      let error: { message: string; status?: number } | null = null;
      try {
        ({ error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }));
      } catch (e) {
        error = { message: String((e as Error)?.message ?? e) };
      }
      if (!error) return null;
      if (/invalid login credentials/i.test(error.message)) return "E-mail ou senha incorretos.";
      if (/email not confirmed/i.test(error.message)) return "Esta conta ainda não foi confirmada. Peça ao administrador para confirmar no painel.";
      if (/rate limit|too many/i.test(error.message) || error.status === 429) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
      // servidor fora do ar, pausado ou sem resposta: não é culpa da senha nem da internet
      if (/fetch|network|timeout|load failed|unavailable|paused|inactive/i.test(error.message) || (error.status ?? 0) >= 500 || error.status === 0)
        return "O servidor de login não respondeu. Seus dados continuam salvos neste aparelho. Tente de novo em alguns minutos ou avise o administrador.";
      return `Não foi possível entrar (${error.message}).`;
    },
    [supabase],
  );

  const changePassword = useCallback(
    async (password: string) => {
      if (!supabase) return "Nuvem não configurada.";
      const { error } = await supabase.auth.updateUser({ password });
      if (!error) return null;
      if (/weak|at least|characters/i.test(error.message)) return "Senha fraca: use pelo menos 8 caracteres, com letras e números.";
      if (/same/i.test(error.message)) return "A nova senha precisa ser diferente da atual.";
      return error.message;
    },
    [supabase],
  );

  const resolveConflict = useCallback(
    (keep: "nuvem" | "aparelho") => {
      if (!cloudConflict || !session) return;
      const { remote, local } = cloudConflict;
      try {
        localStorage.setItem(DISCARDED_KEY, JSON.stringify(keep === "nuvem" ? local : remote));
        localStorage.setItem(SYNC_USER_KEY, session.user.id);
      } catch {}
      // a versão escolhida vira a mais nova e é enviada para a nuvem
      setWs({ ...(keep === "nuvem" ? remote : local), updatedAt: new Date().toISOString() });
      setCloudConflict(null);
      markCloudReady(true);
    },
    [cloudConflict, session, markCloudReady],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    markCloudReady(false);
    setSync("desconectado");
  }, [supabase, markCloudReady]);

  const value = useMemo<StoreValue>(
    () => ({ ws, ready, update, replace, sync, saveError, cloudConflict, resolveConflict, changePassword, session, cloudEnabled: !!supabase, signIn, signOut }),
    [ws, ready, update, replace, sync, saveError, cloudConflict, resolveConflict, changePassword, session, supabase, signIn, signOut],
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
