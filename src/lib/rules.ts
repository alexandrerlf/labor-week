import { addDays, brDate, fromMinutes, inRange, range, toMinutes, weekday } from "./dates";
import { allHolidays } from "./holidays";
import type { Absence, Cell, Employee, Schedule, Settings, Violation } from "./types";

/**
 * Regras da escala 5x2 (EC 141/2026 + decreto regulamentador de nov/2026) e da CLT
 * que o gerador e o validador aplicam. Os textos aparecem na tela "Regras 5x2".
 */
export const LEGAL = {
  phase1Start: "2026-12-16", // 42h semanais + 2 folgas
  phase2Start: "2027-12-16", // 40h semanais
  weeklyPhase1: 42,
  weeklyPhase2: 40,
  dailyBase: 8,
  dailyTransition: 8.4, // 8h24, só até 15/12/2027 e conforme acordo/liminar
  maxConsecutiveWorkDays: 6, // OJ 410 SDI-1 TST: folga até o 7º dia
  minInterShiftHours: 11, // CLT art. 66
};

export function weeklyLimitFor(date: string): number {
  return date >= LEGAL.phase2Start ? LEGAL.weeklyPhase2 : LEGAL.weeklyPhase1;
}

/** Intervalo intrajornada (CLT art. 71): >6h → 1h; >4h → 15 min */
export function breakMinutes(hours: number): number {
  if (hours > 6) return 60;
  if (hours > 4) return 15;
  return 0;
}

export function endTime(start: string, hours: number): string {
  return fromMinutes(toMinutes(start) + Math.round(hours * 60) + breakMinutes(hours));
}

/** Horário de funcionamento do dia (considera o horário especial do dia da semana, ex.: sábado) */
export function dayWindow(settings: Settings, date: string): { open: string; close: string } {
  const special = settings.dayHours?.[weekday(date)];
  return special ? { open: special.start, close: special.end } : { open: settings.openTime, close: settings.closeTime };
}

/** Encaixa uma faixa no horário do dia mantendo a duração (ex.: 13–19h num sábado que fecha às 18h vira 12–18h) */
export function fitWindow(start: string, end: string, open: string, close: string): { start: string; end: string } {
  const o = toMinutes(open);
  const c = toMinutes(close);
  let a = toMinutes(start);
  let b = toMinutes(end);
  if (b <= a) b += 1440;
  const len = b - a;
  if (c <= o) return { start, end };
  if (b > c) { b = c; a = Math.max(o, c - len); }
  if (a < o) { a = o; b = Math.min(c, o + len); }
  return { start: fromMinutes(a), end: fromMinutes(b) };
}

export function absenceOn(emp: Employee, date: string): Absence | undefined {
  return emp.absences.find((a) => inRange(date, a.start, a.end));
}

export function isWork(c?: Cell): boolean {
  return c?.status === "trabalho";
}

export function scheduleDays(s: Schedule): string[] {
  return range(s.startDate, s.weeks * 7);
}

export function cellHours(c?: Cell): number {
  return isWork(c) ? (c!.hours ?? 0) : 0;
}

