import { addDays, mondayOf, parse, range, toMinutes, weekday } from "./dates";
import { allHolidays } from "./holidays";
import { absenceOn } from "./rules";
import type { Employee, Holiday, Settings, TimeWindow } from "./types";

/**
 * Rodízios do setor:
 *  - Fim do dia: quem tem `rotatesLate` cobre a faixa de fechamento (ex.: 14–20h) uma semana por vez,
 *    em ordem fixa e contínua entre os meses. Com 5 pessoas no rodízio, cada uma cobre cerca de 1 semana por mês.
 *  - Feriados: uma pessoa por turno de feriado (`holidayShifts`, ex.: 8–14h e 12–18h); vão primeiro as que não trabalharam no feriado anterior
 *    e as que trabalharam menos feriados.
 * Os dois cálculos dependem só das datas e do cadastro, então meses gerados separadamente continuam o rodízio.
 */

const EPOCH_MONDAY = "2024-01-01"; // segunda-feira de referência para numerar as semanas

export function weekIndex(date: string): number {
  const ms = parse(mondayOf(date)).getTime() - parse(EPOCH_MONDAY).getTime();
  return Math.round(ms / (7 * 86400000));
}

/** Horas entre início e fim (HH:MM), atravessando a meia-noite se preciso */
export function windowHours(start: string, end: string): number {
  let d = toMinutes(end) - toMinutes(start);
  if (d <= 0) d += 1440;
  return d / 60;
}

export function hasFixedHours(e: Employee): boolean {
  return !!(e.fixedStart && e.fixedEnd);
}

/** Quem cobre o fim do dia na semana que começa em `weekStart`. */
export function lateCoverFor(employees: Employee[], settings: Settings, weekStart: string, busy?: Set<string>): Employee | null {
  const pool = employees.filter((e) => e.active && e.rotatesLate);
  if (!pool.length) return null;
  const workdays = range(mondayOf(weekStart), 7).filter((d) => settings.openDays.includes(weekday(d)));
  const idx = weekIndex(weekStart);
  // se a pessoa da vez estiver ausente na semana, ou escalada no sábado (teria de folgar num dia útil
  // e deixaria o fim do dia descoberto), passa para a próxima da fila
  for (const skipBusy of [true, false]) {
    for (let k = 0; k < pool.length; k++) {
      const e = pool[(((idx + k) % pool.length) + pool.length) % pool.length];
      if (workdays.some((d) => absenceOn(e, d))) continue;
      if (skipBusy && busy?.has(e.id)) continue;
      return e;
    }
  }
  return null;
}

export interface HolidayAssignment {
  holiday: Holiday;
  workers: string[]; // ids
}

/** Escala de todos os feriados cadastrados (em ordem), aplicando o revezamento. */
export function holidayRoster(employees: Employee[], settings: Settings): HolidayAssignment[] {
  const holidays = allHolidays(settings)
    .filter((h) => settings.openDays.includes(weekday(h.date)))
    .sort((a, b) => a.date.localeCompare(b.date));
  const pool = employees.filter((e) => e.active && e.worksHolidays !== false);
  const count: Record<string, number> = {};
  const last: Record<string, string> = {};
  let previous = new Set<string>();
  const out: HolidayAssignment[] = [];

  holidays.forEach((h, n) => {
    const free = pool.filter((e) => !absenceOn(e, h.date));
    // quem cobre o fim do dia nessa semana fica por último (num sábado, trabalhar o feriado tiraria a pessoa de um dia útil)
    const late = lateCoverFor(employees, settings, h.date)?.id;
    const ranked = [...free].sort((a, b) => {
      const pa = previous.has(a.id) ? 1 : 0;
      const pb = previous.has(b.id) ? 1 : 0;
      if (pa !== pb) return pa - pb;
      const ra = a.id === late ? 1 : 0;
      const rb = b.id === late ? 1 : 0;
      if (ra !== rb) return ra - rb;
      const ca = count[a.id] ?? 0;
      const cb = count[b.id] ?? 0;
      if (ca !== cb) return ca - cb;
      const la = last[a.id] ?? "";
      const lb = last[b.id] ?? "";
      if (la !== lb) return la.localeCompare(lb);
      // desempate rotativo pela ordem do cadastro
      const ia = (pool.indexOf(a) - n + pool.length * 100) % pool.length;
      const ib = (pool.indexOf(b) - n + pool.length * 100) % pool.length;
      return ia - ib;
    });
    // quem começa mais cedo no dia a dia fica com o turno mais cedo do feriado
    const workers = ranked
      .slice(0, settings.holidayShifts.length)
      .sort((a, b) => (a.fixedStart ?? "99").localeCompare(b.fixedStart ?? "99"))
      .map((e) => e.id);
    for (const id of workers) {
      count[id] = (count[id] ?? 0) + 1;
      last[id] = h.date;
    }
    previous = new Set(workers);
    out.push({ holiday: h, workers });
  });
  return out;
}

