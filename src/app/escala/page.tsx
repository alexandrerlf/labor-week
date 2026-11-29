"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Lock, Mail, MessageCircle, Printer, Share2, Sparkles, Unlock, Wand2,
} from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, Modal, PageHeader, Segmented } from "@/components/ui";
import { addDays, brDate, brShort, hoursLabel, mondayOf, todayLocal, WEEKDAY_SHORT, weekday } from "@/lib/dates";
import { download, exportExcel, exportPdf, mailtoUrl, scheduleText, shareFile, whatsappUrl, cellText } from "@/lib/export";
import { generateSchedule } from "@/lib/generator";
import { cellHours, endTime, LEGAL, newViolations, validate } from "@/lib/rules";
import { hasFixedHours, monthSpan, windowHours } from "@/lib/rotation";
import { useStore } from "@/lib/store";
import { useActiveSchedule } from "@/lib/useSchedule";
import type { Cell, Employee, Schedule, Violation } from "@/lib/types";

const AI_ENABLED = process.env.NEXT_PUBLIC_AI_ENABLED === "1";
const MAX_SCHEDULES = 48;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default function EscalaPage() {
  const { ws, update } = useStore();
  const { schedule, violations, score } = useActiveSchedule();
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
  const [warning, setWarning] = useState<{ items: Violation[]; undo: () => void } | null>(null);

  const employees = ws.employees.filter((e) => e.active);

  const generate = () => {
    const span = mode === "mes" ? monthSpan(month) : { startDate: mondayOf(start), weeks };
    const [y, m] = month.split("-");
    const name = mode === "mes" ? `Escala de ${MONTHS[Number(m) - 1]} de ${y}` : undefined;
    const s = generateSchedule(ws.employees, ws.settings, {
      startDate: span.startDate,
      weeks: span.weeks,
      name,
      // reaproveita a escala salva desse período: os ajustes manuais (travados) são mantidos
      previous: ws.schedules.find((x) => x.startDate === span.startDate && x.weeks === span.weeks) ?? null,
    });
    update((w) => ({ ...w, schedules: [s, ...w.schedules.filter((x) => x.id !== s.id)].slice(0, MAX_SCHEDULES), activeScheduleId: s.id }));
    setWeek(0);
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
        <PageHeader eyebrow="Planejamento" title="Escala" />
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
        eyebrow="Planejamento"
        title="Escala 5x2"
        subtitle="Gere o mês automaticamente (horários fixos, rodízio do fim do dia e feriados) e ajuste à mão. Toque numa célula para trocar turno ou folga; mudanças manuais ficam travadas e são mantidas ao gerar de novo."
      />

      <Card className="mb-5 p-4 no-print">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Gerar por</span>
            <Segmented value={mode} onChange={setMode} options={[{ value: "mes", label: "Mês" }, { value: "semanas", label: "Semanas" }]} />
          </div>
          {mode === "mes" ? (
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">Mês</span>
              <input
                type="month"
                className="input md:w-44"
                value={month}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setMonth(e.target.value);
                  const saved = ws.schedules.find((x) => x.startDate === monthSpan(e.target.value).startDate);
                  if (saved) openSchedule(saved.id);
                }}
              />
            </label>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Início (segunda-feira)</span>
                <input type="date" className="input md:w-44" value={start} onChange={(e) => setStart(e.target.value ? mondayOf(e.target.value) : start)} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Período</span>
                <select className="input md:w-36" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n} semana{n > 1 ? "s" : ""}</option>)}
                </select>
              </label>
            </>
          )}
          <Button variant="gold" icon={<Wand2 size={16} />} onClick={generate} className="md:ml-1">
            {schedule ? "Gerar novamente" : "Gerar escala automática"}
          </Button>
          {ws.schedules.length > 1 && (
            <label className="block md:ml-auto">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">Escalas salvas</span>
              <select className="input md:w-60" value={schedule?.id ?? ""} onChange={(e) => openSchedule(e.target.value)}>
                {[...ws.schedules].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </select>
            </label>
          )}
          {(mode === "mes" ? `${month}-07` : addDays(start, 6)) < LEGAL.phase1Start && <span className="text-xs text-warn-600">A EC 141 vale a partir de {brDate(LEGAL.phase1Start)}. Antes disso, a regra antiga (44h, 6x1) ainda é permitida.</span>}
        </div>
      </Card>

      {!schedule ? (
        <EmptyState icon={<Wand2 size={24} />} title="Nenhuma escala ainda" text={`Escolha a semana de início e toque em "Gerar escala automática". O app distribui as folgas respeitando a 5x2, os domingos, as férias e a cobertura mínima.`} action={<Button variant="gold" icon={<Wand2 size={16} />} onClick={generate}>Gerar escala automática</Button>} />
      ) : (
        <div className="grid gap-5 2xl:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={week === 0} onClick={() => setWeek(week - 1)} aria-label="Semana anterior"><ChevronLeft size={16} /></Button>
                <div className="text-sm font-semibold text-ink-900">
                  Semana {week + 1} de {schedule.weeks} <span className="font-normal text-slate-500">· {brDate(days[0])} a {brDate(days[6])}</span>
                </div>
                <Button variant="secondary" size="sm" disabled={week >= schedule.weeks - 1} onClick={() => setWeek(week + 1)} aria-label="Próxima semana"><ChevronRight size={16} /></Button>
              </div>
              <div className="flex flex-wrap gap-2 no-print">
                <Button size="sm" variant="secondary" icon={<FileSpreadsheet size={14} />} disabled={!!busy} onClick={() => run("xls", async () => { const r = await exportExcel(schedule, ws.employees, ws.settings); download(r.blob, r.filename); })}>Excel</Button>
                <Button size="sm" variant="secondary" icon={<FileText size={14} />} disabled={!!busy} onClick={() => run("pdf", async () => { const r = await exportPdf(schedule, ws.employees, ws.settings); download(r.blob, r.filename); })}>PDF</Button>
                <a href={whatsappUrl(scheduleText(schedule, ws.employees, ws.settings, week))} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="secondary" icon={<MessageCircle size={14} />}>WhatsApp</Button>
                </a>
                <a href={mailtoUrl(employees.map((e) => e.email).filter(Boolean) as string[], `Escala ${ws.settings.storeName} · ${brDate(days[0])} a ${brDate(days[6])}`, scheduleText(schedule, ws.employees, ws.settings, week))}>
                  <Button size="sm" variant="secondary" icon={<Mail size={14} />}>E-mail</Button>
                </a>
                <Button size="sm" variant="secondary" icon={<Share2 size={14} />} disabled={!!busy} onClick={() => run("share", async () => {
                  const r = await exportPdf(schedule, ws.employees, ws.settings);
                  const ok = await shareFile(r.blob, r.filename, `Escala ${ws.settings.storeName}`);
                  if (!ok) download(r.blob, r.filename);
                })}>Compartilhar PDF</Button>
                <Button size="sm" variant="ghost" icon={<Printer size={14} />} onClick={() => window.print()}>Imprimir</Button>
              </div>
            </div>

            <MobileDayView days={days} employees={employees} schedule={schedule} onEdit={(e, d) => setEditCell({ e, d })} />

            <Card className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line">
                    <th className="sticky left-0 z-10 bg-white px-4 py-3 text-left"><span className="label">Colaborador</span></th>
                    {days.map((d) => {
                      const wd = weekday(d);
                      const open = ws.settings.openDays.includes(wd);
                      const count = employees.filter((e) => schedule.assignments[e.id]?.[d]?.status === "trabalho").length;
                      const holiday = ws.settings.holidays.find((h) => h.date === d);
                      const min = holiday ? ws.settings.holidayShifts.length : (ws.settings.minStaff[wd] ?? 0);
                      return (
                        <th key={d} className={`px-2 py-3 text-center ${wd === 0 ? "bg-gold-100/40" : ""} ${holiday ? "bg-[#f3e8ff]/60" : ""}`} title={holiday?.name}>
                          <div className="text-xs font-semibold text-ink-900">{WEEKDAY_SHORT[wd]}</div>
                          <div className="text-[11px] font-normal text-slate-500">{brShort(d)}</div>
                          {holiday && <div className="mx-auto max-w-[90px] truncate text-[10px] font-semibold text-[#7e22ce]">{holiday.name}</div>}
                          {open && <div className={`tabular mt-1 text-[11px] font-semibold ${count < min ? "text-bad-600" : "text-ok-600"}`}>{count}/{min}</div>}
                        </th>
                      );
                    })}
                    <th className="px-3 py-3 text-right"><span className="label">Horas</span></th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => {
                    const row = schedule.assignments[e.id] ?? {};
                    const total = days.reduce((s, d) => s + cellHours(row[d]), 0);
                    const empErr = weekViol.some((v) => v.employeeId === e.id && v.severity === "erro");
                    return (
                      <tr key={e.id} className="border-b border-line last:border-0">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <Avatar name={e.name} size={32} />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-ink-900">{e.name}</div>
                              <div className="truncate text-[11px] text-slate-500">{e.role} · {hasFixedHours(e) ? `${e.fixedStart}–${e.fixedEnd}` : `${hoursLabel(e.dailyHours)}/dia`}</div>
                            </div>
                            {empErr && <AlertTriangle size={14} className="shrink-0 text-bad-600" />}
                          </div>
                        </td>
                        {days.map((d) => (
                          <td key={d} className={`px-1.5 py-1.5 ${weekday(d) === 0 ? "bg-gold-100/40" : ""}`}>
                            <CellChip cell={row[d]} onClick={() => row[d]?.status !== "fechado" && setEditCell({ e, d })} error={weekViol.some((v) => v.employeeId === e.id && v.date === d)} />
                          </td>
                        ))}
                        <td className={`tabular px-3 text-right text-sm font-semibold ${total > ws.settings.weeklyLimit ? "text-bad-600" : "text-ink-900"}`}>{hoursLabel(total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            <Legend />
          </div>

          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div className="label">Conformidade 5x2</div>
                {errors.length === 0 ? <Badge tone="ok"><CheckCircle2 size={12} /> Dentro da regra</Badge> : <Badge tone="bad">{errors.length} problema(s)</Badge>}
              </div>
              <div className="mt-3 flex items-end gap-2">
                <div className={`tabular text-4xl font-semibold ${score >= 90 ? "text-ok-600" : score >= 70 ? "text-warn-600" : "text-bad-600"}`}>{score}</div>
                <div className="pb-1.5 text-sm text-slate-500">/ 100</div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${score >= 90 ? "bg-ok-600" : score >= 70 ? "bg-warn-600" : "bg-bad-600"}`} style={{ width: `${score}%` }} />
              </div>
              <div className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {violations.length === 0 && <p className="text-sm text-slate-500">Todas as pessoas têm 2 folgas por semana, até {ws.settings.weeklyLimit}h, folga até o 7º dia, rodízio de domingos e 11h entre jornadas.</p>}
                {[...errors, ...alerts].slice(0, 40).map((v, i) => (
                  <div key={i} className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>{v.message}</div>
                ))}
              </div>
            </Card>
            {AI_ENABLED && (
              <Card className="p-5">
                <div className="label">Assistente</div>
                <p className="mt-1 text-sm text-slate-500">Um modelo de linguagem pequeno revisa a semana e sugere ajustes em linguagem simples.</p>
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

      {warning && (
        <Modal
          open
          onClose={() => setWarning(null)}
          title="Atenção: essa alteração quebra uma regra"
          footer={
            <>
              <Button variant="secondary" onClick={() => setWarning(null)}>Manter assim</Button>
              <Button onClick={() => { warning.undo(); setWarning(null); }}>Desfazer alteração</Button>
            </>
          }
        >
          <div role="alert" className="space-y-2">
            <p className="text-sm text-slate-600">A mudança foi salva, mas criou {warning.items.length === 1 ? "este problema" : "estes problemas"}:</p>
            {warning.items.map((v, i) => (
              <div key={i} className={`flex gap-2 rounded-xl px-3 py-2 text-sm leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{v.message}</span>
              </div>
            ))}
            {warning.items.some((v) => v.code === "duas_folgas" || v.code === "mais_de_5_dias") && (
              <p className="text-xs text-slate-500">Regra: cada pessoa precisa de 2 folgas por semana. Para manter a mudança, dê folga em outro dia da mesma semana.</p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

function CellChip({ cell, onClick, error }: { cell?: Cell; onClick: () => void; error?: boolean }) {
  const base = "relative flex h-12 w-full flex-col items-center justify-center rounded-xl text-[11px] font-medium transition";
  const ring = error ? " ring-2 ring-bad-600/60" : "";
  if (!cell) return <div className={`${base} bg-slate-50`} />;
  const lock = cell.locked ? <Lock size={9} className="absolute right-1.5 top-1.5 opacity-60" /> : null;
  switch (cell.status) {
    case "trabalho": {
      const tone =
        cell.shift === "abertura" ? "bg-brand-50 text-brand-600"
        : cell.shift === "fechamento" || cell.shift === "rodizio" ? "bg-ink-900 text-white"
        : cell.shift === "fixo" ? "bg-sky-50 text-sky-700"
        : cell.shift === "feriado" ? "bg-[#7e22ce] text-white"
        : cell.shift === "dia" ? "bg-teal-50 text-teal-700"
        : "bg-[#eef0ff] text-[#4338ca]";
      return (
        <button onClick={onClick} className={`${base} ${tone} hover:brightness-95${ring}`}>
          {lock}
          <span className="tabular">{cell.start}</span>
          <span className="tabular opacity-70">{cell.end}</span>
        </button>
      );
    }
    case "folga":
      return <button onClick={onClick} className={`${base} bg-ok-50 text-ok-600 hover:brightness-95${ring}`}>{lock}<span className="font-semibold tracking-wide">FOLGA</span></button>;
    case "ausencia":
      return <button onClick={onClick} className={`${base} bg-warn-50 text-warn-600${ring}`}>{lock}<span className="font-semibold">{cellText(cell)}</span></button>;
    case "feriado":
      return <button onClick={onClick} className={`${base} bg-[#f3e8ff] text-[#7e22ce] hover:brightness-95${ring}`}>{lock}<span className="font-semibold tracking-wide">FERIADO</span></button>;
    default:
      return <div className={`${base} bg-slate-50 text-slate-400`}><span className="font-semibold tracking-wide">FOLGA</span><span className="text-[10px]">setor fechado</span></div>;
  }
}

function MobileDayView({ days, employees, schedule, onEdit }: { days: string[]; employees: Employee[]; schedule: Schedule; onEdit: (e: Employee, d: string) => void }) {
  const { ws } = useStore();
  const today = todayLocal();
  const [sel, setSel] = useState(() => Math.max(0, days.indexOf(today)));
  const d = days[Math.min(sel, 6)];
  const count = employees.filter((e) => schedule.assignments[e.id]?.[d]?.status === "trabalho").length;
  const min = ws.settings.minStaff[weekday(d)] ?? 0;
  return (
    <div className="md:hidden">
      <div className="mb-3 grid grid-cols-7 gap-1">
        {days.map((x, i) => (
          <button key={x} onClick={() => setSel(i)} className={`rounded-xl py-2 text-center ${i === sel ? "bg-ink-900 text-white" : "bg-white text-slate-600"}`}>
            <div className="text-[10px] uppercase">{WEEKDAY_SHORT[weekday(x)]}</div>
            <div className="tabular text-sm font-semibold">{x.slice(8)}</div>
          </button>
        ))}
      </div>
      <Card className="divide-y divide-line">
        <div className={`px-4 py-2.5 text-xs font-medium ${count < min ? "text-bad-600" : "text-ok-600"}`}>{count} escalado(s) · mínimo {min}</div>
        {employees.map((e) => {
          const c = schedule.assignments[e.id]?.[d];
          return (
            <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar name={e.name} size={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink-900">{e.name}</div>
                <div className="truncate text-[11px] text-slate-500">{e.role}</div>
              </div>
              <div className="w-28">
                <CellChip cell={c} onClick={() => c?.status !== "fechado" && onEdit(e, d)} />
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function Legend() {
  const items = [
    ["bg-sky-50", "Horário fixo"],
    ["bg-brand-50", "Abertura"],
    ["bg-[#eef0ff]", "Intermediário"],
    ["bg-ink-900", "Fechamento / rodízio fim do dia"],
    ["bg-teal-50", "Turno do sábado"],
    ["bg-[#7e22ce]", "Plantão de feriado"],
    ["bg-[#f3e8ff]", "Feriado (não escalado)"],
    ["bg-ok-50", "Folga (DSR)"],
    ["bg-warn-50", "Férias / ausência"],
  ];
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate-500">
      {items.map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${c}`} />{l}</span>)}
      <span className="flex items-center gap-1.5"><Lock size={11} /> Ajuste manual</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-gold-100" /> Domingo</span>
    </div>
  );
}

function CellEditor({ employee, date, cell, onClose, onSet }: { employee: Employee; date: string; cell?: Cell; onClose: () => void; onSet: (c: Cell | null) => void }) {
  const { ws } = useStore();
  const hours = Math.min(employee.dailyHours, ws.settings.dailyLimit);
  const special: { id: "fixo" | "rodizio" | "feriado" | "dia"; label: string; start: string; end: string }[] = [];
  if (hasFixedHours(employee)) special.push({ id: "fixo", label: "Horário fixo", start: employee.fixedStart!, end: employee.fixedEnd! });
  if (ws.settings.lateShiftStart && ws.settings.lateShiftEnd) special.push({ id: "rodizio", label: "Rodízio fim do dia", start: ws.settings.lateShiftStart, end: ws.settings.lateShiftEnd });
  const isHoliday = ws.settings.holidays.some((h) => h.date === date);
  const dayShifts = isHoliday ? ws.settings.holidayShifts : (ws.settings.dayHours?.[weekday(date)]?.shifts ?? []);
  special.unshift(...dayShifts.map((t) => ({ id: isHoliday ? ("feriado" as const) : ("dia" as const), label: isHoliday ? "Plantão de feriado" : "Turno do dia", start: t.start, end: t.end })));
  return (
    <Modal open onClose={onClose} title={`${employee.name.split(" ")[0]} · ${WEEKDAY_SHORT[weekday(date)]} ${brShort(date)}`}>
      <div className="space-y-2">
        {cell?.status === "ausencia" && <p className="mb-2 rounded-xl bg-warn-50 px-3 py-2 text-xs text-warn-600">Dia de ausência cadastrada. Escalar aqui gera alerta.</p>}
        {special.map((s) => {
          const h = windowHours(s.start, s.end);
          return (
            <button key={`${s.id}-${s.start}-${s.end}`} onClick={() => onSet({ status: "trabalho", shift: s.id, start: s.start, end: s.end, hours: h, locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition hover:border-ink-900 ${cell?.status === "trabalho" && cell.start === s.start && cell.end === s.end ? "border-ink-900 bg-slate-50" : "border-line"}`}>
              <span className="font-medium text-ink-900">{s.label}</span>
              <span className="tabular text-slate-500">{s.start}–{s.end} · {hoursLabel(h)}</span>
            </button>
          );
        })}
        {ws.settings.shifts.map((s) => (
          <button key={s.id} onClick={() => onSet({ status: "trabalho", shift: s.id, start: s.start, end: endTime(s.start, hours), hours, locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition hover:border-ink-900 ${cell?.shift === s.id && cell.status === "trabalho" ? "border-ink-900 bg-slate-50" : "border-line"}`}>
            <span className="font-medium text-ink-900">{s.label}</span>
            <span className="tabular text-slate-500">{s.start}–{endTime(s.start, hours)} · {hoursLabel(hours)}</span>
          </button>
        ))}
        <button onClick={() => onSet({ status: "folga", locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition hover:border-ok-600 ${cell?.status === "folga" ? "border-ok-600 bg-ok-50" : "border-line"}`}>
          <span className="font-medium text-ok-600">Folga</span>
          <span className="text-xs text-slate-500">descanso semanal remunerado</span>
        </button>
        {ws.settings.holidays.some((h) => h.date === date) && (
          <button onClick={() => onSet({ status: "feriado", locked: true })} className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition hover:border-[#7e22ce] ${cell?.status === "feriado" ? "border-[#7e22ce] bg-[#f3e8ff]" : "border-line"}`}>
            <span className="font-medium text-[#7e22ce]">Feriado</span>
            <span className="text-xs text-slate-500">não trabalha no feriado</span>
          </button>
        )}
        {cell?.locked && (
          <Button variant="ghost" className="w-full" icon={<Unlock size={15} />} onClick={() => onSet(null)}>Destravar (o gerador pode mudar)</Button>
        )}
      </div>
    </Modal>
  );
}
