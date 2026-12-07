import { addDays, fromMinutes, range, toMinutes, weekday } from "./dates";
import { absenceOn, coverageGaps, dayWindow, endTime, fitWindow, LEGAL, weeklyLimitFor } from "./rules";
import { dayShiftRoster, hasFixedHours, holidayRoster, lateCoverFor, windowHours } from "./rotation";
import type { Cell, Employee, Schedule, Settings, ShiftDef, ShiftId, TimeWindow } from "./types";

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
 * em que cobre o fim do dia (rodízio `rotatesLate`). Em dias com horário especial (ex.: sábado até 18h)
 * a faixa é encaixada no horário do dia. Na escolha das folgas, o gerador evita deixar alguma faixa
 * do expediente sem ninguém. Em feriados trabalha uma pessoa por turno de feriado (`holidayShifts`),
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
  /** Ajuste manual (travado) da pessoa no dia. Férias e ausências cadastradas valem mais: num dia de ausência o ajuste é descartado. */
  const lockedCell = (e: Employee, d: string): Cell | undefined => {
    const c = prevA[e.id]?.[d];
    return c?.locked && !absenceOn(e, d) ? c : undefined;
  };
  const shifts = [...settings.shifts].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  // estado por pessoa entre semanas
  const streak: Record<string, number> = {};
  const sundaysWorked: Record<string, number> = {};
  const sundayOffCount: Record<string, number> = {};
  const offByWeekday: Record<string, number[]> = {}; // justiça: quantas folgas escolhidas em cada dia da semana
  for (const e of active) {
    offByWeekday[e.id] = [0, 0, 0, 0, 0, 0, 0];
    assignments[e.id] = {};
    streak[e.id] = 0;
    sundaysWorked[e.id] = 0;
    sundayOffCount[e.id] = 0;
  }

  // feriados: quem trabalha em cada um (revezamento contínuo entre meses)
  const holidayWorkers = new Map<string, string[]>();
  for (const h of holidayRoster(employees, settings)) holidayWorkers.set(h.holiday.date, h.workers);
  const isOpen = (d: string) => settings.openDays.includes(weekday(d));
  /** true = folga de feriado; false = escalada no feriado; undefined = dia normal */
  const holidayOff = (e: Employee, d: string) => {
    const list = holidayWorkers.get(d);
    return list ? !list.includes(e.id) : undefined;
  };
  // dias com turnos próprios (ex.: sábado com 4 pessoas em equipes alternadas): quem trabalha em cada turno
  const lastDay = addDays(opts.startDate, opts.weeks * 7 - 1);
  const dayRoster = new Map<string, Map<string, TimeWindow>>();
  for (let wd = 0; wd < 7; wd++) for (const r of dayShiftRoster(employees, settings, wd, lastDay)) dayRoster.set(r.date, r.workers);
  /** true = folga pela escala do dia; false = escalada; undefined = dia sem escala própria */
  const rosterOff = (e: Employee, d: string) => {
    const m = dayRoster.get(d);
    return m ? !m.has(e.id) : undefined;
  };
  const minFor = (d: string) =>
    holidayWorkers.has(d) ? settings.holidayShifts.length : dayRoster.has(d) ? dayRoster.get(d)!.size : (settings.minStaff[weekday(d)] ?? 0);
  const hoursOf = (e: Employee) =>
    Math.min(hasFixedHours(e) ? windowHours(e.fixedStart!, e.fixedEnd!) : e.dailyHours, settings.dailyLimit);

  for (let w = 0; w < opts.weeks; w++) {
    const weekStart = addDays(opts.startDate, w * 7);
    const days = range(weekStart, 7); // seg..dom
    const weekLimit = Math.min(settings.weeklyLimit, weeklyLimitFor(weekStart));
    // quem trabalha nos dias com escala própria desta semana (ex.: sábado) não entra no rodízio do fim do dia
    const busy = new Set(days.flatMap((d) => [...(dayRoster.get(d)?.keys() ?? [])]));
    const lateCover = lateCoverFor(active, settings, weekStart, busy);
    // quem cobre o horário normal da pessoa do rodízio nesta semana (ex.: Thais no 14–20 → Isaac faz 13–19)
    const lateBuddy =
      lateCover?.lateCoveredBy && hasFixedHours(lateCover) ? active.find((x) => x.id === lateCover.lateCoveredBy && x.id !== lateCover.id) : undefined;

    /** Célula de trabalho da pessoa no dia: feriado > rodízio do fim do dia > horário fixo > turnos da loja */
    const workCell = (e: Employee, d: string): Cell => {
      const hw = holidayWorkers.get(d);
      if (hw && hw.includes(e.id)) {
        const t = settings.holidayShifts[hw.indexOf(e.id)];
        return { status: "trabalho", shift: "feriado", start: t.start, end: t.end, hours: windowHours(t.start, t.end) };
      }
      const win = dayWindow(settings, d);
      const rosterShift = dayRoster.get(d)?.get(e.id);
      if (rosterShift) return { status: "trabalho", shift: "dia", start: rosterShift.start, end: rosterShift.end, hours: windowHours(rosterShift.start, rosterShift.end) };
      let start: string, end: string, shiftId: Cell["shift"];
      if (lateCover?.id === e.id) [start, end, shiftId] = [settings.lateShiftStart, settings.lateShiftEnd, "rodizio"];
      else if (lateBuddy?.id === e.id) [start, end, shiftId] = [lateCover!.fixedStart!, lateCover!.fixedEnd!, "cobertura"];
      else if (hasFixedHours(e)) [start, end, shiftId] = [e.fixedStart!, e.fixedEnd!, "fixo"];
      else {
        const sh = pickShift(e, shifts, w, active.indexOf(e));
        [start, end, shiftId] = [sh.start, endTime(sh.start, hoursOf(e)), sh.id];
      }
      const fit = fitWindow(start, end, win.open, win.close);
      const hours = shiftId === "fixo" || shiftId === "rodizio" || shiftId === "cobertura" ? windowHours(fit.start, fit.end) : hoursOf(e);
      return { status: "trabalho", shift: shiftId, start: fit.start, end: fit.end, hours };
    };

    // quem pode trabalhar em cada dia e em que faixa (usado para não deixar buracos no expediente)
    const plan = days.map((d) => {
      const m = new Map<string, Cell>();
      if (!isOpen(d) || holidayWorkers.has(d) || settings.dayHours?.[weekday(d)]?.shifts?.length) return m;
      for (const e of active) {
        const locked = lockedCell(e, d);
        if (locked?.locked) { if (locked.status === "trabalho") m.set(e.id, locked); continue; }
        if (!absenceOn(e, d)) m.set(e.id, workCell(e, d));
      }
      return m;
    });
    const gapMinutes = (i: number, without?: string) => {
      const cells = [...plan[i]].filter(([id]) => id !== without).map(([, c]) => c);
      const win = dayWindow(settings, days[i]);
      return coverageGaps(cells, win.open, win.close).reduce((sum, [a, b]) => sum + (b - a), 0);
    };
    const baseGap = days.map((_, i) => (plan[i].size ? gapMinutes(i) : 0));

    // pessoas disponíveis por dia
    const staff = days.map((d) => {
      if (!isOpen(d)) return 0;
      return active.filter((e) => {
        const locked = lockedCell(e, d);
        if (locked?.locked) return locked.status === "trabalho";
        return !absenceOn(e, d) && holidayOff(e, d) !== true && rosterOff(e, d) !== true;
      }).length;
    });

    // ordem: quem tem mais restrições primeiro; rodízio para justiça entre semanas
    const order = [...active].sort((a, b) => {
      // quem cobre o fim do dia escolhe a folga primeiro (só pode folgar onde não abre buraco)
      const ca = constraintWeight(a, days, settings, sundaysWorked[a.id]) + (a.id === lateCover?.id ? 10 : 0);
      const cb = constraintWeight(b, days, settings, sundaysWorked[b.id]) + (b.id === lateCover?.id ? 10 : 0);
      if (cb !== ca) return cb - ca;
      return ((active.indexOf(a) + w) % active.length) - ((active.indexOf(b) + w) % active.length);
    });

    for (const e of order) {
      const hours = hoursOf(e);
      const maxDays = Math.max(0, Math.min(5, Math.floor((weekLimit + 1e-6) / hours)));
      const forcedOff = days.map((d) => {
        const locked = lockedCell(e, d);
        if (locked?.locked) return locked.status !== "trabalho";
        return !!absenceOn(e, d) || !isOpen(d) || holidayOff(e, d) === true || rosterOff(e, d) === true;
      });
      const forcedWork = days.map((d) => {
        const locked = lockedCell(e, d);
        if (locked?.locked) return locked.status === "trabalho";
        return (holidayOff(e, d) === false || rosterOff(e, d) === false) && !absenceOn(e, d);
      });

      const female = e.gender === "F" && settings.womenFortnightlySunday;
      const sundayLimit = female ? 1 : settings.sundayEveryWeeks - 1;
      const mustSundayOff = settings.openDays.includes(0) && sundaysWorked[e.id] >= sundayLimit;

      let best: boolean[] | null = null;
      let bestScore = -Infinity;
      // candidatos: folgas forçadas + 0, 1 ou 2 folgas escolhidas
      const candidates: boolean[][] = [forcedOff.slice()];
      // folga escolhida só nos dias permitidos (ex.: de terça a sexta), quando configurado
      const allowed = settings.allowedOffDays?.length ? settings.allowedOffDays : null;
      const canOff = (i: number) => !allowed || allowed.includes(weekday(days[i]));
      for (let a = 0; a < 7; a++) {
        if (forcedOff[a] || !canOff(a)) continue;
        const one = forcedOff.slice();
        one[a] = true;
        candidates.push(one);
        for (let b = a + 1; b < 7; b++) {
          if (forcedOff[b] || !canOff(b)) continue;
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
          if (o) score += surplus >= 1 ? surplus * 2 : -60 + surplus * 25;
          // folga que deixa uma faixa do expediente sem ninguém pesa muito
          if (o && plan[i].has(e.id) && gapMinutes(i, e.id) > baseGap[i]) score -= 80;
        });
        // mais dias trabalhados = mais perto da carga contratada
        score += workCount * 15;
        // preferências
        off.forEach((o, i) => {
          if (o && !forcedOff[i] && e.preferredOff.includes(weekday(days[i]))) score += 8;
          // justiça: alterna os dias de folga (conta a diferença para o dia em que a pessoa menos folgou)
          if (o && !forcedOff[i]) {
            const counts = offByWeekday[e.id];
            const pool = (settings.allowedOffDays?.length ? settings.allowedOffDays : [1, 2, 3, 4, 5, 6]).map((x) => counts[x]);
            score -= 3 * (counts[weekday(days[i])] - Math.min(...pool));
          }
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
          .sort((a, b) => Number(canOff(b.i)) - Number(canOff(a.i)) || b.surplus - a.surplus);
        while (best.filter(Boolean).length < 2 && free.length) best[free.shift()!.i] = true;
      }

      days.forEach((d, i) => {
        const locked = lockedCell(e, d);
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
        else cell = workCell(e, d);
        assignments[e.id][d] = cell;
      });

      // atualiza estado
      best.forEach((o, i) => {
        if (o) {
          if (!forcedOff[i] && staff[i] > 0) staff[i]--;
          if (plan[i].delete(e.id)) baseGap[i] = gapMinutes(i);
          if (!forcedOff[i]) offByWeekday[e.id][weekday(days[i])]++;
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

    // correção da semana: dia abaixo do mínimo troca uma folga escolhida com outro dia permitido que tenha gente sobrando,
    // sem abrir buraco no horário (a escolha pessoa a pessoa não enxerga o conjunto)
    const allowedDays = settings.allowedOffDays?.length ? settings.allowedOffDays : null;
    // só quando há dias de folga definidos (ex.: setor de terça a sexta) e nunca no domingo, que tem regras próprias
    const plain = (i: number) => !!allowedDays && weekday(days[i]) !== 0 && isOpen(days[i]) && !holidayWorkers.has(days[i]) && !dayRoster.has(days[i]);
    const workingOn = (i: number) => active.filter((x) => assignments[x.id][days[i]]?.status === "trabalho");
    const gapsWithout = (i: number, id: string) => {
      const win = dayWindow(settings, days[i]);
      return coverageGaps(workingOn(i).filter((x) => x.id !== id).map((x) => assignments[x.id][days[i]]), win.open, win.close).length;
    };
    for (let i = 0; i < 7; i++) {
      if (!plain(i)) continue;
      for (let guard = 0; workingOn(i).length < minFor(days[i]) && guard < active.length; guard++) {
        let moved = false;
        for (const x of active) {
          const ci = assignments[x.id][days[i]];
          if (ci?.status !== "folga" || ci.locked) continue;
          for (let j = 0; j < 7 && !moved; j++) {
            const cj = assignments[x.id][days[j]];
            if (j === i || !plain(j) || cj?.status !== "trabalho" || cj.locked) continue;
            if (allowedDays && !allowedDays.includes(weekday(days[j]))) continue;
            if (workingOn(j).length - 1 < minFor(days[j]) || gapsWithout(j, x.id) > 0) continue;
            assignments[x.id][days[i]] = workCell(x, days[i]);
            assignments[x.id][days[j]] = { status: "folga" };
            moved = true;
          }
          if (moved) break;
        }
        if (!moved) break;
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
