"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarCheck2, CalendarOff, Coffee, ShieldCheck, Sparkles, Users, Wand2 } from "lucide-react";
import { Avatar, Badge, Button, Card, PageHeader, Stat } from "@/components/ui";
import { addDays, brDate, brShort, hoursLabel, mondayOf, todayLocal, toMinutes, WEEKDAY_LONG, WEEKDAY_SHORT, weekday } from "@/lib/dates";
import { demoEmployees } from "@/lib/defaults";
import { generateSchedule } from "@/lib/generator";
import { LEGAL, scheduleDays } from "@/lib/rules";
import { useStore } from "@/lib/store";
import { useActiveSchedule } from "@/lib/useSchedule";

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relógio só no cliente
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function Painel() {
  const { ws, update, ready } = useStore();
  const { schedule, violations, score } = useActiveSchedule();
  const now = useNow();
  const today = todayLocal();
  const employees = ws.employees.filter((e) => e.active);

  const inSchedule = schedule && scheduleDays(schedule).includes(today);
  const focusDay = inSchedule ? today : schedule?.startDate ?? today;
  const weekStart = mondayOf(focusDay);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const dayInfo = useMemo(() => {
    const rows = employees.map((e) => ({ e, c: schedule?.assignments[e.id]?.[focusDay] }));
    return {
      working: rows.filter((r) => r.c?.status === "trabalho").sort((a, b) => (a.c!.start ?? "").localeCompare(b.c!.start ?? "")),
      off: rows.filter((r) => r.c?.status === "folga" || r.c?.status === "feriado"),
      away: rows.filter((r) => r.c?.status === "ausencia"),
    };
  }, [employees, schedule, focusDay]);

  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : -1;
  const onShiftNow = inSchedule ? dayInfo.working.filter((r) => nowMin >= toMinutes(r.c!.start!) && nowMin < toMinutes(r.c!.end!)) : [];

  const upcoming = employees
    .flatMap((e) => e.absences.map((a) => ({ e, a })))
    .filter(({ a }) => a.end >= today && a.start <= addDays(today, 45))
    .sort((x, y) => x.a.start.localeCompare(y.a.start))
    .slice(0, 6);

  const errors = violations.filter((v) => v.severity === "erro");

  if (!ready) return null;

  if (employees.length === 0)
    return (
      <>
        <PageHeader eyebrow={ws.settings.storeName} title="Bem-vinda ao Escala Certa" subtitle="Monte a escala 5x2 do seu time em minutos, já de acordo com a nova regra que acaba com a 6x1." />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { n: "1", t: "Cadastre o time", d: "Nome, função, 6h ou 8h por dia, folgas preferidas e férias." },
            { n: "2", t: "Gere a escala", d: "Um toque distribui as 2 folgas semanais, domingos e turnos." },
            { n: "3", t: "Compartilhe", d: "Excel, PDF, WhatsApp ou e-mail para o time e o RH." },
          ].map((s) => (
            <Card key={s.n} className="p-5">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-ink-900 text-sm font-semibold text-gold-500">{s.n}</div>
              <div className="mt-3 font-semibold text-ink-900">{s.t}</div>
              <div className="mt-1 text-sm text-slate-500">{s.d}</div>
            </Card>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/equipe"><Button icon={<Users size={16} />}>Cadastrar equipe</Button></Link>
          <Button
            variant="secondary"
            icon={<Sparkles size={16} />}
            onClick={() =>
              update((w) => {
                const emps = demoEmployees();
                const start = mondayOf(todayLocal() < LEGAL.phase1Start ? LEGAL.phase1Start : todayLocal());
                const s = generateSchedule(emps, w.settings, { startDate: start, weeks: 4 });
                return { ...w, settings: { ...w.settings, storeName: "Loja exemplo" }, employees: emps, schedules: [s], activeScheduleId: s.id };
              })
            }
          >
            Ver com dados de exemplo
          </Button>
        </div>
      </>
    );

  return (
    <>
      <PageHeader
        eyebrow={ws.settings.storeName}
        title={inSchedule ? `Hoje, ${WEEKDAY_LONG[weekday(today)].toLowerCase()} ${brDate(today)}` : "Painel da equipe"}
        subtitle={
          inSchedule ? (
            <span className="inline-flex items-center gap-2">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
              Painel ao vivo · {onShiftNow.length} pessoa(s) em turno agora
            </span>
          ) : schedule ? `A escala ativa começa em ${brDate(schedule.startDate)}. Mostrando o primeiro dia.` : "Gere a primeira escala para ver o painel."
        }
        actions={<Link href="/escala"><Button variant="gold" icon={<Wand2 size={16} />}>{schedule ? "Abrir escala" : "Gerar escala"}</Button></Link>}
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <Stat label="Equipe ativa" value={employees.length} hint={`${employees.filter((e) => e.dailyHours <= 6).length} em jornada de 6h`} icon={<Users size={17} />} />
        <Stat label={inSchedule ? "Trabalhando hoje" : `Escalados em ${brShort(focusDay)}`} value={dayInfo.working.length} hint={`mínimo ${ws.settings.minStaff[weekday(focusDay)] ?? 0} · ${dayInfo.off.length} de folga`} icon={<CalendarCheck2 size={17} />} tone={dayInfo.working.length < (ws.settings.minStaff[weekday(focusDay)] ?? 0) ? "warn" : "ok"} />
        <Stat label="Ausentes" value={dayInfo.away.length} hint="férias, atestado ou licença" icon={<CalendarOff size={17} />} tone={dayInfo.away.length ? "warn" : "neutral"} />
        <Stat label="Conformidade 5x2" value={schedule ? `${score}%` : "—"} hint={schedule ? (errors.length ? `${errors.length} problema(s) para corrigir` : "sem problemas legais") : "sem escala"} icon={<ShieldCheck size={17} />} tone={!schedule ? "neutral" : score >= 90 ? "ok" : score >= 70 ? "warn" : "bad"} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="label">Quem trabalha {inSchedule ? "hoje" : brShort(focusDay)}</div>
              <div className="text-xs text-slate-400">ordenado pelo horário de entrada</div>
            </div>
            <Link href="/escala" className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">Ver semana <ArrowRight size={13} /></Link>
          </div>
          {dayInfo.working.length === 0 ? (
            <p className="text-sm text-slate-500">Ninguém escalado neste dia.</p>
          ) : (
            <div className="space-y-2">
              {dayInfo.working.map(({ e, c }) => {
                const s = toMinutes(c!.start!), en = toMinutes(c!.end!);
                const live = inSchedule && nowMin >= s && nowMin < en;
                const open = toMinutes(ws.settings.openTime), close = Math.max(toMinutes(ws.settings.closeTime), en);
                const left = ((s - open) / (close - open)) * 100, width = ((en - s) / (close - open)) * 100;
                return (
                  <div key={e.id} className="flex items-center gap-3">
                    <Avatar name={e.name} size={32} />
                    <div className="w-36 min-w-0 shrink-0">
                      <div className="truncate text-sm font-medium text-ink-900">{e.name}</div>
                      <div className="text-[11px] text-slate-500">{e.role}</div>
                    </div>
                    <div className="relative h-7 flex-1 rounded-lg bg-slate-50">
                      <div className={`absolute inset-y-1 flex items-center rounded-md px-2 text-[10px] font-semibold ${live ? "bg-ink-900 text-white" : "bg-brand-50 text-brand-600"}`} style={{ left: `${Math.max(0, left)}%`, width: `${Math.min(100, width)}%` }}>
                        <span className="tabular truncate">{c!.start}–{c!.end}</span>
                      </div>
                    </div>
                    {live && <Badge tone="ok">agora</Badge>}
                  </div>
                );
              })}
            </div>
          )}
          {(dayInfo.off.length > 0 || dayInfo.away.length > 0) && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {dayInfo.off.map(({ e }) => <Badge key={e.id} tone="ok"><Coffee size={11} /> {e.name.split(" ")[0]} folga</Badge>)}
              {dayInfo.away.map(({ e, c }) => <Badge key={e.id} tone="warn">{e.name.split(" ")[0]} · {c?.absenceType === "ferias" ? "férias" : "ausente"}</Badge>)}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="label mb-4">Cobertura da semana</div>
            <div className="flex h-40 gap-2">
              {weekDays.map((d) => {
                const wd = weekday(d);
                const count = employees.filter((e) => schedule?.assignments[e.id]?.[d]?.status === "trabalho").length;
                const min = ws.settings.minStaff[wd] ?? 0;
                const max = Math.max(employees.length, 1);
                return (
                  <div key={d} className="flex h-full flex-1 flex-col items-center gap-1.5">
                    <div className="tabular text-[11px] font-semibold text-ink-900">{count}</div>
                    <div className="relative w-full flex-1 rounded-lg bg-slate-50">
                      <div className={`absolute inset-x-0 bottom-0 rounded-lg ${count < min ? "bg-bad-600/80" : d === today ? "bg-ink-900" : "bg-ink-700/70"}`} style={{ height: `${(count / max) * 100}%` }} />
                      <div className="absolute inset-x-0 border-t-2 border-dashed border-gold-500" style={{ bottom: `${(min / max) * 100}%` }} />
                    </div>
                    <div className={`text-[11px] ${d === today ? "font-semibold text-ink-900" : "text-slate-500"}`}>{WEEKDAY_SHORT[wd]}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500"><span className="w-4 border-t-2 border-dashed border-gold-500" /> mínimo de pessoas</div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="label">Atenção</div>
              {errors.length === 0 && schedule && <Badge tone="ok">tudo certo</Badge>}
            </div>
            {!schedule && <p className="text-sm text-slate-500">Sem escala gerada.</p>}
            <div className="space-y-2">
              {violations.slice(0, 4).map((v, i) => (
                <div key={i} className={`flex gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {v.message}
                </div>
              ))}
              {violations.length > 4 && <Link href="/escala" className="block text-xs font-medium text-brand-600">+{violations.length - 4} itens na escala</Link>}
            </div>
          </Card>

          <Card className="p-5">
            <div className="label mb-3">Férias e ausências (próximos 45 dias)</div>
            {upcoming.length === 0 ? <p className="text-sm text-slate-500">Nenhuma ausência programada.</p> : (
              <div className="space-y-2.5">
                {upcoming.map(({ e, a }) => (
                  <div key={a.id} className="flex items-center gap-3 text-sm">
                    <Avatar name={e.name} size={28} />
                    <span className="flex-1 truncate text-ink-900">{e.name}</span>
                    <span className="tabular text-xs text-slate-500">{brShort(a.start)}–{brShort(a.end)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <p className="mt-6 text-[11px] text-slate-400">Jornada contratada considerada: até {hoursLabel(ws.settings.weeklyLimit)} por semana e {hoursLabel(ws.settings.dailyLimit)} por dia.</p>
    </>
  );
}
