"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CalendarHeart, Cloud, Download, LogOut, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { Badge, Button, Card, Field, PageHeader, Segmented } from "@/components/ui";
import { emptyWorkspace } from "@/lib/defaults";
import { brDate, fromMinutes, todayLocal, toMinutes, WEEKDAY_SHORT, weekday } from "@/lib/dates";
import { defaultShifts } from "@/lib/generator";
import { LEGAL } from "@/lib/rules";
import { holidayRoster } from "@/lib/rotation";
import { allHolidays, REGIONS } from "@/lib/holidays";
import { useStore } from "@/lib/store";
import type { DayHours, Holiday, Settings, TimeWindow, Weekday, Workspace } from "@/lib/types";

export default function ConfigPage() {
  const { ws, update, replace, cloudEnabled, session, signIn, signOut, sync, changePassword } = useStore();
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showChange, setShowChange] = useState(false);
  const s = ws.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((w) => ({ ...w, settings: { ...w.settings, [k]: v } }));
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  // vindo de "Entre para sincronizar" (/config#conta): leva até a conta e já põe o cursor no e-mail
  useEffect(() => {
    if (window.location.hash !== "#conta") return;
    const el = document.getElementById("conta");
    el?.parentElement?.scrollIntoView({ behavior: "smooth", block: "start" });
    const t = setTimeout(() => emailRef.current?.focus({ preventScroll: true }), 350);
    return () => clearTimeout(t);
  }, []);
  const days: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

  return (
    <>
      <PageHeader title="Loja e regras" subtitle="Horário da loja, mínimo de pessoas por dia e a fase da regra 5x2." />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <Card className="space-y-4 p-6">
          <div className="text-base font-semibold tracking-tight text-ink-900">Loja</div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nome da loja"><input className="input" value={s.storeName} onChange={(e) => set("storeName", e.target.value)} placeholder="Ex.: Loja Shopping Ponta Negra" /></Field>
            <Field label="Gestor(a)"><input className="input" value={s.managerName} onChange={(e) => set("managerName", e.target.value)} /></Field>
            <Field label="Abre às"><input type="time" className="input min-w-0 flex-1" value={s.openTime} onChange={(e) => update((w) => ({ ...w, settings: { ...w.settings, openTime: e.target.value, shifts: defaultShifts(e.target.value, w.settings.closeTime) } }))} /></Field>
            <Field label="Fecha às"><input type="time" className="input min-w-0 flex-1" value={s.closeTime} onChange={(e) => update((w) => ({ ...w, settings: { ...w.settings, closeTime: e.target.value, shifts: defaultShifts(w.settings.openTime, e.target.value) } }))} /></Field>
          </div>
          <Field label="Dias de funcionamento e mínimo de pessoas" hint="O gerador evita deixar o dia abaixo do mínimo.">
            <div className="grid grid-cols-7 gap-1 md:gap-1.5">
              {days.map((d) => {
                const open = s.openDays.includes(d);
                return (
                  <div key={d} className={`min-w-0 rounded-xl border px-1 py-2 text-center md:p-2 ${open ? "border-brand-300 bg-white" : "border-line bg-surface-muted opacity-60"}`}>
                    <button type="button" className={`w-full text-xs font-semibold ${open ? "text-ink-900" : "text-slate-400"}`} onClick={() => set("openDays", open ? s.openDays.filter((x) => x !== d) : [...s.openDays, d])}>{WEEKDAY_SHORT[d]}</button>
                    <input type="number" min={0} max={99} disabled={!open} className="num mt-1 w-full rounded-md bg-surface-muted py-1 text-center text-sm text-ink-900 outline-none focus:ring-2 focus:ring-brand-500/30" value={s.minStaff[d]} onChange={(e) => { const m = [...s.minStaff]; m[d] = Number(e.target.value) || 0; set("minStaff", m); }} aria-label={`Mínimo ${WEEKDAY_SHORT[d]}`} />
                  </div>
                );
              })}
            </div>
          </Field>
          <DayHoursEditor />
          <Field label="Turnos" hint="Início de cada turno. O fim é calculado pela jornada de cada pessoa + intervalo.">
            <div className="grid grid-cols-3 gap-2">
              {s.shifts.map((sh, i) => (
                <div key={sh.id}>
                  <div className="mb-1 text-xs text-neutral-600">{sh.label}</div>
                  <input type="time" className="input min-w-0 flex-1" value={sh.start} onChange={(e) => { const arr = [...s.shifts]; arr[i] = { ...sh, start: e.target.value }; set("shifts", arr); }} />
                </div>
              ))}
            </div>
          </Field>
        </Card>

        <Card className="space-y-5 p-6">
          <div className="text-base font-semibold tracking-tight text-ink-900">Regra da jornada</div>
          <Field label="Limite semanal" hint={`42h de 16/12/2026 a 15/12/2027; 40h a partir de ${LEGAL.phase2Start.split("-").reverse().join("/")}. O app aplica 40h automaticamente nas semanas depois dessa data.`}>
            <Segmented value={s.weeklyLimit} onChange={(v) => set("weeklyLimit", v)} options={[{ value: 42, label: "42h (transição)" }, { value: 40, label: "40h" }]} />
          </Field>
          <Field label="Limite diário" hint="8h24 só com acordo/convenção coletiva ou pela liminar do STF, e só até 15/12/2027.">
            <Segmented value={s.dailyLimit} onChange={(v) => set("dailyLimit", v)} options={[{ value: 8, label: "8h" }, { value: 8.4, label: "8h24 (com acordo)" }]} />
          </Field>
          <Field label="Domingo de folga ao menos 1x a cada" hint="Comércio: Lei 10.101/2000, art. 6º (3 semanas). Algumas convenções pedem menos.">
            <Segmented value={s.sundayEveryWeeks} onChange={(v) => set("sundayEveryWeeks", v)} options={[{ value: 2, label: "2 semanas" }, { value: 3, label: "3 semanas" }]} />
          </Field>
          <label className="flex items-start gap-3 text-sm text-slate-600">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={s.womenFortnightlySunday} onChange={(e) => set("womenFortnightlySunday", e.target.checked)} />
            <span>Revezamento quinzenal de domingos para mulheres (CLT art. 386)</span>
          </label>
          <label className="flex items-start gap-3 text-sm text-slate-600">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={s.preferConsecutiveOff} onChange={(e) => set("preferConsecutiveOff", e.target.checked)} />
            <span>Preferir as duas folgas em dias seguidos</span>
          </label>
        </Card>

        <SectorRotation />

        <Card className="scroll-mt-24 space-y-4 p-6 md:scroll-mt-8">
          <span id="conta" className="sr-only">Conta</span>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-900"><Cloud size={17} /> Conta e sincronização</div>
            {cloudEnabled ? (
              <Badge tone={sync === "sincronizado" ? "ok" : sync === "erro" ? "bad" : "neutral"}>
                {{ sincronizado: "Sincronizado", sincronizando: "Sincronizando…", desconectado: "Não conectado", erro: "Falha ao sincronizar", local: "Só no aparelho" }[sync]}
              </Badge>
            ) : <Badge>Só no aparelho</Badge>}
          </div>
          {!cloudEnabled ? (
            <p className="text-sm text-slate-500">Os dados estão salvos só neste aparelho. Quando o Supabase for configurado, você entra com o e-mail e o painel fica sincronizado ao vivo no celular e no computador.</p>
          ) : session ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600">Conectado como <b>{session.user.email}</b>. A escala fica guardada na conta e igual em todos os aparelhos.</p>
                <Button variant="secondary" icon={<LogOut size={15} />} onClick={() => { if (confirm("Sair da conta neste aparelho? Os dados continuam salvos na conta.")) signOut(); }}>Sair</Button>
              </div>
              {showChange ? (
                <form className="flex flex-col gap-2 md:flex-row" onSubmit={async (e) => { e.preventDefault(); const err = await changePassword(newPassword); setMsg(err ?? "Senha alterada."); if (!err) { setNewPassword(""); setShowChange(false); } }}>
                  <input className="input" type="password" autoComplete="new-password" minLength={8} required placeholder="nova senha (mín. 8 caracteres)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  <Button type="submit" variant="secondary">Salvar senha</Button>
                </form>
              ) : (
                <button type="button" className="text-xs text-slate-500 underline" onClick={() => setShowChange(true)}>Trocar senha</button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Entre com o e-mail e a senha do gestor para <b>guardar a escala na conta</b>: se trocar de celular ou limpar o navegador, nada se perde, e o celular e o computador ficam iguais, ao vivo.
              </p>
              <form className="grid gap-2 md:grid-cols-[1fr_1fr_auto]" onSubmit={async (e) => { e.preventDefault(); const err = await signIn(email, password); setMsg(err); if (!err) setPassword(""); }}>
                <input ref={emailRef} className="input" type="email" required autoComplete="username" placeholder="e-mail do gestor" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
                <input className="input" type="password" required autoComplete="current-password" placeholder="senha" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Senha" />
                <Button type="submit">Entrar</Button>
              </form>
              <p className="text-xs text-neutral-600">Esqueceu a senha? Peça ao administrador para redefinir no painel do Supabase.</p>
            </div>
          )}
          {msg && (
            <p className="text-xs text-slate-500">
              {msg}
              {!session && <> <Link href="/suporte?de=login" className="font-semibold text-brand-600 hover:text-brand-700">Relatar problema</Link></>}
            </p>
          )}
        </Card>

        <Card className="space-y-4 p-6">
          <div className="text-base font-semibold tracking-tight text-ink-900">Backup</div>
          <p className="text-sm text-slate-500">Baixe uma cópia de todos os dados (time, ausências e escalas) ou restaure de um arquivo.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Download size={15} />} onClick={() => {
              const blob = new Blob([JSON.stringify(ws, null, 2)], { type: "application/json" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `escala-certa-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
            }}>Baixar backup</Button>
            <Button variant="secondary" icon={<Upload size={15} />} onClick={() => file.current?.click()}>Restaurar</Button>
            <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const data = JSON.parse(await f.text()) as Workspace; if (data.version !== 1) throw new Error(); replace(data); setMsg("Backup restaurado."); } catch { setMsg("Arquivo inválido."); }
            }} />
            <Button variant="danger" icon={<RotateCcw size={15} />} onClick={() => confirm("Apagar todos os dados deste aparelho?") && replace(emptyWorkspace())}>Apagar tudo</Button>
          </div>
        </Card>
      </div>
    </>
  );
}

function SectorRotation() {
  const { ws, update } = useStore();
  const s = ws.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((w) => ({ ...w, settings: { ...w.settings, [k]: v } }));
  const today = todayLocal();
  const year = Number(today.slice(0, 4));
  const [draft, setDraft] = useState<Holiday>({ date: today, name: "" });
  const rotating = ws.employees.filter((e) => e.active && e.rotatesLate);
  const names = new Map(ws.employees.map((e) => [e.id, e.name.split(" ")[0]]));
  const roster = holidayRoster(ws.employees, s);
  const byDate = new Map(roster.map((r) => [r.holiday.date, r.workers]));
  const [showAll, setShowAll] = useState(false);
  const holidays = allHolidays(s);
  const limit = `${year + 1}-12-31`;
  const upcoming = holidays.filter((h) => h.date >= today && (showAll || h.date <= limit));
  const skipped = [...(s.skippedHolidays ?? [])].filter((d) => d >= today).sort();
  const addMany = (list: Holiday[]) => {
    const known = new Set(holidays.map((h) => h.date));
    const fresh = list.filter((h) => !known.has(h.date));
    update((w) => ({
      ...w,
      settings: {
        ...w.settings,
        holidays: [...w.settings.holidays, ...fresh],
        skippedHolidays: (w.settings.skippedHolidays ?? []).filter((d) => !list.some((h) => h.date === d)),
      },
    }));
  };
  const removeHoliday = (date: string, auto: boolean) =>
    update((w) => ({
      ...w,
      settings: auto
        ? { ...w.settings, skippedHolidays: [...(w.settings.skippedHolidays ?? []), date] }
        : { ...w.settings, holidays: w.settings.holidays.filter((x) => x.date !== date) },
    }));
  const restore = (date: string) => set("skippedHolidays", (s.skippedHolidays ?? []).filter((d) => d !== date));

  return (
    <Card className="space-y-5 p-6 xl:col-span-2">
      <div className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-900"><CalendarHeart size={17} /> Rodízio do fim do dia e feriados</div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-3">
          <Field label="Faixa coberta pelo rodízio" hint="Uma pessoa por semana sai do horário fixo e cobre esta faixa. Marque quem participa em Equipe (“varia 1 semana no mês”).">
            <div className="flex items-center gap-2">
              <input type="time" className="input min-w-0 flex-1" value={s.lateShiftStart} onChange={(e) => set("lateShiftStart", e.target.value)} aria-label="Início do rodízio" />
              <span className="text-xs text-slate-400">às</span>
              <input type="time" className="input min-w-0 flex-1" value={s.lateShiftEnd} onChange={(e) => set("lateShiftEnd", e.target.value)} aria-label="Fim do rodízio" />
            </div>
          </Field>
          <p className="text-xs text-slate-500">
            {rotating.length === 0
              ? "Ninguém marcado no rodízio ainda."
              : <>No rodízio ({rotating.length}): {rotating.map((e) => e.name.split(" ")[0]).join(" → ")}. A ordem continua de um mês para o outro; quem está de férias na semana passa a vez.</>}
          </p>
          <Field label="Dias da folga na semana" hint="Quem trabalha no sábado (ou perde um dia de descanso) folga num destes dias. Nenhum marcado = qualquer dia.">
            <div className="flex flex-wrap gap-1.5">
              {([1, 2, 3, 4, 5, 6] as Weekday[]).filter((d) => s.openDays.includes(d)).map((d) => {
                const on = !!s.allowedOffDays?.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set("allowedOffDays", on ? (s.allowedOffDays ?? []).filter((x) => x !== d) : [...(s.allowedOffDays ?? []), d].sort())} className={`h-9 w-12 rounded-lg border text-xs font-semibold transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-neutral-600 hover:border-brand-500"}`}>
                    {WEEKDAY_SHORT[d]}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label={`Turnos do feriado (${s.holidayShifts.length} pessoa${s.holidayShifts.length === 1 ? "" : "s"})`} hint="Uma pessoa por turno. Revezamento: quem trabalhou no feriado anterior folga no próximo; depois, quem trabalhou menos feriados.">
            <WindowsEditor value={s.holidayShifts} onChange={(v) => set("holidayShifts", v)} />
          </Field>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Feriados automáticos</span>
            <select className="input w-auto py-1.5 text-xs" value={s.holidayRegion ?? "manaus"} onChange={(e) => set("holidayRegion", e.target.value as Settings["holidayRegion"])} aria-label="Calendário de feriados">
              {REGIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <p className="mb-2 text-xs text-neutral-600">
            O app calcula sozinho os feriados de todos os anos (inclusive a Sexta-feira Santa). Acrescente abaixo os decretados no ano (ex.: ponte, Carnaval se o setor fechar).
          </p>
          <div className="mb-2 grid grid-cols-[auto_1fr_auto] gap-2">
            <input type="date" className="input" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="Data do feriado" />
            <input className="input" placeholder="Nome (ex.: Aniversário da cidade)" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <Button variant="secondary" icon={<Plus size={15} />} disabled={!draft.date} onClick={() => { addMany([{ date: draft.date, name: draft.name.trim() || "Feriado" }]); setDraft({ ...draft, name: "" }); }} aria-label="Adicionar feriado" />
          </div>
          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {upcoming.length === 0 && <p className="px-3 py-3 text-xs text-slate-500">Nenhum feriado futuro cadastrado.</p>}
            {upcoming.map((h) => {
              const workers = byDate.get(h.date);
              const auto = "auto" in h && h.auto;
              return (
                <div key={h.date} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="num w-24 shrink-0 text-[13px] text-neutral-600">{WEEKDAY_SHORT[weekday(h.date)]} {brDate(h.date).slice(0, 5)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink-900">{h.name} {!auto && <Badge className="ml-1">extra</Badge>}</span>
                    <span className="block truncate text-xs text-neutral-600">
                      {workers ? (workers.length ? `Trabalham: ${workers.map((id) => names.get(id)).join(" e ")}` : "Ninguém disponível") : "Setor fechado neste dia"}
                    </span>
                  </span>
                  <button className="text-slate-400 hover:text-bad-600" onClick={() => removeHoliday(h.date, auto)} aria-label={`${auto ? "Ignorar" : "Remover"} ${h.name}`} title={auto ? "Ignorar este feriado (o setor abre normalmente)" : "Remover"}>
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
            <button type="button" className="underline" onClick={() => setShowAll(!showAll)}>{showAll ? `Mostrar só até ${year + 1}` : "Mostrar anos seguintes"}</button>
            {skipped.map((d) => (
              <button key={d} type="button" className="rounded-full bg-slate-100 px-2 py-0.5" onClick={() => restore(d)} title="Voltar a considerar este feriado">
                Ignorado: {brDate(d).slice(0, 5)} · restaurar
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function WindowsEditor({ value, onChange, addLabel = "Adicionar turno", people }: { value: TimeWindow[]; onChange: (v: TimeWindow[]) => void; addLabel?: string; people?: { id: string; name: string }[] }) {
  const patch = (i: number, w: Partial<TimeWindow>) => onChange(value.map((x, k) => (k === i ? { ...x, ...w } : x)));
  const toggle = (i: number, id: string) => {
    const cur = value[i].eligible ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    patch(i, { eligible: next.length ? next : undefined });
  };
  return (
    <div className="space-y-2">
      {value.map((w, i) => (
        <div key={i} className={people ? "rounded-lg border border-line bg-white p-2.5" : ""}>
          <div className="flex items-center gap-2">
            <input type="time" className="input min-w-0 flex-1" value={w.start} onChange={(e) => patch(i, { start: e.target.value })} aria-label={`Início do turno ${i + 1}`} />
            <span className="text-xs text-slate-400">às</span>
            <input type="time" className="input min-w-0 flex-1" value={w.end} onChange={(e) => patch(i, { end: e.target.value })} aria-label={`Fim do turno ${i + 1}`} />
            <button type="button" className="p-2 text-slate-400 hover:text-bad-600" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label={`Remover turno ${i + 1}`}>
              <Trash2 size={15} />
            </button>
          </div>
          {people && (
            <div className="mt-2">
              <div className="mb-1.5 text-xs text-neutral-600">
                {w.eligible?.length ? "Só estas pessoas fazem este turno:" : "Qualquer pessoa. Toque para restringir:"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {people.map((pp) => {
                  const on = !!w.eligible?.includes(pp.id);
                  return (
                    <button key={pp.id} type="button" aria-pressed={on} onClick={() => toggle(i, pp.id)} className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-neutral-600 hover:border-brand-500"}`}>
                      {pp.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}
      <Button type="button" size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => onChange([...value, { start: "08:00", end: "14:00" }])}>{addLabel}</Button>
    </div>
  );
}

/** Horário diferente em algum dia (ex.: sábado 8h–18h) e, opcionalmente, turnos próprios desse dia */
function DayHoursEditor() {
  const { ws, update } = useStore();
  const s = ws.settings;
  const days = ([1, 2, 3, 4, 5, 6, 0] as Weekday[]).filter((d) => s.openDays.includes(d));
  const people = ws.employees.filter((e) => e.active).map((e) => ({ id: e.id, name: e.name.split(" ")[0] }));
  const setDay = (d: Weekday, v: DayHours | null) =>
    update((w) => {
      const next = { ...w.settings.dayHours };
      if (v) next[d] = v;
      else delete next[d];
      return { ...w, settings: { ...w.settings, dayHours: next } };
    });
  return (
    <Field label="Horário por dia" hint="Marque os dias com horário diferente do padrão. Com turnos do dia, quem trabalha nesse dia é dividido entre eles (ex.: sábado 8–14h e 12–18h).">
      <div className="space-y-2">
        {days.map((d) => {
          const v = s.dayHours?.[d];
          return (
            <div key={d} className={`rounded-xl border p-3 transition-colors ${s.dayHours?.[d] ? "border-brand-300 bg-brand-50/40" : "border-line"}`}>
              <div className="flex items-center gap-2">
                <label className="flex w-20 shrink-0 items-center gap-2 text-sm font-medium text-ink-900">
                  <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={!!v} onChange={(e) => setDay(d, e.target.checked ? { start: s.openTime, end: s.closeTime } : null)} />
                  {WEEKDAY_SHORT[d]}
                </label>
                {v ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <input type="time" className="input min-w-0 flex-1" value={v.start} onChange={(e) => setDay(d, { ...v, start: e.target.value })} aria-label={`Abertura ${WEEKDAY_SHORT[d]}`} />
                    <span className="text-xs text-slate-400">às</span>
                    <input type="time" className="input min-w-0 flex-1" value={v.end} onChange={(e) => setDay(d, { ...v, end: e.target.value })} aria-label={`Fechamento ${WEEKDAY_SHORT[d]}`} />
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">padrão ({s.openTime}–{s.closeTime})</span>
                )}
              </div>
              {v && (
                <div className="mt-2 md:pl-[88px]">
                  {v.shifts?.length ? (
                    <div className="space-y-3">
                      <div className="text-xs text-neutral-600">Uma pessoa por turno: {v.shifts.length} pessoa{v.shifts.length === 1 ? "" : "s"} trabalham neste dia.</div>
                      <WindowsEditor value={v.shifts} people={people} onChange={(shifts) => setDay(d, { ...v, shifts: shifts.length ? shifts : undefined })} />
                      <label className="flex items-start gap-2 text-sm text-ink-900">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={!!v.alternate} onChange={(e) => setDay(d, { ...v, alternate: e.target.checked || undefined })} />
                        <span>Equipes alternadas: quem trabalhou neste dia na semana anterior folga nele</span>
                      </label>
                    </div>
                  ) : (
                    <Button type="button" size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => {
                      const mid = fromMinutes(Math.round((toMinutes(v.start) + toMinutes(v.end)) / 2 / 30) * 30);
                      setDay(d, { ...v, shifts: [{ start: v.start, end: mid }, { start: mid, end: v.end }] });
                    }}>
                      Usar turnos próprios neste dia
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Field>
  );
}
