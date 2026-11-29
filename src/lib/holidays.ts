import { addDays } from "./dates";
import type { Holiday, HolidayRegion, Settings } from "./types";

/**
 * Calendário de feriados automático. O app calcula sozinho os feriados de todos os anos:
 *  - nacionais (Lei 662/1949 e alterações, com a Sexta-feira Santa móvel);
 *  - de Manaus/AM, quando `holidayRegion` = "manaus".
 * O gestor ainda pode acrescentar feriados à mão (`holidays`) ou ignorar um automático (`skippedHolidays`).
 */

export const REGIONS: { value: HolidayRegion; label: string }[] = [
  { value: "manaus", label: "Nacionais + Manaus (AM)" },
  { value: "nacional", label: "Só nacionais" },
  { value: "nenhum", label: "Nenhum automático" },
];

// faixa de anos calculada (fixa, para o revezamento de feriados ser sempre o mesmo entre meses)
const FIRST_YEAR = 2026;
const LAST_YEAR = 2040;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher) */
export function easter(year: number): string {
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

/** Feriados nacionais. */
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
  ];
}

/** Feriados locais de Manaus/AM (Lei Orgânica de Manaus, art. 437, e leis municipais; Lei estadual 101/1991). */
export function manausHolidays(year: number): Holiday[] {
  const y = String(year);
  return [
    { date: `${y}-09-05`, name: "Elevação do Amazonas a Província" },
    { date: `${y}-10-24`, name: "Aniversário de Manaus" },
  ];
}

export function autoHolidays(region: HolidayRegion, year: number): Holiday[] {
  if (region === "nenhum") return [];
  return [...nationalHolidays(year), ...(region === "manaus" ? manausHolidays(year) : [])];
}

export interface CalendarHoliday extends Holiday {
  auto: boolean;
}

const cache = new WeakMap<Settings, CalendarHoliday[]>();

/** Todos os feriados em vigor (automáticos + cadastrados à mão − ignorados), em ordem de data. */
export function allHolidays(settings: Settings): CalendarHoliday[] {
  const hit = cache.get(settings);
  if (hit) return hit;
  const skipped = new Set(settings.skippedHolidays ?? []);
  const byDate = new Map<string, CalendarHoliday>();
  const region = settings.holidayRegion ?? "manaus";
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) {
    for (const h of autoHolidays(region, y)) if (!skipped.has(h.date)) byDate.set(h.date, { ...h, auto: true });
  }
  for (const h of settings.holidays ?? []) if (!byDate.has(h.date)) byDate.set(h.date, { ...h, auto: false });
  const list = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  cache.set(settings, list);
  return list;
}

export function holidayOn(settings: Settings, date: string): CalendarHoliday | undefined {
  return allHolidays(settings).find((h) => h.date === date);
}