/** Valida a escala inteira. Retorna violações ordenadas por gravidade. */
export function validate(s: Schedule, employees: Employee[], settings: Settings): Violation[] {
  const out: Violation[] = [];
  const days = scheduleDays(s);
  const active = employees.filter((e) => e.active);
  const dailyLimit = settings.dailyLimit;

  const holidays = new Map(allHolidays(settings).map((h) => [h.date, h.name]));

  for (const e of active) {
    const row = s.assignments[e.id] ?? {};
    let streak = 0;
    let sundayStreak = 0;
    let prevEnd: number | null = null; // minutos absolutos do fim do último dia trabalhado

    days.forEach((d, i) => {
      const c = row[d];
      const work = isWork(c);
      const abs = absenceOn(e, d);
      if (work && abs) {
        out.push({ severity: "erro", code: "trabalho_em_ausencia", employeeId: e.id, date: d,
          message: `${e.name} está escalado(a) em ${brDate(d)}, mas está de ${abs.type.replace("_", " ")}.` });
      }
      if (work && (c!.hours ?? 0) > dailyLimit + 1e-6) {
        out.push({ severity: "erro", code: "jornada_diaria", employeeId: e.id, date: d,
          message: `${e.name}: jornada de ${c!.hours}h em ${brDate(d)} passa do limite diário de ${dailyLimit}h.` });
      }
      // dias seguidos
      if (work) {
        streak++;
        if (streak === LEGAL.maxConsecutiveWorkDays + 1) {
          out.push({ severity: "erro", code: "dias_seguidos", employeeId: e.id, date: d,
            message: `${e.name} trabalha 7 dias seguidos até ${brDate(d)}. A folga deve vir até o 7º dia (OJ 410 do TST).` });
        }
      } else streak = 0;
      // interjornada
      if (work && c!.start) {
        const startAbs = i * 1440 + toMinutes(c!.start);
        if (prevEnd !== null && startAbs - prevEnd < LEGAL.minInterShiftHours * 60) {
          out.push({ severity: "erro", code: "interjornada", employeeId: e.id, date: d,
            message: `${e.name}: menos de 11h de descanso antes do turno de ${brDate(d)} (CLT art. 66).` });
        }
        let endAbs = i * 1440 + toMinutes(c!.end ?? endTime(c!.start, c!.hours ?? 0));
        if (endAbs < startAbs) endAbs += 1440;
        prevEnd = endAbs;
      }
      // domingos
      if (weekday(d) === 0 && settings.openDays.includes(0)) {
        if (work) {
          sundayStreak++;
          const female = e.gender === "F" && settings.womenFortnightlySunday;
          if (female && sundayStreak === 2) {
            out.push({ severity: "erro", code: "domingo_mulher", employeeId: e.id, date: d,
              message: `${e.name} trabalha dois domingos seguidos (${brDate(d)}). Para mulheres, o revezamento de domingos é quinzenal (CLT art. 386).` });
          } else if (sundayStreak === settings.sundayEveryWeeks) {
            out.push({ severity: "erro", code: "domingo_comercio", employeeId: e.id, date: d,
              message: `${e.name} está sem folga no domingo há ${settings.sundayEveryWeeks} semanas (até ${brDate(d)}). No comércio, a folga deve cair no domingo ao menos 1x a cada 3 semanas (Lei 10.101/2000, art. 6º).` });
          }
        } else sundayStreak = 0;
      }
    });

    // dias com equipes alternadas (ex.: sábado): quem trabalhou num folga no seguinte
    days.forEach((d, i) => {
      const conf = settings.dayHours?.[weekday(d)];
      // em feriados vale o revezamento de feriados (só 2 pessoas), não o das equipes
      if (!conf?.alternate || i < 7 || !settings.openDays.includes(weekday(d)) || holidays.has(d) || holidays.has(days[i - 7])) return;
      if (isWork(row[d]) && isWork(row[days[i - 7]])) {
        out.push({ severity: "alerta", code: "dia_alternado", employeeId: e.id, date: d,
          message: `${e.name} trabalha dois ${WEEKDAY_PLURAL[weekday(d)]} seguidos (${brDate(days[i - 7])} e ${brDate(d)}). Quem trabalha num ${WEEKDAY_SINGULAR[weekday(d)]} folga no seguinte.` });
      }
    });

    // folga da semana só nos dias permitidos (ex.: de terça a sexta)
    const allowedOff = settings.allowedOffDays?.length ? settings.allowedOffDays : null;
    if (allowedOff) {
      days.forEach((d) => {
        const wd = weekday(d);
        if (row[d]?.status !== "folga" || allowedOff.includes(wd) || wd === 0 || holidays.has(d)) return;
        if (settings.dayHours?.[wd]?.shifts?.length) return; // dia com escala própria (ex.: sábado): folgar é normal
        out.push({ severity: "alerta", code: "folga_dia", employeeId: e.id, date: d,
          message: `${e.name} folga em ${WEEKDAY_SINGULAR[wd]}, ${brDate(d)}. A folga da semana deve cair ${daysLabel(allowedOff)}.` });
      });
    }

    // quem está no rodízio do fim do dia tem o horário normal coberto por outra pessoa (ex.: Thais 14–20 → Isaac 13–19)
    const buddy = e.lateCoveredBy ? active.find((x) => x.id === e.lateCoveredBy) : undefined;
    if (buddy && e.fixedStart && e.fixedEnd) {
      for (let w = 0; w < s.weeks; w++) {
        const wdays = range(addDays(s.startDate, w * 7), 7);
        if (!wdays.some((d) => row[d]?.shift === "rodizio")) continue;
        const brow = s.assignments[buddy.id] ?? {};
        const wrong = wdays.find((d) => {
          const c = brow[d];
          return isWork(c) && !holidays.has(d) && !settings.dayHours?.[weekday(d)]?.shifts?.length && (c!.start !== e.fixedStart || c!.end !== e.fixedEnd);
        });
        if (wrong) {
          out.push({ severity: "alerta", code: "cobertura_vinculada", employeeId: buddy.id, date: wrong,
            message: `Na semana de ${brDate(wdays[0])}, ${e.name} está no rodízio do fim do dia: ${buddy.name} deve fazer ${e.fixedStart}–${e.fixedEnd} (está ${brow[wrong]!.start}–${brow[wrong]!.end} em ${brDate(wrong)}).` });
        }
      }
    }

    // por semana
    for (let w = 0; w < s.weeks; w++) {
      const wd = range(addDays(s.startDate, w * 7), 7);
      const workDays = wd.filter((d) => isWork(row[d])).length;
      const rest = 7 - workDays;
      const hours = wd.reduce((sum, d) => sum + cellHours(row[d]), 0);
      const limit = Math.min(settings.weeklyLimit, weeklyLimitFor(wd[0]));
      const label = `semana de ${brDate(wd[0])}`;
      if (workDays > 5) {
        out.push({ severity: "erro", code: "mais_de_5_dias", employeeId: e.id, date: wd[0],
          message: `${e.name} tem ${workDays} dias de trabalho na ${label}. Na 5x2 o máximo é 5.` });
      }
      if (rest < 2) {
        out.push({ severity: "erro", code: "duas_folgas", employeeId: e.id, date: wd[0],
          message: `${e.name} tem só ${rest} dia(s) de descanso na ${label}. A EC 141/2026 garante 2 folgas remuneradas por semana.` });
      }
      if (hours > limit + 1e-6) {
        out.push({ severity: "erro", code: "limite_semanal", employeeId: e.id, date: wd[0],
          message: `${e.name} soma ${hours.toFixed(1)}h na ${label}, acima do limite de ${limit}h.` });
      }
    }
  }

  // cobertura mínima (em feriados, o mínimo é a equipe de feriado)
  for (const d of days) {
    const wdIdx = weekday(d);
    if (!settings.openDays.includes(wdIdx)) continue;
    const working = active.filter((e) => isWork(s.assignments[e.id]?.[d]));
    const holiday = holidays.get(d);
    const min = holiday !== undefined ? settings.holidayShifts.length : (settings.minStaff[wdIdx] ?? 0);
    if (working.length < min) {
      out.push({ severity: "alerta", code: "cobertura", date: d,
        message: holiday !== undefined
          ? `${brDate(d)} (${holiday}): ${working.length} pessoa(s) no feriado, abaixo de ${min}.`
          : `${brDate(d)}: ${working.length} pessoa(s) escalada(s), abaixo do mínimo de ${min}.` });
    }
    if (holiday !== undefined || working.length === 0) continue;
    // faixas do horário de funcionamento sem ninguém (ex.: 19h às 20h sem o rodízio)
    const win = dayWindow(settings, d);
    for (const [from, to] of coverageGaps(working.map((e) => s.assignments[e.id][d]), win.open, win.close)) {
      out.push({ severity: "alerta", code: "faixa_descoberta", date: d,
        message: `${brDate(d)}: ninguém escalado(a) das ${fromMinutes(from)} às ${fromMinutes(to)}.` });
    }
  }

  const order = { erro: 0, alerta: 1, info: 2 } as const;
  return out.sort((a, b) => order[a.severity] - order[b.severity] || (a.date ?? "").localeCompare(b.date ?? ""));
}

