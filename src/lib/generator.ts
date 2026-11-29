import { addDays, fromMinutes, range, toMinutes, weekday } from "./dates";
import { absenceOn, endTime, LEGAL, weeklyLimitFor } from "./rules";
import { hasFixedHours, holidayRoster, lateCoverFor, windowHours } from "./rotation";
import type { Cell, Employee, Schedule, Settings, ShiftDef, ShiftId } from "./types";

/**
 * Gerador determinístico de escala 5x2.
 *
 * Para cada semana (segunda a domingo) e cada pessoa, escolhe os dias de folga
 * respeitando, nesta ordem:
 *  1. Ausências (férias, atestado, licença) e dias com a loja fechada.
 *  2. Células travadas manualmente pelo gestor.
 *  3. No máximo 5 dias de trabalho e no mínimo 2 de descanso por semana.
 *  4. Limite semanal de horas (42h ou 40h) e diário (8h ou 8h24).
 *  5. Nunca 7 dias seguidos de trabalho (OJ 410 TST), inclusive na virada da semana.
 *  6. Domingo de folga ao menos 1x a cada 3 semanas (comércio) e quinzenal para mulheres.
 *  7. Cobertura mínima por dia, folgas preferidas e folgas em dias seguidos.
 * Turnos fazem rodízio semanal do mais tarde para o mais cedo, o que preserva as 11h de interjornada.
 *
 * Setores com horário fixo por pessoa: quem tem horário fixo trabalha sempre nele, exceto na semana
 * em que cobre o fim do dia (rodízio `rotatesLate`). Em feriados só trabalham `holidayStaff` pessoas,
 * em revezamento (ver rotation.ts); as demais ficam com o dia de feriado.
 */

export interface GenerateOptions {
  startDate: string; // segunda-feira
  weeks: number;
  name?: string;
  previous?: Schedule | null; // usado para manter células travadas
}

