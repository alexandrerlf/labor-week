"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CheckCircle2, Copy, ImagePlus, Loader2, Send, X } from "lucide-react";
import { Badge, Button, Card, Field, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/store";
import { listMyReports, MAX_IMAGES, prepareImage, protocolOf, submitReport, type MyReport, type ReportImage, type SubmitResult } from "@/lib/report";
import { APP_COMMIT, APP_ENV, APP_VERSION, builtAtLabel, VERSION_LABEL } from "@/lib/version";

const DRAFT_KEY = "escala-certa:relato-rascunho";

const PAGES = [
  { value: "/", label: "Painel" },
  { value: "/escala", label: "Escala" },
  { value: "/equipe", label: "Equipe" },
  { value: "/regras", label: "Regras" },
  { value: "/config", label: "Ajustes" },
  { value: "login", label: "Entrar ou sincronizar" },
  { value: "outra", label: "Outra / não sei" },
];

const STATUS: Record<MyReport["status"], { label: string; tone: "neutral" | "brand" | "ok" }> = {
  novo: { label: "Recebido", tone: "neutral" },
  analisando: { label: "Em análise", tone: "brand" },
  resolvido: { label: "Resolvido", tone: "ok" },
  descartado: { label: "Encerrado", tone: "neutral" },
};

interface Draft {
  description: string;
  contact: string;
  page: string;
}

function readDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export default function SuportePage() {
  return (
    <Suspense>
      <Suporte />
    </Suspense>
  );
}

function Suporte() {
  const from = useSearchParams().get("de");
  const { ws, sync, session, cloudEnabled } = useStore();
  const [description, setDescription] = useState("");
  const [contact, setContact] = useState("");
  const [page, setPage] = useState("outra");
  const [images, setImages] = useState<ReportImage[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SubmitResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<MyReport[] | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const loaded = useRef(false);

  // rascunho salvo e tela de origem (?de=/escala)
  useEffect(() => {
    const d = readDraft();
    if (d) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reabre o rascunho salvo no aparelho
      setDescription(d.description);
      setContact(d.contact);
      setPage(d.page);
    }
    if (from && PAGES.some((p) => p.value === from)) setPage(from);
    loaded.current = true;
  }, [from]);

  // guarda o texto enquanto a pessoa escreve: não se perde se a página fechar ou a internet cair
  useEffect(() => {
    if (!loaded.current) return;
    try {
      if (description || contact) localStorage.setItem(DRAFT_KEY, JSON.stringify({ description, contact, page }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [description, contact, page]);

  // libera as prévias da memória ao sair
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => () => imagesRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const refreshMine = useCallback(() => {
    if (!session) return;
    listMyReports().then(setMine).catch(() => setMine(null));
  }, [session]);
  useEffect(refreshMine, [refreshMine]);

  const addFiles = async (files: FileList | File[]) => {
    setImageError(null);
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!list.length) return setImageError("Escolha uma imagem (foto ou print da tela).");
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return setImageError(`Máximo de ${MAX_IMAGES} imagens por relato.`);
    if (list.length > room) setImageError(`Só cabem mais ${room}. As demais ficaram de fora.`);
    const added: ReportImage[] = [];
    for (const f of list.slice(0, room)) {
      try {
        const blob = await prepareImage(f);
        added.push({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), name: f.name || "print.png" });
      } catch (e) {
        setImageError((e as Error).message);
      }
    }
    setImages((cur) => [...cur, ...added].slice(0, MAX_IMAGES));
  };

  const removeImage = (id: string) =>
    setImages((cur) => {
      const img = cur.find((i) => i.id === id);
      if (img) URL.revokeObjectURL(img.url);
      return cur.filter((i) => i.id !== id);
    });

  // print da tela colado com Ctrl+V vira anexo
  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  };

  const tooShort = description.trim().length < 5;

  const send = async () => {
    if (tooShort || sending) {
      if (tooShort) {
        setError("Descreva o problema em pelo menos uma frase.");
        textRef.current?.focus();
      }
      return;
    }
    setSending(true);
    setError(null);
    try {
      const r = await submitReport({ description, contact, page, images, ws, sync, session });
      setSent(r);
      setDescription("");
      setContact("");
      images.forEach((i) => URL.revokeObjectURL(i.url));
      setImages([]);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      refreshMine();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const copyVersion = async () => {
    const text = `Escala Certa ${VERSION_LABEL} · publicado em ${builtAtLabel() || "—"} · ${navigator.userAgent}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <>
      <PageHeader title="Relatar problema" subtitle="Conte o que aconteceu e, se puder, anexe um print da tela. A versão do app e os dados técnicos vão juntos automaticamente." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
        {sent ? (
          <Card className="ec-modal-in flex flex-col items-center px-6 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-ok-500 text-white"><CheckCircle2 size={26} strokeWidth={2.4} /></span>
            <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink-900">Relato enviado</h2>
            <p className="mt-1.5 max-w-sm text-[15px] leading-relaxed text-neutral-600">
              Obrigado. Protocolo <span className="num font-semibold text-ink-900">#{sent.protocol}</span>
              {session ? ". Você acompanha o andamento aqui nesta tela." : ". Guarde o número caso precise falar sobre ele."}
            </p>
            {sent.imagesFailed > 0 && (
              <p className="mt-3 rounded-lg bg-warn-50 px-3 py-2 text-[13px] text-warn-600">
                {sent.imagesFailed === 1 ? "Uma imagem não foi enviada" : `${sent.imagesFailed} imagens não foram enviadas`}, mas o texto chegou.
              </p>
            )}
            <Button className="mt-6" variant="secondary" onClick={() => setSent(null)}>Relatar outro problema</Button>
          </Card>
        ) : (
          <Card className="space-y-5 p-6">
            <Field label="O que aconteceu?" hint="Conte o que você fez, o que esperava e o que apareceu na tela.">
              <textarea
                ref={textRef}
                className="input min-h-[150px] resize-y leading-relaxed"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
                onPaste={onPaste}
                maxLength={5000}
                placeholder="Ex.: Toquei em Gerar novamente na escala de janeiro e a Thais apareceu trabalhando nas férias."
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Em qual tela?">
                <select className="input" value={page} onChange={(e) => setPage(e.target.value)}>
                  {PAGES.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </Field>
              {!session && (
                <Field label="Seu e-mail ou WhatsApp" hint="Opcional, para responder você.">
                  <input className="input" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} autoComplete="email" />
                </Field>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-medium text-ink-900">Imagens</span>
                <span className="num text-xs text-neutral-600">{images.length}/{MAX_IMAGES}</span>
              </div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`flex flex-wrap gap-3 rounded-xl border border-dashed p-3 transition-colors ${dragOver ? "border-brand-500 bg-brand-50" : "border-line-strong bg-surface-muted"}`}
              >
                {images.map((img) => (
                  <div key={img.id} className="ec-pop-in group relative h-24 w-24 overflow-hidden rounded-lg border border-line bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) */}
                    <img src={img.url} alt={`Anexo ${img.name}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink-900/75 text-white transition-transform active:scale-[0.92]"
                      aria-label={`Remover ${img.name}`}
                    >
                      <X size={13} strokeWidth={2.5} />
                    </button>
                  </div>
                ))}
                {images.length < MAX_IMAGES && (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex h-24 min-w-24 flex-1 flex-col items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold text-brand-600 transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
                  >
                    <ImagePlus size={20} />
                    <span>Adicionar print ou foto</span>
                    <span className="hidden text-xs font-normal text-neutral-600 md:block">ou arraste aqui, ou cole com Ctrl+V</span>
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              {imageError && <p className="mt-1.5 text-xs text-bad-600" role="alert">{imageError}</p>}
            </div>

            {error && (
              <p className="rounded-lg bg-bad-50 px-3 py-2 text-[13px] text-bad-600" role="alert">{error}</p>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-neutral-600">
                Vai junto: versão {VERSION_LABEL}, tipo de aparelho e erros recentes. Nomes da equipe não são enviados.
              </p>
              <Button onClick={send} disabled={sending || !cloudEnabled} aria-busy={sending} icon={sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}>
                {sending ? "Enviando…" : "Enviar relato"}
              </Button>
            </div>
          </Card>
        )}

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="label">Versão do app</h2>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="num text-2xl font-bold tracking-[-0.02em] text-ink-900">{APP_VERSION}</span>
              <span className="num text-[13px] text-neutral-600">({APP_COMMIT})</span>
            </div>
            <dl className="mt-3 space-y-1 text-[13px]">
              <div className="flex justify-between gap-3"><dt className="text-neutral-600">Publicado em</dt><dd className="num text-ink-900">{builtAtLabel() || "—"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-neutral-600">Ambiente</dt><dd className="text-ink-900">{APP_ENV === "production" ? "Produção" : APP_ENV === "preview" ? "Teste" : "Local"}</dd></div>
            </dl>
            <Button size="sm" variant="secondary" className="mt-4 w-full" onClick={copyVersion} icon={copied ? <Check size={14} /> : <Copy size={14} />}>
              {copied ? "Copiado" : "Copiar versão"}
            </Button>
          </Card>

          {session && mine && mine.length > 0 && (
            <Card className="p-5">
              <h2 className="label">Seus relatos</h2>
              <ul className="mt-3 divide-y divide-line">
                {mine.map((r) => (
                  <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="num text-xs text-neutral-600">#{protocolOf(r.id)} · {new Date(r.created_at).toLocaleDateString("pt-BR")}</span>
                      <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[13px] text-ink-900">{r.description}</p>
                    {r.resolution_note && <p className="mt-1 text-xs text-ok-600">{r.resolution_note}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