export function violationKey(v: Violation): string {
  return `${v.code}|${v.employeeId ?? ""}|${v.date ?? ""}`;
}

/** Problemas que existem em `after` e não existiam em `before` (usado para avisar o gestor ao editar à mão) */
export function newViolations(before: Violation[], after: Violation[]): Violation[] {
  const seen = new Set(before.map(violationKey));
  return after.filter((v) => !seen.has(violationKey(v)));
}

/** [2,3,4,5] → "de terça a sexta"; [2,5] → "em terça ou sexta" */
function daysLabel(ds: number[]): string {
  const sorted = [...ds].sort((a, b) => a - b);
  const contiguous = sorted.length > 2 && sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (contiguous) return `de ${WEEKDAY_SINGULAR[sorted[0]]} a ${WEEKDAY_SINGULAR[sorted[sorted.length - 1]]}`;
  return `em ${sorted.map((d) => WEEKDAY_SINGULAR[d]).join(" ou ")}`;
}

const WEEKDAY_PLURAL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
const WEEKDAY_SINGULAR = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Faixas [início, fim) em minutos dentro do expediente que nenhuma célula cobre */
export function coverageGaps(cells: Cell[], openTime: string, closeTime: string): [number, number][] {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  if (close <= open) return [];
  const spans = cells
    .filter((c) => c.start && c.end)
    .map((c) => [toMinutes(c.start!), toMinutes(c.end!) <= toMinutes(c.start!) ? 1440 : toMinutes(c.end!)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const gaps: [number, number][] = [];
  let cursor = open;
  for (const [a, b] of spans) {
    if (a > cursor && cursor < close) gaps.push([cursor, Math.min(a, close)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < close) gaps.push([cursor, close]);
  return gaps;
}

/** Nota de conformidade de 0 a 100: cada erro tira 8 pontos, cada alerta de cobertura tira 2. */
export function complianceScore(v: Violation[]): number {
  const errors = v.filter((x) => x.severity === "erro").length;
  const alerts = v.filter((x) => x.severity === "alerta").length;
  return Math.max(0, 100 - errors * 8 - alerts * 2);
}