export function defaultShifts(openTime: string, closeTime: string): ShiftDef[] {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  const full = 9 * 60; // 8h + 1h de intervalo
  const late = Math.max(open, close - full);
  const mid = Math.round((open + late) / 2 / 30) * 30;
  return [
    { id: "abertura", label: "Abertura", start: fromMinutes(open) },
    { id: "intermediario", label: "Intermediário", start: fromMinutes(mid) },
    { id: "fechamento", label: "Fechamento", start: fromMinutes(late) },
  ];
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function generateSchedule(
  employees: Employee[],
  settings: Settings,
  opts: GenerateOptions,
): Schedule {
  const active = employees.filter((e) => e.active);
  const assignments: Schedule["assignments"] = {};
  const prevA = opts.previous?.assignments ?? {};
  const shifts = [...settings.shifts].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  // estado por pessoa entre semanas
  const streak: Record<string, number> = {};
  const sundaysWorked: Record<string, number> = {};
  const sundayOffCount: Record<string, number> = {};
  for (const e of active) {
    assignments[e.id] = {};
    streak[e.id] = 0;
    sundaysWorked[e.id] = 0;
    sundayOffCount[e.id] = 0;
  }

  // feriados: quem trabalha em cada um (revezamento contínuo entre meses)
  const holidayWorkers = new Map<string, Set<string>>();
  for (const h of holidayRoster(employees, settings)) holidayWorkers.set(h.holiday.date, new Set(h.workers));
  const isOpen = (d: string) => settings.openDays.includes(weekday(d));
  /** true = folga de feriado; false = escalada no feriado; undefined = dia normal */
  const holidayOff = (e: Employee, d: string) => {
    const set = holidayWorkers.get(d);
    return set ? !set.has(e.id) : undefined;
  };
  const minFor = (d: string) => (holidayWorkers.has(d) ? settings.holidayStaff : (settings.minStaff[weekday(d)] ?? 0));

  for (let w = 0; w < opts.weeks; w++) {
    const weekStart = addDays(opts.startDate, w * 7);
    const days = range(weekStart, 7); // seg..dom
    const weekLimit = Math.min(settings.weeklyLimit, weeklyLimitFor(weekStart));
    const lateCover = lateCoverFor(active, settings, weekStart);

    // pessoas disponíveis por dia
    const staff = days.map((d) => {
      if (!isOpen(d)) return 0;
      return active.filter((e) => {
        const locked = prevA[e.id]?.[d];
        if (locked?.locked) return locked.status === "trabalho";
        return !absenceOn(e, d) && holidayOff(e, d) !== true;
      }).length;
    });

    // ordem: quem tem mais restrições primeiro; rodízio para justiça entre semanas
    const order = [...active].sort((a, b) => {
      const ca = constraintWeight(a, days, settings, sundaysWorked[a.id]);
      const cb = constraintWeight(b, days, settings, sundaysWorked[b.id]);
      if (cb !== ca) return cb - ca;
      return ((active.indexOf(a) + w) % active.length) - ((active.indexOf(b) + w) % active.length);
    });

    for (const e of order) {
      const hours = Math.min(hasFixedHours(e) ? windowHours(e.fixedStart!, e.fixedEnd!) : e.dailyHours, settings.dailyLimit);
      const maxDays = Math.max(0, Math.min(5, Math.floor((weekLimit + 1e-6) / hours)));
      const forcedOff = days.map((d) => {
        const locked = prevA[e.id]?.[d];
        if (locked?.locked) return locked.status !== "trabalho";
        return !!absenceOn(e, d) || !isOpen(d) || holidayOff(e, d) === true;
      });
      const forcedWork = days.map((d) => {
        const locked = prevA[e.id]?.[d];
        if (locked?.locked) return locked.status === "trabalho";
        return holidayOff(e, d) === false && !absenceOn(e, d);
      });

      const female = e.gender === "F" && settings.womenFortnightlySunday;
      const sundayLimit = female ? 1 : settings.sundayEveryWeeks - 1;
      const mustSundayOff = settings.openDays.includes(0) && sundaysWorked[e.id] >= sundayLimit;

      let best: boolean[] | null = null;
      let bestScore = -Infinity;
      // candidatos: folgas forçadas + 0, 1 ou 2 folgas escolhidas
      const candidates: boolean[][] = [forcedOff.slice()];
      for (let a = 0; a < 7; a++) {
        if (forcedOff[a]) continue;
        const one = forcedOff.slice();
        one[a] = true;
        candidates.push(one);
        for (let b = a + 1; b < 7; b++) {
          if (forcedOff[b]) continue;
          const two = one.slice();
          two[b] = true;
          candidates.push(two);
        }
      }

      for (const off of candidates) {
        if (off.some((o, i) => o && forcedWork[i])) continue;
        const workCount = off.filter((o) => !o).length;
        if (workCount > maxDays) continue;
        if (7 - workCount < 2) continue;
        // dias seguidos, considerando a semana anterior
        let s = streak[e.id];
        let maxStreak = 0;
        for (const o of off) {
          s = o ? 0 : s + 1;
          maxStreak = Math.max(maxStreak, s);
        }
        if (maxStreak > LEGAL.maxConsecutiveWorkDays) continue;
        const sundayOff = off[6];
        if (mustSundayOff && !sundayOff) continue;

        let score = 0;
        // cobertura: tirar a pessoa de dias com folga de pessoal custa menos
        off.forEach((o, i) => {
          const wd = weekday(days[i]);
          if (!settings.openDays.includes(wd) || forcedOff[i]) return;
          const surplus = staff[i] - minFor(days[i]);
          if (o) score += surplus >= 1 ? surplus * 2 : -30 + surplus * 10;
        });
        // mais dias trabalhados = mais perto da carga contratada
        score += workCount * 15;
        // preferências
        off.forEach((o, i) => {
          if (o && !forcedOff[i] && e.preferredOff.includes(weekday(days[i]))) score += 8;
        });
        if (settings.preferConsecutiveOff) {
          for (let i = 0; i < 6; i++) if (off[i] && off[i + 1]) score += 4;
        }
        // justiça: quem teve menos domingos livres ganha prioridade no domingo
        if (sundayOff && !forcedOff[6]) score += Math.max(0, 3 - sundayOffCount[e.id]) - (mustSundayOff ? 0 : 1);
        // evitar sequências longas
        score -= Math.max(0, maxStreak - 5) * 3;

        if (score > bestScore) {
          bestScore = score;
          best = off;
        }
      }

      if (!best) {
        // sem solução que respeite tudo: folga nos dias de menor demanda (o validador avisará)
        best = forcedOff.slice();
        const free = days
          .map((d, i) => ({ i, surplus: staff[i] - minFor(d) }))
          .filter((x) => !best![x.i])
          .sort((a, b) => b.surplus - a.surplus);
        while (best.filter(Boolean).length < 2 && free.length) best[free.shift()!.i] = true;
      }

      // turno da semana: rodízio do fim do dia > horário fixo > turnos da loja
      const shift = pickShift(e, shifts, w, active.indexOf(e));
      const workCell = (): Cell => {
        if (lateCover?.id === e.id) {
          const h = windowHours(settings.lateShiftStart, settings.lateShiftEnd);
          return { status: "trabalho", shift: "rodizio", start: settings.lateShiftStart, end: settings.lateShiftEnd, hours: h };
        }
        if (hasFixedHours(e)) {
          const h = windowHours(e.fixedStart!, e.fixedEnd!);
          return { status: "trabalho", shift: "fixo", start: e.fixedStart, end: e.fixedEnd, hours: h };
        }
        return { status: "trabalho", shift: shift.id, start: shift.start, end: endTime(shift.start, hours), hours };
      };
      days.forEach((d, i) => {
        const locked = prevA[e.id]?.[d];
        if (locked?.locked) {
          assignments[e.id][d] = { ...locked };
          return;
        }
        const abs = absenceOn(e, d);
        let cell: Cell;
        if (abs) cell = { status: "ausencia", absenceType: abs.type };
        else if (!isOpen(d)) cell = { status: "fechado" };
        else if (holidayOff(e, d) === true) cell = { status: "feriado" };
        else if (best![i]) cell = { status: "folga" };
        else cell = workCell();
        assignments[e.id][d] = cell;
      });

      // atualiza estado
      best.forEach((o, i) => {
        if (o) {
          if (!forcedOff[i] && staff[i] > 0) staff[i]--;
        }
        streak[e.id] = o ? 0 : streak[e.id] + 1;
      });
      if (settings.openDays.includes(0)) {
        if (best[6]) {
          sundaysWorked[e.id] = 0;
          sundayOffCount[e.id]++;
        } else sundaysWorked[e.id]++;
      }
    }
  }

  const now = new Date().toISOString();
  return {
    id: opts.previous?.id ?? uid(),
    name: opts.name ?? opts.previous?.name ?? `Escala a partir de ${opts.startDate.split("-").reverse().join("/")}`,
    startDate: opts.startDate,
    weeks: opts.weeks,
    createdAt: opts.previous?.createdAt ?? now,
    updatedAt: now,
    assignments,
  };
}

function constraintWeight(e: Employee, days: string[], s: Settings, sundaysWorked: number): number {
  let w = 0;
  if (days.some((d) => absenceOn(e, d))) w += 3;
  if (e.gender === "F" && s.womenFortnightlySunday && sundaysWorked >= 1) w += 2;
  if (sundaysWorked >= s.sundayEveryWeeks - 1) w += 2;
  w += e.preferredOff.length ? 1 : 0;
  return w;
}

function pickShift(e: Employee, shifts: ShiftDef[], week: number, idx: number): ShiftDef {
  if (e.preferredShift) {
    const s = shifts.find((x) => x.id === (e.preferredShift as ShiftId));
    if (s) return s;
  }
  const n = shifts.length;
  // rodízio do mais tarde para o mais cedo: fechamento → intermediário → abertura → fechamento
  const i = (((n - 1 - ((idx + week) % n)) % n) + n) % n;
  return shifts[i];
}
