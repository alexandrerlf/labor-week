import { describe, expect, it } from "vitest";
import { generateSchedule } from "../generator";
import { newViolations, validate } from "../rules";
import { defaultSettings, sectorTemplate } from "../defaults";
import { addDays, range, weekday } from "../dates";
import { holidayRoster, lateCoverFor, monthSpan } from "../rotation";
import { allHolidays, nationalHolidays } from "../holidays";
import type { Employee, Settings } from "../types";

function setor(): { settings: Settings; employees: Employee[] } {
  const t = sectorTemplate();
  return { settings: { ...defaultSettings(true), weeklyLimit: 42, ...t.settings }, employees: t.employees };
}

describe("setor com horário fixo", () => {
  it("monta o mês sem erros legais e sem faixa descoberta", () => {
    const { settings, employees } = setor();
    const { startDate, weeks } = monthSpan("2027-05"); // sem feriados nacionais em dias úteis
    const s = generateSchedule(employees, settings, { startDate, weeks });
    const v = validate(s, employees, settings);
    expect(v.filter((x) => x.severity === "erro")).toEqual([]);
    expect(v.filter((x) => x.code === "faixa_descoberta")).toEqual([]);
  });

  it("nova regra: todo mundo folga exatamente 2 dias por semana (domingo + 1), com o sábado aberto", () => {
    const { settings, employees } = setor();
    const { startDate, weeks } = monthSpan("2027-05");
    const s = generateSchedule(employees, settings, { startDate, weeks });
    for (const e of employees) {
      for (let w = 0; w < weeks; w++) {
        const days = range(addDays(startDate, w * 7), 7);
        const work = days.filter((d) => s.assignments[e.id][d].status === "trabalho");
        expect(work).toHaveLength(5);
        expect(s.assignments[e.id][days[6]].status).not.toBe("trabalho"); // domingo
      }
    }
    // o sábado tem gente e ninguém passa das 18h
    const holidays = new Set(allHolidays(settings).map((h) => h.date));
    for (const sat of range(startDate, weeks * 7).filter((d) => weekday(d) === 6 && !holidays.has(d))) {
      const on = employees.map((e) => s.assignments[e.id][sat]).filter((c) => c.status === "trabalho");
      expect(on.length).toBeGreaterThanOrEqual(settings.minStaff[6]);
      for (const c of on) expect(c.end! <= "18:00").toBe(true);
    }
  });

  it("quem não está no rodízio trabalha sempre no horário fixo", () => {
    const { settings, employees } = setor();
    const s = generateSchedule(employees, settings, { startDate: "2027-05-03", weeks: 4 });
    const helena = employees.find((e) => e.name === "Helena")!;
    for (const d of range("2027-05-03", 28)) {
      const c = s.assignments[helena.id][d];
      // nos dias úteis; no sábado ela pode fazer outro turno da equipe do sábado
      if (c.status === "trabalho" && weekday(d) !== 6) expect(c).toMatchObject({ start: "08:00", end: "14:00", hours: 6 });
    }
  });

  it("uma pessoa do rodízio cobre 14h–20h a semana inteira, e quem não varia nunca entra", () => {
    // (a pessoa do rodízio nunca é da equipe do sábado da mesma semana)
    const { settings, employees } = setor();
    const s = generateSchedule(employees, settings, { startDate: "2027-05-03", weeks: 5 });
    const seen = new Set<string>();
    for (let w = 0; w < 5; w++) {
      const days = range(addDays("2027-05-03", w * 7), 5);
      // seg a sex a pessoa do rodízio fecha o setor (a folga dela cai no sábado para não deixar 19h–20h vazio)
      const late = employees.filter((e) => days.every((d) => s.assignments[e.id][d].shift === "rodizio"));
      expect(late).toHaveLength(1);
      expect(late[0].rotatesLate).toBe(true);
      expect(s.assignments[late[0].id][days[0]]).toMatchObject({ start: "14:00", end: "20:00" });
      seen.add(late[0].id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4); // o rodízio passa por quase todos em 5 semanas
  });

  it("o rodízio continua de um mês para o outro", () => {
    const { settings, employees } = setor();
    const a = lateCoverFor(employees, settings, "2027-03-29")!;
    const b = lateCoverFor(employees, settings, "2027-04-05")!;
    expect(a.id).not.toBe(b.id);
    const pool = employees.filter((e) => e.rotatesLate);
    expect(pool.indexOf(b)).toBe((pool.indexOf(a) + 1) % pool.length);
  });

  it("pula quem está de férias na semana do rodízio", () => {
    const { settings, employees } = setor();
    const due = lateCoverFor(employees, settings, "2027-03-08")!;
    due.absences = [{ id: "f", type: "ferias", start: "2027-03-08", end: "2027-03-19" }];
    const cover = lateCoverFor(employees, settings, "2027-03-08")!;
    expect(cover.id).not.toBe(due.id);
  });

  it("feriado: só 2 pessoas, e quem trabalhou no anterior folga no seguinte", () => {
    const { settings, employees } = setor();
    const roster = holidayRoster(employees, settings);
    expect(roster.length).toBeGreaterThan(5);
    for (let i = 0; i < roster.length; i++) {
      expect(roster[i].workers).toHaveLength(2);
      if (i > 0) expect(roster[i].workers.some((id) => roster[i - 1].workers.includes(id))).toBe(false);
    }
    // ninguém trabalha 2 feriados antes de todos trabalharem 1
    const firstFour = roster.slice(0, 4).flatMap((r) => r.workers);
    expect(new Set(firstFour).size).toBe(8);
  });

  it("na escala, o feriado aparece para quem não trabalha e o validador aceita", () => {
    const { settings, employees } = setor();
    const tiradentes = "2027-04-21"; // quarta-feira
    const { startDate, weeks } = monthSpan("2027-04");
    const s = generateSchedule(employees, settings, { startDate, weeks });
    const on = employees.filter((e) => s.assignments[e.id][tiradentes].status === "trabalho");
    const off = employees.filter((e) => s.assignments[e.id][tiradentes].status === "feriado");
    expect(on).toHaveLength(2);
    expect(off).toHaveLength(6);
    expect(on.map((e) => `${s.assignments[e.id][tiradentes].start}-${s.assignments[e.id][tiradentes].end}`).sort()).toEqual(["08:00-14:00", "12:00-18:00"]);
    expect(validate(s, employees, settings).filter((x) => x.severity === "erro")).toEqual([]);
  });

  it("feriados nacionais incluem Sexta-feira Santa móvel", () => {
    expect(nationalHolidays(2027).find((h) => h.name === "Sexta-feira Santa")?.date).toBe("2027-03-26");
    expect(nationalHolidays(2026).find((h) => h.name === "Sexta-feira Santa")?.date).toBe("2026-04-03");
  });

  it("o validador acusa a faixa das 19h às 20h sem ninguém", () => {
    const { settings, employees } = setor();
    for (const e of employees) e.rotatesLate = false;
    const s = generateSchedule(employees, settings, { startDate: "2027-05-03", weeks: 1 });
    const gaps = validate(s, employees, settings).filter((x) => x.code === "faixa_descoberta");
    expect(gaps.length).toBeGreaterThanOrEqual(5);
    expect(gaps.some((g) => g.message.includes("às 20:00"))).toBe(true);
  });

  it("monthSpan cobre o mês inteiro em semanas de segunda a domingo", () => {
    expect(monthSpan("2027-03")).toMatchObject({ startDate: "2027-03-01", weeks: 5 });
    expect(monthSpan("2026-12")).toMatchObject({ startDate: "2026-11-30", weeks: 5 });
  });

  it("os 12 meses de 2027 saem sem nenhum problema (folgas, sábado, feriados, rodízio e cobertura)", () => {
    const { settings, employees } = setor();
    for (let m = 1; m <= 12; m++) {
      const span = monthSpan(`2027-${String(m).padStart(2, "0")}`);
      const s = generateSchedule(employees, settings, span);
      expect(validate(s, employees, settings).map((v) => `${m}: ${v.message}`)).toEqual([]);
    }
  });

  it("alteração manual que tira uma folga gera aviso da regra das 2 folgas", () => {
    const { settings, employees } = setor();
    const s = generateSchedule(employees, settings, { startDate: "2027-05-03", weeks: 1 });
    const before = validate(s, employees, settings);
    const e = employees[0];
    const folga = range("2027-05-03", 6).find((d) => s.assignments[e.id][d].status === "folga")!;
    s.assignments[e.id][folga] = { status: "trabalho", start: "08:00", end: "14:00", hours: 6, locked: true };
    const added = newViolations(before, validate(s, employees, settings));
    expect(added.map((v) => v.code)).toEqual(expect.arrayContaining(["mais_de_5_dias", "duas_folgas"]));
  });

  it("calendário automático: feriados de Manaus/AM entram sozinhos em qualquer ano", () => {
    const { settings, employees } = setor();
    const dates = allHolidays(settings).map((h) => h.date);
    for (const d of ["2027-09-05", "2027-10-24", "2028-09-05", "2028-10-24", "2030-04-19", "2035-12-25"]) expect(dates).toContain(d);
    // 05/09/2028 é terça: só 2 pessoas, nos turnos de feriado
    const s = generateSchedule(employees, settings, monthSpan("2028-09"));
    const on = employees.filter((e) => s.assignments[e.id]["2028-09-05"].status === "trabalho");
    expect(on).toHaveLength(2);
    expect(validate(s, employees, settings).filter((v) => v.severity === "erro")).toEqual([]);
  });

  it("gestor pode ignorar um feriado automático e cadastrar outro à mão", () => {
    const { settings } = setor();
    const custom = { ...settings, skippedHolidays: ["2027-10-24"], holidays: [{ date: "2027-02-08", name: "Carnaval" }] };
    const dates = allHolidays(custom).map((h) => h.date);
    expect(dates).not.toContain("2027-10-24");
    expect(dates).toContain("2027-02-08");
    const nacional = allHolidays({ ...settings, holidayRegion: "nacional" }).map((h) => h.date);
    expect(nacional).not.toContain("2027-10-24");
    expect(nacional).toContain("2027-12-25");
  });

  it("sábado: 4 pessoas, uma por turno, 12–18h com Isaac ou Dallyne, e quem trabalhou folga no seguinte", () => {
    const { settings, employees } = setor();
    const holidays = new Set(allHolidays(settings).map((h) => h.date));
    const byName = (id: string) => employees.find((e) => e.id === id)!.name;
    for (let m = 1; m <= 12; m++) {
      const span = monthSpan(`2027-${String(m).padStart(2, "0")}`);
      const s = generateSchedule(employees, settings, span);
      const sats = range(span.startDate, span.weeks * 7).filter((d) => weekday(d) === 6);
      sats.forEach((sat, i) => {
        if (holidays.has(sat)) return;
        const on = employees.filter((e) => s.assignments[e.id][sat].status === "trabalho");
        expect(on).toHaveLength(4);
        const shifts = on.map((e) => `${s.assignments[e.id][sat].start}-${s.assignments[e.id][sat].end}`).sort();
        expect(shifts).toEqual(["08:00-14:00", "09:00-15:00", "11:00-17:00", "12:00-18:00"]);
        const late = on.find((e) => s.assignments[e.id][sat].start === "12:00")!;
        expect(["Isaac", "Dallyne"]).toContain(byName(late.id));
        if (i > 0 && !holidays.has(sats[i - 1])) {
          for (const e of on) expect(s.assignments[e.id][sats[i - 1]].status).not.toBe("trabalho");
        }
      });
    }
  });

  it("a pessoa do rodízio 14–20h nunca é da equipe do sábado da mesma semana", () => {
    const { settings, employees } = setor();
    const span = monthSpan("2027-06");
    const s = generateSchedule(employees, settings, span);
    for (let w = 0; w < span.weeks; w++) {
      const days = range(addDays(span.startDate, w * 7), 7);
      const late = employees.find((e) => days.slice(0, 5).some((d) => s.assignments[e.id][d].shift === "rodizio"));
      if (late) expect(s.assignments[late.id][days[5]].status).not.toBe("trabalho");
    }
  });

  it("o verificador avisa quando alguém trabalha dois sábados seguidos", () => {
    const { settings, employees } = setor();
    const s = generateSchedule(employees, settings, { startDate: "2027-06-07", weeks: 2 });
    const e = employees.find((x) => s.assignments[x.id]["2027-06-12"].status === "trabalho")!;
    s.assignments[e.id]["2027-06-19"] = { status: "trabalho", shift: "dia", start: "08:00", end: "14:00", hours: 6, locked: true };
    expect(validate(s, employees, settings).map((v) => v.code)).toContain("dia_alternado");
  });

  it("quando a Thais está no rodízio 14–20, o Isaac faz 13–19 nos dias úteis daquela semana", () => {
    const { settings, employees } = setor();
    const thais = employees.find((e) => e.name === "Thais")!;
    const isaac = employees.find((e) => e.name === "Isaac")!;
    let weeksChecked = 0;
    for (let m = 1; m <= 12; m++) {
      const span = monthSpan(`2027-${String(m).padStart(2, "0")}`);
      const s = generateSchedule(employees, settings, span);
      for (let w = 0; w < span.weeks; w++) {
        const week = range(addDays(span.startDate, w * 7), 7);
        if (!week.some((d) => s.assignments[thais.id][d].shift === "rodizio")) continue;
        weeksChecked++;
        for (const d of week.slice(0, 5)) {
          const c = s.assignments[isaac.id][d];
          if (c.status === "trabalho" && c.shift !== "feriado") expect(c).toMatchObject({ start: "13:00", end: "19:00", shift: "cobertura" });
        }
      }
    }
    expect(weeksChecked).toBeGreaterThan(3);
  });

  it("a folga da semana cai sempre de terça a sexta, nunca na segunda (12 meses)", () => {
    const { settings, employees } = setor();
    const holidays = new Set(allHolidays(settings).map((h) => h.date));
    for (let m = 1; m <= 12; m++) {
      const span = monthSpan(`2027-${String(m).padStart(2, "0")}`);
      const s = generateSchedule(employees, settings, span);
      for (const e of employees) {
        for (const d of range(span.startDate, span.weeks * 7)) {
          const wd = weekday(d);
          if (wd >= 1 && wd <= 5 && !holidays.has(d) && s.assignments[e.id][d].status === "folga") expect([2, 3, 4, 5]).toContain(wd);
        }
      }
    }
  });

  it("o verificador avisa folga fora de terça a sexta e Isaac fora do 13–19 na semana da Thais", () => {
    const { settings, employees } = setor();
    const span = monthSpan("2027-06");
    const s = generateSchedule(employees, settings, span);
    const helena = employees.find((e) => e.name === "Helena")!;
    const mon = range(span.startDate, 35).find((d) => weekday(d) === 1 && s.assignments[helena.id][d].status === "trabalho")!;
    s.assignments[helena.id][mon] = { status: "folga", locked: true };
    const thais = employees.find((e) => e.name === "Thais")!;
    const isaac = employees.find((e) => e.name === "Isaac")!;
    const rod = range(span.startDate, 35).find((d) => s.assignments[thais.id][d].shift === "rodizio" && s.assignments[isaac.id][d].status === "trabalho")!;
    s.assignments[isaac.id][rod] = { status: "trabalho", shift: "fixo", start: "11:00", end: "17:00", hours: 6, locked: true };
    const codes = validate(s, employees, settings).map((v) => v.code);
    expect(codes).toContain("folga_dia");
    expect(codes).toContain("cobertura_vinculada");
  });

  it("férias lançadas depois valem mais que um ajuste manual no mesmo dia (e as férias tiram a pessoa da escala)", () => {
    const { settings, employees } = setor();
    const span = monthSpan("2027-06");
    const thais = employees.find((e) => e.name === "Thais")!;
    const first = generateSchedule(employees, settings, span);
    // ajuste manual dentro do futuro período de férias e outro fora dele
    first.assignments[thais.id]["2027-06-09"] = { status: "trabalho", shift: "fixo", start: "13:00", end: "19:00", hours: 6, locked: true };
    first.assignments[thais.id]["2027-06-22"] = { status: "trabalho", shift: "fixo", start: "13:00", end: "19:00", hours: 6, locked: true };
    thais.absences = [{ id: "f", type: "ferias", start: "2027-06-07", end: "2027-06-18" }];
    const again = generateSchedule(employees, settings, { ...span, previous: first });
    for (const d of range("2027-06-07", 12)) expect(again.assignments[thais.id][d]).toMatchObject({ status: "ausencia", absenceType: "ferias" });
    expect(again.assignments[thais.id]["2027-06-22"]).toMatchObject({ status: "trabalho", locked: true }); // fora das férias continua
    expect(validate(again, employees, settings).filter((v) => v.severity === "erro")).toEqual([]);
    thais.absences = [];
  });
});
