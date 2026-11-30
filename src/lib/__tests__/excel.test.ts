import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { exportExcel } from "../export";
import { generateSchedule } from "../generator";
import { defaultSettings, sectorTemplate } from "../defaults";
import { monthSpan } from "../rotation";

describe("Excel no formato da planilha do setor", () => {
  it("primeira aba: mês em grade, F nas folgas, vazio no horário normal, rodízio mesclado", async () => {
    const t = sectorTemplate();
    const settings = { ...defaultSettings(true), weeklyLimit: 42, ...t.settings };
    const s = generateSchedule(t.employees, settings, { ...monthSpan("2027-06"), name: "Escala de junho de 2027" });
    const { blob, filename } = await exportExcel(s, t.employees, settings);
    expect(filename).toMatch(/\.xlsx$/);
    const buf = Buffer.from(await blob.arrayBuffer());
    if (process.env.EXCEL_OUT) (await import("node:fs")).writeFileSync(process.env.EXCEL_OUT, buf);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0];
    expect(ws.name).toBe("jun-27");
    expect(ws.getCell(1, 3).value).toBe("jun/27");
    expect(ws.getCell(2, 1).value).toBe("Colaborador");
    expect(ws.getCell(3, 3).value).toBe(1); // 1º de junho
    expect(ws.getCell(2, 3).value).toBe("ter");
    // Helena: domingo 6/6 é F; terça normal vazia
    const helena = 4 + t.employees.findIndex((e) => e.name === "Helena");
    expect(ws.getCell(helena, 2).value).toBe("8-14");
    expect(ws.getCell(helena, 3 + 5).value).toBe("F");
    // existe ao menos uma faixa mesclada 14-20 (rodízio)
    const merges = (ws.model as unknown as { merges: string[] }).merges;
    const rodizio = merges.filter((m) => {
      const first = m.split(":")[0];
      return ws.getCell(first).value === "14-20" && Number(first.replace(/\D/g, "")) >= 4;
    });
    expect(rodizio.length).toBeGreaterThanOrEqual(4);
    // sábado 5/6: 4 horários escritos (equipe do sábado)
    const sat = 3 + 4;
    const satVals = t.employees.map((_, i) => ws.getCell(4 + i, sat).value).filter((v) => v && v !== "F");
    expect(satVals.length).toBe(4); // no sábado o horário aparece escrito para quem trabalha
    // abas por semana continuam
    expect(wb.worksheets.length).toBe(1 + s.weeks);
  });
});
