"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Coffee, Users, Wand2 } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, PageHeader } from "@/components/ui";
import { addDays, brDate, brShort, hoursLabel, mondayOf, todayLocal, toMinutes, WEEKDAY_LONG, WEEKDAY_SHORT, weekday } from "@/lib/dates";
import { scheduleDays } from "@/lib/rules";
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
  const { ws, ready } = useStore();
  const { schedule, violations } = useActiveSchedule();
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
        <PageHeader title="Boas-vindas ao Escala Certa" subtitle="Cadastre o time, gere o mês e ajuste o que precisar. O app cuida das 2 folgas, do rodízio e dos feriados." />
        <ol className="max-w-2xl divide-y divide-line rounded-2xl border border-line bg-white">
          {[
            { t: "Cadastre o time", d: "Use o modelo do setor ou adicione cada pessoa com o horário e as férias." },
            { t: "Gere a escala do mês", d: "O app distribui as folgas, o rodízio do fim do dia, o sábado e os feriados." },
            { t: "Compartilhe", d: "Excel no formato da planilha do setor, PDF ou WhatsApp." },
          ].map((s, i) => (
            <li key={s.t} className="flex gap-4 px-5 py-4">
              <span className="num mt-0.5 text-sm font-bold text-brand-600">{i + 1}</span>
              <span>
                <span className="block font-semibold text-ink-900">{s.t}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-neutral-600">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/equipe"><Button icon={<Users size={16} />}>Cadastrar equipe</Button></Link>
        </div>
      </>
    );

  return (
    <>
      <PageHeader
        title={inSchedule ? `Hoje, ${WEEKDAY_LONG[weekday(today)].toLowerCase()} ${brDate(today)}` : "Painel da equipe"}
        subtitle={
          inSchedule ? (
            <span className="inline-flex items-center gap-2">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok-500 opacity-40" /><span className="relative inline-flex h-2 w-2 rounded-full bg-ok-500" /></span>
              <span><span className="num font-semibold text-ink-900">{onShiftNow.length}</span> {onShiftNow.length === 1 ? "pessoa em turno agora" : "pessoas em turno agora"}</span>
            </span>
          ) : schedule ? `A escala ativa começa em ${brDate(schedule.startDate)}. Mostrando o primeiro dia.` : "Gere a primeira escala para ver o painel."
        }
        actions={<Link href="/escala"><Button icon={<Wand2 size={16} />}>{schedule ? "Abrir escala" : "Gerar escala"}</Button></Link>}
      />

      <Card className="grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x [&>*]:border-line max-md:[&>*:nth-child(-n+2)]:border-b">
        {[
          { label: inSchedule ? "Trabalhando hoje" : `Escalados em ${brShort(focusDay)}`, value: dayInfo.working.length, hint: `mínimo ${ws.settings.minStaff[weekday(focusDay)] ?? 0}`, tone: dayInfo.working.length < (ws.settings.minStaff[weekday(focusDay)] ?? 0) ? "text-bad-600" : "text-ink-900" },
          { label: "De folga", value: dayInfo.off.length, hint: "neste dia", tone: "text-ink-900" },
          { label: "Ausentes", value: dayInfo.away.length, hint: "férias, atestado ou licença", tone: dayInfo.away.length ? "text-warn-600" : "text-ink-900" },
          { label: "Problemas na escala", value: schedule ? errors.length : "—", hint: schedule ? (errors.length ? "corrija antes de publicar" : "dentro da regra") : "sem escala", tone: !schedule ? "text-ink-900" : errors.length ? "text-bad-600" : "text-ok-600" },
        ].map((m) => (
          <div key={m.label} className="px-4 py-3.5 md:px-5 md:py-4">
            <div className="text-[13px] font-medium text-neutral-600">{m.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`num text-[26px] font-bold leading-none tracking-tight ${m.tone}`}>{m.value}</span>
              <span className="truncate text-xs text-neutral-600">{m.hint}</span>
            </div>
          </div>
        ))}
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <CardHeader
            title={`Quem trabalha ${inSchedule ? "hoje" : `em ${brShort(focusDay)}`}`}
            hint="Ordenado pelo horário de entrada"
            action={<Link href="/escala" className="flex items-center gap-1 rounded-md text-[13px] font-semibold text-brand-600 hover:text-brand-700">Ver semana <ArrowRight size={14} /></Link>}
          />
          {(() => {
            const open = toMinutes(ws.settings.openTime), close = toMinutes(ws.settings.closeTime);
            const ticks: number[] = [];
            for (let t = Math.ceil(open / 120) * 120; t <= close; t += 120) ticks.push(t);
            return (
              <div className="mb-1 flex items-center gap-3">
                <div className="w-[44px] shrink-0" /><div className="w-28 shrink-0 md:w-36" />
                <div className="relative h-4 flex-1">
                  {ticks.map((t) => (
                    <span key={t} className="num absolute -translate-x-1/2 text-[10px] text-slate-400" style={{ left: `${((t - open) / (close - open)) * 100}%` }}>{String(t / 60).padStart(2, "0")}h</span>
                  ))}
                </div>
              </div>
            );
          })()}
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
                    <div className="w-28 min-w-0 shrink-0 md:w-36">
                      <div className="truncate text-sm font-medium text-ink-900">{e.name}</div>
                      <div className="truncate text-xs text-neutral-600">{e.role}</div>
                    </div>
                    <div className="relative h-8 flex-1 rounded-lg bg-surface-muted ring-1 ring-inset ring-line">
                      <div className={`absolute inset-y-1 flex items-center rounded-md px-2 text-[11px] font-medium ${live ? "bg-brand-600 text-white" : c!.shift === "rodizio" ? "bg-ink-900 text-white" : c!.shift === "cobertura" ? "bg-brand-100 text-ink-900 ring-1 ring-inset ring-brand-300" : "bg-brand-50 text-brand-700"}`} style={{ left: `${Math.max(0, left)}%`, width: `${Math.min(100, width)}%` }}>
                        <span className="num truncate">{c!.start}–{c!.end}</span>
                      </div>
                      {inSchedule && nowMin >= open && nowMin <= close && <span className="pointer-events-none absolute inset-y-0 w-px bg-bad-500" style={{ left: `${((nowMin - open) / (close - open)) * 100}%` }} aria-hidden />}
                    </div>
                    {live && <Badge tone="ok">agora</Badge>}
                  </div>
                );
              })}
            </div>
          )}
          {(dayInfo.off.length > 0 || dayInfo.away.length > 0) && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {dayInfo.off.map(({ e }) => <Badge key={e.id}><Coffee size={11} /> {e.name.split(" ")[0]} de folga</Badge>)}
              {dayInfo.away.map(({ e, c }) => <Badge key={e.id} tone="warn">{e.name.split(" ")[0]} · {c?.absenceType === "ferias" ? "férias" : "ausente"}</Badge>)}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <CardHeader title="Cobertura da semana" hint="Pessoas escaladas por dia" />
            <div className="flex h-40 gap-2">
              {weekDays.map((d) => {
                const wd = weekday(d);
                const count = employees.filter((e) => schedule?.assignments[e.id]?.[d]?.status === "trabalho").length;
                const min = ws.settings.minStaff[wd] ?? 0;
                const max = Math.max(employees.length, 1);
                return (
                  <div key={d} className="flex h-full flex-1 flex-col items-center gap-1.5">
                    <div className={`num text-xs font-semibold ${count < min ? "text-bad-600" : "text-ink-900"}`}>{count}</div>
                    <div className="relative w-full flex-1 overflow-hidden rounded-md bg-surface-muted">
                      <div className={`absolute inset-x-0 bottom-0 rounded-t-md ${count < min ? "bg-bad-600" : d === today ? "bg-brand-600" : "bg-ink-700"}`} style={{ height: `${(count / max) * 100}%` }} />
                      {min > 0 && <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-brand-500" style={{ bottom: `${(min / max) * 100}%` }} />}
                    </div>
                    <div className={`text-xs ${d === today ? "font-semibold text-brand-600" : "text-neutral-600"}`}>{WEEKDAY_SHORT[wd]}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-neutral-600"><span className="w-4 border-t-2 border-dashed border-brand-500" /> Mínimo de pessoas</div>
          </Card>

          <Card className="p-5">
            <CardHeader title="Alertas da escala" action={errors.length === 0 && schedule ? <Badge tone="ok">Dentro da regra</Badge> : undefined} />
            {!schedule && <p className="text-sm text-neutral-600">Gere uma escala para ver os alertas.</p>}
            {schedule && violations.length === 0 && (
              <div className="flex items-center gap-3 rounded-xl bg-ok-50 px-3.5 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ok-500 text-white"><Check size={17} strokeWidth={3} /></span>
              <span className="text-sm leading-snug"><b className="block font-bold text-ink-900">Tudo certo!</b><span className="text-neutral-600">Sua escala está atualizada e dentro da regra.</span></span>
              </div>
            )}
            <div className="space-y-2">
              {violations.slice(0, 4).map((v, i) => (
                <div key={i} className={`flex gap-2 rounded-lg px-3 py-2 text-[13px] leading-relaxed ${v.severity === "erro" ? "bg-bad-50 text-bad-600" : "bg-warn-50 text-warn-600"}`}>
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {v.message}
                </div>
              ))}
              {violations.length > 4 && <Link href="/escala" className="block pt-1 text-[13px] font-semibold text-brand-600 hover:text-brand-700">Ver mais {violations.length - 4} alerta(s) na escala</Link>}
            </div>
          </Card>

          <Card className="p-5">
            <CardHeader title="Férias e ausências" hint="Próximos 45 dias" />
            {upcoming.length === 0 ? <p className="text-sm text-neutral-600">Nenhuma ausência programada.</p> : (
              <div className="space-y-2.5">
                {upcoming.map(({ e, a }) => (
                  <div key={a.id} className="flex items-center gap-3 text-sm">
                    <Avatar name={e.name} size={28} />
                    <span className="flex-1 truncate text-ink-900">{e.name}</span>
                    <span className="num text-xs text-neutral-600">{brShort(a.start)}–{brShort(a.end)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <p className="mt-8 text-xs text-neutral-600">Jornada contratada considerada: até {hoursLabel(ws.settings.weeklyLimit)} por semana e {hoursLabel(ws.settings.dailyLimit)} por dia.</p>
    </>
  );
}
