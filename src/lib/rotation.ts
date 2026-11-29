import { addDays, mondayOf, parse, range, toMinutes, weekday } from "./dates";
import { absenceOn } from "./rules";
import type { Employee, Holiday, Settings } from "./types";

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
export function lateCoverFor(employees: Employee[], settings: Settings, weekStart: string): Employee | null {
  const pool = employees.filter((e) => e.active && e.rotatesLate);
  if (!pool.length) return null;
  const workdays = range(mondayOf(weekStart), 7).filter((d) => settings.openDays.includes(weekday(d)));
  const idx = weekIndex(weekStart);
  // se a pessoa da vez estiver ausente na semana, passa para a próxima da fila
  for (let k = 0; k < pool.length; k++) {
    const e = pool[(((idx + k) % pool.length) + pool.length) % pool.length];
    if (!workdays.some((d) => absenceOn(e, d))) return e;
  }
  return null;
}

export interface HolidayAssignment {
  holiday: Holiday;
  workers: string[]; // ids
}

/** Escala de todos os feriados cadastrados (em ordem), aplicando o revezamento. */
export function holidayRoster(employees: Employee[], settings: Settings): HolidayAssignment[] {
  const holidays = [...settings.holidays]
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

export function holidayOn(settings: Settings, date: string): Holiday | undefined {
  return settings.holidays.find((h) => h.date === date);
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher) */
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Feriados nacionais (Lei 662/1949 e alterações). Feriados estaduais e municipais são cadastrados à mão. */
export function nationalHolidays(year: number): Holiday[] {
  const y = String(year);
  return [
    { date: `${y}-01-01`, name: "Confraternização Universal" },
    { date: addDays(easter(year), -2), name: "Sexta-feira Santa" },
    { date: `${y}-04-21`, name: "Tiradentes" },
    { date: `${y}-05-01`, name: "Dia do Trabalho" },
    { date: `${y}-09-07`, name: "Independência" },
    { date: `${y}-10-12`, name: "Nossa Senhora Aparecida" },
    { date: `${y}-11-02`, name: "Finados" },
    { date: `${y}-11-15`, name: "Proclamação da República" },
    { date: `${y}-11-20`, name: "Dia Nacional de Zumbi e da Consciência Negra" },
    { date: `${y}-12-25`, name: "Natal" },
  ].sort((a, b) => a.date.localeCompare(b.date));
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