export interface DayShiftAssignment {
  date: string;
  /** turno de cada pessoa escalada no dia */
  workers: Map<string, TimeWindow>;
  /** quem foi escalado mesmo tendo trabalhado no mesmo dia da semana anterior (faltou gente) */
  repeated: string[];
}

const ROSTER_EPOCH = "2024-01-01";

/**
 * Escala dos dias com turnos próprios (ex.: sábado com 4 pessoas: 8–14, 9–15, 11–17 e 12–18).
 *  - Cada turno recebe uma pessoa; turnos com `eligible` só aceitam as pessoas listadas.
 *  - Com `alternate`, quem trabalhou no dia da semana anterior folga nesta (equipes alternadas).
 *  - Prefere quem tem o horário normal mais próximo do turno e quem trabalhou menos vezes nesse dia.
 *  - O rodízio do fim do dia (lateCoverFor) pula quem está escalado no sábado da mesma semana.
 * O cálculo vai de uma data fixa até `until`, então meses gerados separadamente continuam o revezamento.
 * Em feriados o dia segue o revezamento de feriados; quem trabalhou o feriado conta como "trabalhou".
 */
export function dayShiftRoster(employees: Employee[], settings: Settings, wd: number, until: string): DayShiftAssignment[] {
  const conf = settings.dayHours?.[wd];
  const shifts = conf?.shifts ?? [];
  if (!shifts.length || !settings.openDays.includes(wd as never)) return [];
  const active = employees.filter((e) => e.active);
  const holidays = new Map(holidayRoster(employees, settings).map((h) => [h.holiday.date, h.workers]));
  const isHoliday = new Set(allHolidays(settings).map((h) => h.date));
  // índice do turno: os mais restritos primeiro
  const order = shifts.map((t, i) => ({ t, i })).sort((a, b) => (a.t.eligible?.length || 99) - (b.t.eligible?.length || 99));
  const restricted = new Set(shifts.flatMap((t) => t.eligible ?? []));
  const count: Record<string, number> = {};
  let prev = new Set<string>();
  const out: DayShiftAssignment[] = [];

  let d = ROSTER_EPOCH;
  while (weekday(d) !== wd) d = addDays(d, 1);
  for (let n = 0; d <= until; d = addDays(d, 7), n++) {
    if (isHoliday.has(d)) {
      prev = new Set(holidays.get(d) ?? []);
      continue;
    }
    const free = active.filter((e) => !absenceOn(e, d));
    const taken = new Set<string>();
    const workers = new Map<string, TimeWindow>();
    const repeated: string[] = [];
    for (const { t } of order) {
      const pick = (allowPrev: boolean) =>
        free
          .filter((e) => !taken.has(e.id) && (!t.eligible?.length || t.eligible.includes(e.id)) && (allowPrev || !conf?.alternate || !prev.has(e.id)))
          .map((e) => {
            const start = e.fixedStart ? toMinutes(e.fixedStart) : toMinutes(settings.openTime);
            let cost = Math.abs(start - toMinutes(t.start)) + 45 * (count[e.id] ?? 0);
            // não gastar num turno livre quem é necessário num turno restrito
            if (!t.eligible?.length && restricted.has(e.id)) cost += 600;
            cost += ((active.indexOf(e) + n) % active.length) / 100; // desempate rotativo
            return { e, cost };
          })
          .sort((a, b) => a.cost - b.cost)[0]?.e;
      const e = pick(false) ?? pick(true);
      if (!e) continue;
      if (conf?.alternate && prev.has(e.id)) repeated.push(e.id);
      taken.add(e.id);
      workers.set(e.id, { start: t.start, end: t.end });
      count[e.id] = (count[e.id] ?? 0) + 1;
    }
    prev = new Set(workers.keys());
    out.push({ date: d, workers, repeated });
  }
  return out;
}

/** Semanas (segunda a domingo) que cobrem o mês `YYYY-MM` inteiro. */
export function monthSpan(month: string): { startDate: string; weeks: number; first: string; last: string } {
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = `${month}-${String(lastDay).padStart(2, "0")}`;
  const startDate = mondayOf(first);
  const days = Math.round((parse(last).getTime() - parse(startDate).getTime()) / 86400000) + 1;
  return { startDate, weeks: Math.ceil(days / 7), first, last };
}
