"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle, CalendarRange, Check, Loader2, Users, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Lock, Mail, MessageCircle, Printer, Share2, Sparkles, Unlock, Wand2,
} from "lucide-react";
import { ActionToast, type ToastData } from "@/components/Toast";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Modal, PageHeader, Segmented } from "@/components/ui";
import { addDays, brDate, brShort, hoursLabel, mondayOf, todayLocal, WEEKDAY_SHORT, weekday } from "@/lib/dates";
import { download, exportExcel, exportPdf, mailtoUrl, scheduleText, shareFile, whatsappUrl, cellText } from "@/lib/export";
import { generateSchedule } from "@/lib/generator";
import { cellHours, endTime, LEGAL, newViolations, validate } from "@/lib/rules";
import { holidayOn } from "@/lib/holidays";
import { hasFixedHours, monthSpan, windowHours } from "@/lib/rotation";
import { useStore } from "@/lib/store";
import { useActiveSchedule } from "@/lib/useSchedule";
import type { Cell, Employee, Schedule, Violation } from "@/lib/types";

const AI_ENABLED = process.env.NEXT_PUBLIC_AI_ENABLED === "1";
const MAX_SCHEDULES = 48;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default function EscalaPage() {
  const { ws, update } = useStore();
  const { schedule, violations } = useActiveSchedule();
  const defaultStart = useMemo(() => {
    const t = todayLocal();
    return mondayOf(t < LEGAL.phase1Start ? LEGAL.phase1Start : t);
  }, []);
  const [start, setStart] = useState(schedule?.startDate ?? defaultStart);
  const [weeks, setWeeks] = useState(schedule?.weeks ?? 4);
  const [mode, setMode] = useState<"mes" | "semanas">("mes");
  const [month, setMonth] = useState(() => {
    const base = addDays(schedule?.startDate ?? defaultStart, 6);
    return base.slice(0, 7);
  });
  const [week, setWeek] = useState(0);
  const [editCell, setEditCell] = useState<{ e: Employee; d: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ai, setAi] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [warning, setWarning] = useState<{ items: Violation[]; undo: () => void } | null>(null);

  const employees = ws.employees.filter((e) => e.active);

  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const closeToast = useCallback(() => setToast(null), []);

  const generate = async () => {
    if (generating) return;
    setGenerating(true);
    setToast(null);
    // tempo mínimo para o estado "Gerando…" ser percebido (a geração em si leva poucos milissegundos)
    await new Promise((r) => setTimeout(r, 550));
    try {
      const span = mode === "mes" ? monthSpan(month) : { startDate: mondayOf(start), weeks };
      const [y, m] = month.split("-");
      const name = mode === "mes" ? `Escala de ${MONTHS[Number(m) - 1]} de ${y}` : undefined;
      // reaproveita a escala salva desse período: os ajustes manuais (travados) são mantidos
      const before = ws.schedules.find((x) => x.startDate === span.startDate && x.weeks === span.weeks) ?? null;
      const s = generateSchedule(ws.employees, ws.settings, { startDate: span.startDate, weeks: span.weeks, name, previous: before });

      // o que mudou em relação à versão anterior
      const changed = new Set<string>();
      let kept = 0;
      for (const [empId, row] of Object.entries(s.assignments)) {
        for (const [d, c] of Object.entries(row)) {
          if (c.locked) kept++;
          const old = before?.assignments[empId]?.[d];
          const same = old && old.status === c.status && old.start === c.start && old.end === c.end;
          if (!same) changed.add(`${empId}|${d}`);
        }
      }
      const v = validate(s, ws.employees, ws.settings);
      const errs = v.filter((x) => x.severity === "erro").length;
      const warns = v.length - errs;

      const prevSchedules = ws.schedules;
      const prevActive = ws.activeScheduleId;
      update((w) => ({ ...w, schedules: [s, ...w.schedules.filter((x) => x.id !== s.id)].slice(0, MAX_SCHEDULES), activeScheduleId: s.id }));
      setWeek(0);

      // leva a grade para a tela (no celular ela fica abaixo do botão), respeitando "reduzir movimento"
      requestAnimationFrame(() => {
        const el = document.getElementById("escala-grade");
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.top > window.innerHeight * 0.6) {
          const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        }
      });
      if (before) {
        setFlash(changed);
        setTimeout(() => setFlash(new Set()), 1600);
      }
      const parts: string[] = [];
      if (before) parts.push(changed.size === 0 ? "Nada mudou: a escala já estava atualizada." : `${changed.size} ${changed.size === 1 ? "célula mudou" : "células mudaram"}.`);
      else parts.push(`${s.weeks} semanas montadas para ${Object.keys(s.assignments).length} pessoas.`);
      if (kept) parts.push(`${kept} ${kept === 1 ? "ajuste manual mantido" : "ajustes manuais mantidos"}.`);
      parts.push(errs ? `${errs} ${errs === 1 ? "problema" : "problemas"} para corrigir.` : warns ? `${warns} ${warns === 1 ? "alerta" : "alertas"} para conferir.` : "Tudo dentro da regra.");
      setToast({
        id: Date.now(),
        tone: errs || warns ? "warn" : "ok",
        title: errs || warns ? "Escala gerada. Confira os alertas antes de publicar." : before ? "Escala gerada novamente" : "Escala gerada",
        description: parts.join(" "),
        action: { label: "Desfazer", onClick: () => update((w) => ({ ...w, schedules: prevSchedules, activeScheduleId: prevActive })) },
      });
    } finally {
      setGenerating(false);
    }
  };

  const openSchedule = (id: string) => {
    update((w) => ({ ...w, activeScheduleId: id }));
    setWeek(0);
  };

  const setCell = (empId: string, d: string, cell: Cell | null) => {
    if (!schedule) return;
    const prevCell = schedule.assignments[empId]?.[d];
    const nextCell = cell ?? { ...prevCell, locked: false };
    const write = (c: Cell | undefined) =>
      update((w) => ({
        ...w,
        schedules: w.schedules.map((s) =>
          s.id !== schedule.id ? s : { ...s, updatedAt: new Date().toISOString(), assignments: { ...s.assignments, [empId]: { ...s.assignments[empId], [d]: c! } } },
        ),
      }));
    setToast(null);
    write(nextCell);
    // avisa na hora se a mudança quebrou alguma regra (ex.: 2 folgas na semana)
    const after = { ...schedule, assignments: { ...schedule.assignments, [empId]: { ...schedule.assignments[empId], [d]: nextCell } } };
    const added = newViolations(violations, validate(after, ws.employees, ws.settings));
    if (added.length) setWarning({ items: added, undo: () => write(prevCell) });
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };

  if (employees.length === 0)
    return (
      <>
        <PageHeader title="Escala" />
        <EmptyState icon={<CalendarRange size={24} />} title="Cadastre o time primeiro" text="A escala é gerada a partir das pessoas cadastradas, das jornadas e das férias." action={<Link href="/equipe"><Button>Ir para Equipe</Button></Link>} />
      </>
    );

  const days = schedule ? Array.from({ length: 7 }, (_, i) => addDays(schedule.startDate, week * 7 + i)) : [];
  const errors = violations.filter((v) => v.severity === "erro");
  const alerts = violations.filter((v) => v.severity === "alerta");
  const weekViol = violations.filter((v) => v.date && days.length && v.date >= days[0] && v.date <= days[6]);

  const askAi = async (s: Schedule) => {
    const res = await fetch("/api/assistente", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: scheduleText(s, ws.employees, ws.settings, week), violations: violations.slice(0, 20).map((v) => v.message), settings: ws.settings }),
    });
    const data = await res.json();
    setAi(data.text ?? data.error ?? "Sem resposta.");
  };

  return (
    <>
      <PageHeader
        title="Escala 5x2"
        subtitle="Toque numa célula para trocar horário ou folga. Ajustes manuais ficam travados ao gerar de novo."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:flex-nowrap">
            <Segmented value={mode} onChange={setMode} options={[{ value: "mes", label: "Mês" }, { value: "semanas", label: "Semanas" }]} />
            {mode === "mes" ? (
              <input
                type="month"
                aria-label="Mês da escala"
                className="input !h-10 min-w-0 flex-1 !py-0 md:!w-40 md:flex-none"
                value={month}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setMonth(e.target.value);
                  const saved = ws.schedules.find((x) => x.startDate === monthSpan(e.target.value).startDate);
                  if (saved) openSchedule(saved.id);
                }}
              />
            ) : (
              <>
                <input type="date" aria-label="Início (segunda-feira)" className="input !h-10 !w-auto !py-0 md:!w-40" value={start} onChange={(e) => setStart(e.target.value ? mondayOf(e.target.value) : start)} />
                <select aria-label="Período" className="input !h-10 !w-auto !py-0" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n} semana{n > 1 ? "s" : ""}</option>)}
                </select>
              </>
            )}
            <Button icon={generating ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} onClick={generate} disabled={generating} aria-busy={generating} className="w-full md:w-auto md:min-w-[176px]">
              {generating ? "Gerando…" : schedule ? "Gerar novamente" : "Gerar escala"}
            </Button>
          </div>
        }
      />
      {(mode === "mes" ? `${month}-07` : addDays(start, 6)) < LEGAL.phase1Start && <p className="-mt-3 mb-5 text-xs text-warn-600">A EC 141 vale a partir de {brDate(LEGAL.phase1Start)}. Antes disso, a regra antiga (44h, 6x1) ainda é permitida.</p>}

      {!schedule ? (
        <EmptyState icon={<Wand2 size={24} />} title="Nenhuma escala ainda" text={`Escolha a semana de início e toque em "Gerar escala automática". O app distribui as folgas respeitando a 5x2, os domingos, as férias e a cobertura mínima.`} action={<Button icon={generating ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} onClick={generate} disabled={generating} aria-busy={generating}>{generating ? "Gerando…" : "Gerar escala automática"}</Button>} />
      ) : (
        <div className="grid gap-5 2xl:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-4">
            <div id="escala-grade" className="flex scroll-mt-20 flex-wrap items-center justify-between gap-3 md:scroll-mt-6">
              <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
                <button className="grid h-8 w-8 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-slate-100 hover:text-ink-900 disabled:opacity-35" disabled={week === 0} onClick={() => setWeek(week - 1)} aria-label="Semana anterior"><ChevronLeft size={17} /></button>
                <div className="px-2 text-center leading-tight">
                  <div className="text-[13px] font-semibold text-ink-900">Semana {week + 1} de {schedule.weeks}</div>
                  <div className="num text-[11px] text-neutral-600">{brShort(days[0])} – {brShort(days[6])}</div>
                </div>
                <button className="grid h-8 w-8 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-slate-100 hover:text-ink-900 disabled:opacity-35" disabled={week >= schedule.weeks - 1} onClick={() => setWeek(week + 1)} aria-label="Próxima semana"><ChevronRight size={17} /></button>
              </div>
              <button
                type="button"
                onClick={() => document.getElementById("conformidade")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className={`order-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors md:order-none md:w-auto md:justify-start ${errors.length ? "bg-bad-50 text-bad-600 hover:bg-[#FDE2E2]" : alerts.length ? "bg-warn-50 text-warn-600 hover:bg-[#FDEFD0]" : "bg-ok-50 text-ok-600 hover:bg-[#DCF7E6]"}`}
              >
                {errors.length || alerts.length ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                {errors.length ? `${errors.length} ${errors.length === 1 ? "problema" : "problemas"} na escala` : alerts.length ? `${alerts.length} ${alerts.length === 1 ? "alerta" : "alertas"} para conferir` : "Dentro da regra"}
                {ws.schedules.length > 1 && <span className="font-normal text-neutral-600">· {schedule.name.replace("Escala de ", "")}</span>}
              </button>
              <div className="relative flex gap-2 no-print">
                <Button size="sm" variant="secondary" icon={<FileSpreadsheet size={14} />} disabled={!!busy} onClick={() => run("xls", async () => { const r = await exportExcel(schedule, ws.employees, ws.settings); download(r.blob, r.filename); })}>Excel</Button>
                <Button size="sm" variant="secondary" icon={<Share2 size={14} />} aria-haspopup="menu" aria-expanded={shareOpen} onClick={() => setShareOpen((v) => !v)}>Compartilhar</Button>
                {shareOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShareOpen(false)} aria-hidden />
                    <div role="menu" className="ec-pop-in absolute right-0 top-10 z-40 w-56 origin-top-right rounded-xl border border-line bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(7,21,46,0.3)]">
                      {[
                        { icon: <FileText size={15} />, label: "Baixar PDF", onClick: () => run("pdf", async () => { const r = await exportPdf(schedule, ws.employees, ws.settings); download(r.blob, r.filename); }) },
                        { icon: <MessageCircle size={15} />, label: "Enviar no WhatsApp", onClick: () => window.open(whatsappUrl(scheduleText(schedule, ws.employees, ws.settings, week)), "_blank") },
                        { icon: <Mail size={15} />, label: "Enviar por e-mail", onClick: () => { location.href = mailtoUrl(employees.map((e) => e.email).filter(Boolean) as string[], `Escala ${ws.settings.storeName} · ${brDate(days[0])} a ${brDate(days[6])}`, scheduleText(schedule, ws.employees, ws.settings, week)); } },
                        { icon: <Share2 size={15} />, label: "Compartilhar PDF", onClick: () => run("share", async () => { const r = await exportPdf(schedule, ws.employees, ws.settings); const ok = await shareFile(r.blob, r.filename, `Escala ${ws.settings.storeName}`); if (!ok) download(r.blob, r.filename); }) },
                        { icon: <Printer size={15} />, label: "Imprimir", onClick: () => window.print() },
                      ].map((it) => (
                        <button key={it.label} role="menuitem" type="button" onClick={() => { setShareOpen(false); it.onClick(); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink-900 transition-colors hover:bg-surface-muted">
                          <span className="text-neutral-600">{it.icon}</span>{it.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className={`space-y-4 transition-opacity duration-200 ${generating ? "pointer-events-none opacity-50" : ""}`} aria-busy={generating}>
            <MobileDayView days={days} employees={employees} schedule={schedule} flash={flash} onEdit={(e, d) => setEditCell({ e, d })} />

            <Card className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[880px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-muted/70">
                    <th scope="col" className="sticky left-0 z-10 bg-surface-muted px-4 py-3 text-left text-xs font-semibold text-neutral-600">Pessoa</th>
                    {days.map((d) => {
                      const wd = weekday(d);
                      const open = ws.settings.openDays.includes(wd);
                      const count = employees.filter((e) => schedule.assignments[e.id]?.[d]?.status === "trabalho").length;
                      const holiday = holidayOn(ws.settings, d);
                      const min = holiday ? ws.settings.holidayShifts.length : (ws.settings.minStaff[wd] ?? 0);
                      return (
                        <th scope="col" key={d} className={`px-1.5 py-2.5 text-center align-top ${d === todayLocal() ? "bg-brand-50" : ""}`} title={holiday?.name}>
                          <div className={`text-xs font-semibold ${d === todayLocal() ? "text-brand-700" : "text-ink-900"}`}>{WEEKDAY_SHORT[wd]} <span className="num font-medium text-neutral-600">{brShort(d)}</span></div>
                          {holiday && <div className="mx-auto mt-0.5 max-w-[96px] truncate text-[10px] font-semibold text-ink-700">{holiday.name}</div>}
                          {open ? (
                            <div className={`mx-auto mt-1 inline-flex items-center gap-1 rounded px-1.5 text-[11px] font-medium ${count < min ? "bg-bad-50 font-semibold text-bad-600" : "text-neutral-600"}`} title={`${count} pessoas escaladas, mínimo ${min}`}>
                              <Users size={11} aria-hidden /><span className="num">{count}</span>{count < min && <span>· mín {min}</span>}
                            </div>
                          ) : <div className="mt-1 text-[11px] text-slate-400">fechado</div>}
                        </th>
                      );
                    })}
                    <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-neutral-600">Horas</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => {
                    const row = schedule.assignments[e.id] ?? {};
                    const total = days.reduce((s, d) => s + cellHours(row[d]), 0);
                    const empErr = weekViol.some((v) => v.employeeId === e.id && v.severity === "erro");
                    return (
                      <tr key={e.id} className="group border-b border-line last:border-0">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2 group-hover:bg-surface-muted">
                          <div className="flex items-center gap-3">
                            <Avatar name={e.name} size={32} />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-ink-900">{e.name}</div>
                              <div className="truncate text-xs text-neutral-600">{hasFixedHours(e) ? <span className="num">{e.fixedStart}–{e.fixedEnd}</span> : `${hoursLabel(e.dailyHours)}/dia`}{e.rotatesLate ? " · rodízio" : ""}</div>
                            </div>
                            {empErr && <AlertTriangle size={14} className="shrink-0 text-bad-600" />}
                          </div>
                        </td>
                        {days.map((d) => (
                          <td key={d} className={`px-1 py-1.5 ${d === todayLocal() ? "bg-brand-50/50" : ""}`}>
                            <CellChip cell={row[d]} normal={e.fixedStart && e.fixedEnd ? `${e.fixedStart}-${e.fixedEnd}` : undefined} flash={flash.has(`${e.id}|${d}`)} onClick={() => row[d]?.status !== "fechado" && setEditCell({ e, d })} error={weekViol.some((v) => v.employeeId === e.id && v.date === d)} />
                          </td>
                        ))}
                        <td className={`num px-4 text-right text-[13px] font-semibold ${total > ws.settings.weeklyLimit ? "text-bad-600" : "text-ink-900"}`}>{hoursLabel(total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            </div>
            <Legend />
          </div>

          <div className="space-y-4">
            <Card className="p-5">
              <span id="conformidade" className="block scroll-mt-6" />
              <CardHeader
                title="Regras da escala"
                hint={errors.length ? "Corrija os itens abaixo antes de publicar." : alerts.length ? "Confira os alertas antes de publicar." : "2 folgas por semana, limites de horas, domingos e 11h entre jornadas."}
                action={errors.length ? <Badge tone="bad">{errors.length} {errors.length === 1 ? "problema" : "problemas"}</Badge> : alerts.length ? <Badge tone="warn">{alerts.length} {alerts.length === 1 ? "alerta" : "alertas"}</Badge> : <Badge tone="ok"><CheckCircle2 size={12} /> Dentro da regra</Badge>}
              />
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {violations.length === 0 && (
                  <div className="flex items-center gap-3 rounded-xl bg-ok-50 px-3.5 py-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ok-500 text-white"><Check size={17} strokeWidth={3} /></span>
                    <span className="text-sm leading-snug"><b className="block font-bold text-ink-900">Tudo certo!</b><span className="text-neutral-600">Todas as pessoas têm 2 folgas por semana, até {ws.settings.weeklyLimit}h, folga até o 7º dia, rodízio de domingos e 11h entre jornadas.</span></span>
                  </div>
                )}
                {[...errors, ...alerts].slice(0, 40).map((v, i) => (
                  <div key={i} className={`rounded-lg px-3 py-2 text-[13px] leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>{v.message}</div>
                ))}
              </div>
            </Card>
            {AI_ENABLED && (
              <Card className="p-5">
                <div className="label">Assistente</div>
                <p className="mt-1 text-sm text-neutral-600">Um modelo de linguagem pequeno revisa a semana e sugere ajustes em linguagem simples.</p>
                <Button className="mt-3 w-full" variant="secondary" icon={<Sparkles size={15} />} disabled={busy === "ai"} onClick={() => run("ai", () => askAi(schedule))}>
                  {busy === "ai" ? "Analisando…" : "Pedir sugestões"}
                </Button>
                {ai && <div className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">{ai}</div>}
              </Card>
            )}
          </div>
        </div>
      )}

      {editCell && schedule && (
        <CellEditor
          employee={editCell.e}
          date={editCell.d}
          cell={schedule.assignments[editCell.e.id]?.[editCell.d]}
          onClose={() => setEditCell(null)}
          onSet={(c) => { setCell(editCell.e.id, editCell.d, c); setEditCell(null); }}
        />
      )}

      <ActionToast toast={toast} onClose={closeToast} />

      {warning && (
        <Modal
          open
          onClose={() => setWarning(null)}
          title="Esta alteração quebra uma regra"
          footer={
            <>
              <Button variant="secondary" onClick={() => setWarning(null)}>Manter assim</Button>
              <Button onClick={() => { warning.undo(); setWarning(null); }}>Desfazer alteração</Button>
            </>
          }
        >
          <div role="alert" className="space-y-2">
            <p className="text-sm text-neutral-600">A mudança foi salva, mas criou {warning.items.length === 1 ? "este problema" : "estes problemas"}:</p>
            {warning.items.map((v, i) => (
              <div key={i} className={`flex gap-2 rounded-lg px-3 py-2 text-sm leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{v.message}</span>
              </div>
            ))}
            {warning.items.some((v) => v.code === "duas_folgas" || v.code === "mais_de_5_dias") && (
              <p className="text-xs leading-relaxed text-neutral-600">Regra: cada pessoa precisa de 2 folgas por semana. Para manter a mudança, dê folga em outro dia da mesma semana.</p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

/** "08:00" → "08"; "08:30" → "08:30" (horas cheias sem os minutos, para leitura rápida) */
const hh = (t?: string) => (t ? (t.endsWith(":00") ? t.slice(0, 2) : t) : "");

/**
 * Gramática visual da escala: o horário normal da pessoa fica discreto (é o esperado);
 * só as exceções ganham cor e um rótulo: quem fecha o setor, quem cobre o rodízio, o turno do sábado, o feriado.
 */
const EXCEPTION: Record<string, { tone: string; label: string }> = {
  rodizio: { tone: "bg-ink-900 text-white hover:bg-ink-800", label: "fecha" },
  fechamento: { tone: "bg-ink-900 text-white hover:bg-ink-800", label: "fecha" },
  cobertura: { tone: "bg-brand-100 text-ink-900 ring-1 ring-inset ring-brand-300 hover:bg-brand-50", label: "cobre" },
  dia: { tone: "bg-brand-50 text-ink-900 ring-1 ring-inset ring-brand-300 hover:bg-brand-100", label: "sábado" },
  feriado: { tone: "bg-brand-600 text-white hover:bg-brand-700", label: "plantão" },
};

function CellChip({ cell, onClick, error, flash, normal }: { cell?: Cell; onClick: () => void; error?: boolean; flash?: boolean; normal?: string }) {
  const base = (flash ? "ec-cell-flash " : "") + "relative flex h-11 w-full flex-col items-center justify-center rounded-lg text-[11px] font-medium leading-tight transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500";
  const ring = error ? " ring-2 ring-inset ring-bad-600" : "";
  if (!cell) return <div className={`${base} bg-surface-muted`} />;
  const lock = cell.locked ? <Lock size={9} className="absolute right-1.5 top-1.5 opacity-55" aria-label="Ajuste manual" /> : null;
  const range = `${hh(cell.start)}–${hh(cell.end)}`;
  switch (cell.status) {
    case "trabalho": {
      const isNormal = normal === `${cell.start}-${cell.end}` && (!cell.shift || cell.shift === "fixo");
      if (isNormal)
        return (
          <button onClick={onClick} className={`${base} bg-surface-muted text-neutral-600 hover:bg-slate-100${ring}`} aria-label={`Horário normal, ${cell.start} às ${cell.end}`}>
            {lock}
            <span className="num text-[12px]">{range}</span>
          </button>
        );
      const ex = EXCEPTION[cell.shift ?? ""] ?? { tone: "bg-brand-50 text-ink-900 ring-1 ring-inset ring-brand-300 hover:bg-brand-100", label: "outro" };
      return (
        <button onClick={onClick} className={`${base} ${ex.tone}${ring}`} aria-label={`${ex.label}: ${cell.start} às ${cell.end}`}>
          {lock}
          <span className="num text-[13px] font-semibold">{range}</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.04em] opacity-75">{ex.label}</span>
        </button>
      );
    }
    case "folga":
      return <button onClick={onClick} className={`${base} border border-dashed border-line-strong bg-white text-ink-900 hover:border-brand-500 hover:text-brand-700${ring}`}>{lock}<span className="text-[12px] font-semibold">Folga</span></button>;
    case "ausencia":
      return <button onClick={onClick} className={`${base} bg-warn-50 text-warn-600 hover:bg-[#FDEFD0]${ring}`}>{lock}<span className="text-[11px] font-semibold">{cellText(cell).charAt(0) + cellText(cell).slice(1).toLowerCase()}</span></button>;
    case "feriado":
      return <button onClick={onClick} className={`${base} bg-slate-100 text-slate-600 hover:bg-slate-200${ring}`}>{lock}<span className="text-[12px] font-semibold">Feriado</span></button>;
    default:
      return <div className={`${base} text-slate-300`} aria-label="Setor fechado"><span className="text-[13px]">—</span></div>;
  }
}

function MobileDayView({ days, employees, schedule, onEdit, flash }: { days: string[]; employees: Employee[]; schedule: Schedule; onEdit: (e: Employee, d: string) => void; flash?: Set<string> }) {
  const { ws } = useStore();
  const today = todayLocal();
  const [sel, setSel] = useState(() => Math.max(0, days.indexOf(today)));
  const d = days[Math.min(sel, 6)];
  const count = employees.filter((e) => schedule.assignments[e.id]?.[d]?.status === "trabalho").length;
  const holiday = holidayOn(ws.settings, d);
  const min = holiday ? ws.settings.holidayShifts.length : (ws.settings.minStaff[weekday(d)] ?? 0);
  const open = ws.settings.openDays.includes(weekday(d));
  return (
    <div className="md:hidden">
      <div className="mb-3 grid grid-cols-7 gap-1 rounded-xl border border-line bg-white p-1">
        {days.map((x, i) => (
          <button key={x} onClick={() => setSel(i)} aria-pressed={i === sel} className={`rounded-lg py-1.5 text-center transition-colors ${i === sel ? "bg-brand-600 text-white" : x === today ? "text-brand-600" : "text-neutral-600"}`}>
            <div className="text-[11px] font-medium">{WEEKDAY_SHORT[weekday(x)]}</div>
            <div className="num text-[15px] font-semibold">{x.slice(8)}</div>
          </button>
        ))}
      </div>
      <Card className="divide-y divide-line overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <span className="text-sm font-semibold text-ink-900">{holiday ? holiday.name : `${WEEKDAY_SHORT[weekday(d)]}, ${brShort(d)}`}</span>
          {open && <Badge tone={count < min ? "bad" : "ok"}><span className="num">{count}/{min}</span> escalados</Badge>}
        </div>
        {employees.map((e) => {
          const c = schedule.assignments[e.id]?.[d];
          return (
            <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar name={e.name} size={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink-900">{e.name}</div>
                <div className="truncate text-xs text-neutral-600">{e.role}</div>
              </div>
              <div className="w-[104px]">
                <CellChip cell={c} normal={e.fixedStart && e.fixedEnd ? `${e.fixedStart}-${e.fixedEnd}` : undefined} flash={flash?.has(`${e.id}|${d}`)} onClick={() => c?.status !== "fechado" && onEdit(e, d)} />
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function Legend() {
  const sw = "h-3.5 w-5 rounded";
  const items: [string, string][] = [
    [`${sw} bg-surface-muted ring-1 ring-inset ring-line`, "Horário normal"],
    [`${sw} bg-ink-900`, "Fecha o setor (rodízio)"],
    [`${sw} bg-brand-100 ring-1 ring-inset ring-brand-300`, "Cobre quem está no rodízio"],
    [`${sw} bg-brand-50 ring-1 ring-inset ring-brand-300`, "Turno do sábado"],
    [`${sw} bg-brand-600`, "Plantão de feriado"],
    [`${sw} border border-dashed border-line-strong bg-white`, "Folga"],
    [`${sw} bg-warn-50 ring-1 ring-inset ring-warn-600/30`, "Férias ou ausência"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-600">
      {items.map(([c, l]) => <span key={l} className="flex items-center gap-2"><span className={c} />{l}</span>)}
      <span className="flex items-center gap-1.5"><Lock size={11} /> Ajuste manual</span>
    </div>
  );
}

function CellEditor({ employee, date, cell, onClose, onSet }: { employee: Employee; date: string; cell?: Cell; onClose: () => void; onSet: (c: Cell | null) => void }) {
  const { ws } = useStore();
  const hours = Math.min(employee.dailyHours, ws.settings.dailyLimit);
  const special: { id: "fixo" | "rodizio" | "feriado" | "dia"; label: string; start: string; end: string }[] = [];
  if (hasFixedHours(employee)) special.push({ id: "fixo", label: "Horário fixo", start: employee.fixedStart!, end: employee.fixedEnd! });
  if (ws.settings.lateShiftStart && ws.settings.lateShiftEnd) special.push({ id: "rodizio", label: "Rodízio do fim do dia", start: ws.settings.lateShiftStart, end: ws.settings.lateShiftEnd });
  const isHoliday = !!holidayOn(ws.settings, date);
  const dayShifts = isHoliday ? ws.settings.holidayShifts : (ws.settings.dayHours?.[weekday(date)]?.shifts ?? []);
  special.unshift(...dayShifts.map((t) => ({ id: isHoliday ? ("feriado" as const) : ("dia" as const), label: isHoliday ? "Plantão de feriado" : "Turno do dia", start: t.start, end: t.end })));
  return (
    <Modal open onClose={onClose} title={`${employee.name.split(" ")[0]} · ${WEEKDAY_SHORT[weekday(date)]} ${brShort(date)}`}>
      <div className="space-y-2">
        {cell?.status === "ausencia" && <p className="mb-2 rounded-lg bg-warn-50 px-3 py-2 text-[13px] text-warn-600">Dia de ausência cadastrada. Escalar aqui gera alerta.</p>}
        {special.map((s) => {
          const h = windowHours(s.start, s.end);
          return (
            <button key={`${s.id}-${s.start}-${s.end}`} onClick={() => onSet({ status: "trabalho", shift: s.id, start: s.start, end: s.end, hours: h, locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors hover:border-brand-500 ${cell?.status === "trabalho" && cell.start === s.start && cell.end === s.end ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line"}`}>
              <span className="font-medium text-ink-900">{s.label}</span>
              <span className="num text-[13px] text-neutral-600">{s.start}–{s.end} · {hoursLabel(h)}</span>
            </button>
          );
        })}
        {!hasFixedHours(employee) && ws.settings.shifts.map((s) => (
          <button key={s.id} onClick={() => onSet({ status: "trabalho", shift: s.id, start: s.start, end: endTime(s.start, hours), hours, locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors hover:border-brand-500 ${cell?.shift === s.id && cell.status === "trabalho" ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line"}`}>
            <span className="font-medium text-ink-900">{s.label}</span>
            <span className="num text-[13px] text-neutral-600">{s.start}–{endTime(s.start, hours)} · {hoursLabel(hours)}</span>
          </button>
        ))}
        <button onClick={() => onSet({ status: "folga", locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors hover:border-brand-500 ${cell?.status === "folga" ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-dashed border-line-strong"}`}>
          <span className="font-medium text-ink-900">Folga</span>
          <span className="text-xs text-neutral-600">descanso semanal remunerado</span>
        </button>
        {isHoliday && (
          <button onClick={() => onSet({ status: "feriado", locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors hover:border-brand-500 ${cell?.status === "feriado" ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line"}`}>
            <span className="font-medium text-ink-900">Feriado</span>
            <span className="text-xs text-neutral-600">não trabalha no feriado</span>
          </button>
        )}
        {cell?.locked && (
          <Button variant="ghost" className="w-full" icon={<Unlock size={15} />} onClick={() => onSet(null)}>Destravar (o gerador pode mudar)</Button>
        )}
      </div>
    </Modal>
  );
}
