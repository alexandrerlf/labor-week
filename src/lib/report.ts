import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";
import { recentErrors } from "./errorLog";
import { APP_BUILT_AT, APP_COMMIT, APP_ENV, APP_VERSION } from "./version";
import type { Workspace } from "./types";

export const MAX_IMAGES = 3;
const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;

export interface ReportImage {
  id: string;
  blob: Blob;
  url: string;
  name: string;
}

/** Reduz a imagem (lado maior até 1600 px, JPEG) para enviar rápido mesmo no 4G. */
export async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (foto ou print da tela).");
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff"; // PNG com transparência não fica preto no JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    if (blob && blob.size <= MAX_BYTES) return blob;
  } catch {
    // formato que o navegador não decodifica (ex.: HEIC em alguns aparelhos): tenta o original
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Formato de imagem não suportado. Use JPG, PNG ou um print da tela.");
  if (file.size > MAX_BYTES) throw new Error("Imagem maior que 5 MB. Tire um print da tela em vez da foto original.");
  return file;
}

/** Dados técnicos que ajudam a reproduzir o problema. Só contagens da equipe, sem nomes. */
export function collectDiagnostics(ws: Workspace, sync: string, page: string) {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const active = ws.schedules.find((s) => s.id === ws.activeScheduleId);
  return {
    page,
    env: APP_ENV,
    online: nav?.onLine ?? null,
    language: nav?.language ?? null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : null,
    viewport: typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : null,
    pixelRatio: typeof window !== "undefined" ? window.devicePixelRatio : null,
    installed: typeof window !== "undefined" ? window.matchMedia("(display-mode: standalone)").matches : null,
    sync,
    workspace: {
      updatedAt: ws.updatedAt,
      employees: ws.employees.length,
      schedules: ws.schedules.length,
      activeSchedule: active ? { id: active.id, name: active.name } : null,
      holidayRegion: ws.settings.holidayRegion ?? null,
    },
    errors: recentErrors(),
  };
}

export interface SubmitInput {
  description: string;
  contact: string;
  page: string;
  images: ReportImage[];
  ws: Workspace;
  sync: string;
  session: Session | null;
}

export interface SubmitResult {
  id: string;
  protocol: string;
  imagesFailed: number;
}

export function protocolOf(id: string) {
  return id.replace(/-/g, "").slice(0, 6).toUpperCase();
}

export async function submitReport(input: SubmitInput): Promise<SubmitResult> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("O envio de relatos está desligado neste aparelho.");
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("Sem internet. Seu texto fica guardado aqui; envie quando a conexão voltar.");

  const id = crypto.randomUUID();
  const folder = input.session?.user.id ?? "anonimo";
  const paths: string[] = [];
  let imagesFailed = 0;
  for (const [i, img] of input.images.slice(0, MAX_IMAGES).entries()) {
    const ext = img.blob.type === "image/png" ? "png" : img.blob.type === "image/webp" ? "webp" : "jpg";
    const path = `${folder}/${id}/${i + 1}.${ext}`;
    const { error } = await supabase.storage.from("relatos").upload(path, img.blob, { contentType: img.blob.type || "image/jpeg", upsert: false });
    if (error) imagesFailed++;
    else paths.push(path);
  }

  const { error } = await supabase.from("problem_reports").insert({
    id,
    description: input.description.trim(),
    contact: input.session ? input.session.user.email ?? null : input.contact.trim() || null,
    page: input.page,
    app_version: APP_VERSION,
    app_commit: APP_COMMIT,
    app_built_at: APP_BUILT_AT,
    user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 600) : null,
    diagnostics: collectDiagnostics(input.ws, input.sync, input.page),
    image_paths: paths,
  });
  if (error) {
    if (/fetch|network|load failed/i.test(error.message)) throw new Error("O servidor não respondeu. Seu texto fica guardado aqui; tente de novo em alguns minutos.");
    throw new Error(`Não foi possível enviar (${error.message}).`);
  }
  return { id, protocol: protocolOf(id), imagesFailed };
}

export interface MyReport {
  id: string;
  created_at: string;
  description: string;
  status: "novo" | "analisando" | "resolvido" | "descartado";
  resolution_note: string | null;
  app_version: string;
}

export async function listMyReports(): Promise<MyReport[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("problem_reports")
    .select("id, created_at, description, status, resolution_note, app_version")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as MyReport[];
}
