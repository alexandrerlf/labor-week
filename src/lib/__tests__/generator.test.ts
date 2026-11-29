import { describe, expect, it } from "vitest";
import { generateSchedule } from "../generator";
import { validate } from "../rules";
import { defaultSettings, newEmployee } from "../defaults";
import { addDays, range, weekday } from "../dates";
import type { Employee } from "../types";

const start = "2026-12-21"; // segunda-feira, já na vigência da EC 141

function team(n: number): Employee[] {
  return Array.from({ length: n }, (_, i) =>
    newEmployee({ name: `P${i}`, gender: i % 2 ? "M" : "F", dailyHours: i % 4 === 3 ? 6 : 8 }),
  );
}

describe("gerador 5x2", () => {
  it("gera 8 semanas sem erros legais para 10 pessoas", () => {
    const emps = team(10);
    const s = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 8 });
    const v = validate(s, emps, defaultSettings()).filter((x) => x.severity === "erro");
    expect(v).toEqual([]);
  });

  it("garante 2 folgas e no máximo 5 dias por semana", () => {
    const emps = team(6);
    const s = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 4 });
    for (const e of emps) {
      for (let w = 0; w < 4; w++) {
        const days = range(addDays(start, w * 7), 7);
        const work = days.filter((d) => s.assignments[e.id][d].status === "trabalho").length;
        expect(work).toBeLessThanOrEqual(5);
        expect(7 - work).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("mulheres não trabalham dois domingos seguidos", () => {
    const emps = team(8);
    const s = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 6 });
    for (const e of emps.filter((x) => x.gender === "F")) {
      const sundays = range(start, 42).filter((d) => weekday(d) === 0);
      for (let i = 1; i < sundays.length; i++) {
        const both = [sundays[i - 1], sundays[i]].every((d) => s.assignments[e.id][d].status === "trabalho");
        expect(both).toBe(false);
      }
    }
  });

  it("respeita férias e travas manuais", () => {
    const emps = team(6);
    emps[0].absences = [{ id: "x", type: "ferias", start: addDays(start, 2), end: addDays(start, 10) }];
    const first = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 3 });
    expect(first.assignments[emps[0].id][addDays(start, 5)].status).toBe("ausencia");
    // trava folga na quarta da semana 3 para a pessoa 1
    const d = addDays(start, 16);
    first.assignments[emps[1].id][d] = { status: "folga", locked: true };
    const again = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 3, previous: first });
    expect(again.assignments[emps[1].id][d]).toMatchObject({ status: "folga", locked: true });
    expect(validate(again, emps, defaultSettings()).filter((x) => x.severity === "erro")).toEqual([]);
  });

  it("limite de 40h a partir de 16/12/2027 continua válido com 5x8h", () => {
    const emps = team(5);
    const s = generateSchedule(emps, defaultSettings(), { startDate: "2027-12-20", weeks: 2 });
    expect(validate(s, emps, defaultSettings()).filter((x) => x.code === "limite_semanal")).toEqual([]);
  });

  it("o validador acusa 6 dias na semana e 7 dias seguidos", () => {
    const emps = team(1);
    const s = generateSchedule(emps, defaultSettings(), { startDate: start, weeks: 2 });
    for (const d of range(start, 14)) s.assignments[emps[0].id][d] = { status: "trabalho", start: "09:00", end: "18:00", hours: 8 };
    const codes = validate(s, emps, defaultSettings()).map((v) => v.code);
    expect(codes).toContain("mais_de_5_dias");
    expect(codes).toContain("duas_folgas");
    expect(codes).toContain("dias_seguidos");
    expect(codes).toContain("domingo_mulher");
  });
});
