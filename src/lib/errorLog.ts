/**
 * Guarda os últimos erros do navegador (na sessão) para irem junto com um relato de problema.
 * Só mensagens técnicas: nenhum dado da equipe é registrado aqui.
 */
const KEY = "escala-certa:erros-recentes";
const MAX = 10;

export interface LoggedError {
  at: string;
  message: string;
  source?: string;
  page: string;
}

function read(): LoggedError[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LoggedError[]) : [];
  } catch {
    return [];
  }
}

export function logError(message: string, source?: string) {
  try {
    const list = read();
    list.push({ at: new Date().toISOString(), message: message.slice(0, 500), source: source?.slice(0, 200), page: location.pathname });
    sessionStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {}
}

export function recentErrors(): LoggedError[] {
  return read();
}

let installed = false;
/** Liga a captura de erros não tratados. Chamado uma vez pelo layout do app. */
export function installErrorLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => logError(e.message || String(e.error), e.filename ? `${e.filename}:${e.lineno}` : undefined));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: string } | undefined;
    logError(r?.message ?? String(e.reason), "promise");
  });
}
