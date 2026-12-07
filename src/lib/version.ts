/** Versão do app, definida no build (next.config.ts). */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";
export const APP_COMMIT = process.env.NEXT_PUBLIC_APP_COMMIT ?? "local";
export const APP_BUILT_AT = process.env.NEXT_PUBLIC_APP_BUILT_AT ?? "";
export const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV ?? "local";

/** Ex.: "1.0.0 (3cdac47)" — o texto que a pessoa copia para relatar um problema. */
export const VERSION_LABEL = `${APP_VERSION} (${APP_COMMIT})`;

export function builtAtLabel(): string {
  if (!APP_BUILT_AT) return "";
  const d = new Date(APP_BUILT_AT);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
