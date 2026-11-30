"use client";

import { addDays, brDate, brShort, hoursLabel, WEEKDAY_SHORT, weekday } from "./dates";
import { allHolidays } from "./holidays";
import { hasFixedHours } from "./rotation";
import { cellHours, scheduleDays } from "./rules";
import type { Cell, Employee, Schedule, Settings } from "./types";

const ABS_LABEL: Record<string, string> = {
  ferias: "Férias",
  atestado: "Atestado",
  licenca: "Licença",
  folga_extra: "Folga extra",
  outro: "Ausente",
};

export function cellText(c?: Cell): string {
  if (!c) return "";
  switch (c.status) {
    case "trabalho":
      return `${c.start ?? ""}–${c.end ?? ""}`;
    case "folga":
      return "FOLGA";
    case "ausencia":
      return ABS_LABEL[c.absenceType ?? "outro"].toUpperCase();
    case "feriado":
      return "FERIADO";
    case "fechado":
      return "—";
  }
}

function fileBase(s: Schedule, settings: Settings) {
  const store = settings.storeName.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase();
  return `escala-${store}-${s.startDate}`;
}

function rows(s: Schedule, employees: Employee[]) {
  const days = scheduleDays(s);
  return employees
    .filter((e) => e.active && s.assignments[e.id])
    .map((e) => {
      const row = s.assignments[e.id];
      const total = days.reduce((sum, d) => sum + cellHours(row[d]), 0);
      return { e, cells: days.map((d) => row[d]), total };
    });
}

/** "08:00" → "8", "08:30" → "8:30" (como na planilha do setor) */
function hourShort(hhmm?: string): string {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":");
  return m === "00" ? String(Number(h)) : `${Number(h)}:${m}`;
}
export function rangeShort(start?: string, end?: string): string {
  return start && end ? `${hourShort(start)}-${hourShort(end)}` : "";
}

// Cores por faixa de horário, no estilo da planilha do setor (fundo, texto)
const HOUR_COLORS: Record<string, [string, string]> = {
  "8-14": ["FFFFF2CC", "FF1F3FBF"],
  "9-15": ["FFFFE699", "FF1F3FBF"],
  "10-16": ["FFE2EFDA", "FF1F3FBF"],
  "11-17": ["FFD9D9D9", "FF000000"],
  "12-18": ["FFF8CBAD", "FFC00000"],
  "13-19": ["FFB4C6E7", "FF000000"],
  "14-20": ["FFF4B6D9", "FFC00000"],
};
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAY_LOWER = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Dias exportados na grade: o mês da escala (se ela cobre o mês inteiro) ou todo o período */
function gridDays(s: Schedule): { days: string[]; title: string; sheet: string } {
  const all = scheduleDays(s);
  const month = addDays(s.startDate, 6).slice(0, 7);
  const inMonth = all.filter((d) => d.startsWith(month));
  const [y, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (inMonth.length === lastDay) {
    const label = `${MONTHS_SHORT[m - 1]}/${String(y).slice(2)}`;
    return { days: inMonth, title: label, sheet: label.replace("/", "-") };
  }
  return { days: all, title: `${brDate(all[0])} a ${brDate(all[all.length - 1])}`, sheet: "Escala" };
}

/**
 * Aba principal no formato da planilha do setor: uma linha por pessoa, uma coluna por dia.
 * F = folga; vazio = horário normal da pessoa; horários diferentes aparecem escritos e coloridos;
 * a semana do rodízio (14–20) vira uma faixa mesclada.
 */
function monthGrid(wb: import("exceljs").Workbook, s: Schedule, employees: Employee[], settings: Settings) {
  const { days, title, sheet: name } = gridDays(s);
  const holidays = new Map(allHolidays(settings).map((h) => [h.date, h.name]));
  const ws = wb.addWorksheet(name, {
    views: [{ state: "frozen", xSplit: 2, ySplit: 3, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
  });
  const C0 = 3; // primeira coluna de dia
  const lastCol = C0 + days.length - 1;
  const thin = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });

  // linha 1: marca + título do mês
  ws.mergeCells(1, 1, 1, 2);
  const brand = ws.getCell(1, 1);
  brand.value = `${settings.storeName}`;
  brand.fill = fill("FF0B1F44");
  brand.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  brand.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  ws.mergeCells(1, C0, 1, lastCol);
  const t = ws.getCell(1, C0);
  t.value = title;
  t.font = { bold: true, size: 16, color: { argb: "FF0B1F44" } };
  t.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(1).height = 34;

  // linhas 2 e 3: cabeçalho
  ws.mergeCells(2, 1, 3, 1);
  ws.mergeCells(2, 2, 3, 2);
  ws.getCell(2, 1).value = "Colaborador";
  ws.getCell(2, 2).value = "Horários";
  for (const c of [ws.getCell(2, 1), ws.getCell(2, 2)]) {
    c.font = { bold: true, color: { argb: "FF0B1F44" } };
    c.alignment = { vertical: "middle", horizontal: "center" };
    c.fill = fill("FFFFFFFF");
    c.border = border;
  }
  days.forEach((d, j) => {
    const top = ws.getCell(2, C0 + j);
    top.value = WEEKDAY_LOWER[weekday(d)];
    top.fill = fill("FFDDEFE3");
    const num = ws.getCell(3, C0 + j);
    num.value = Number(d.slice(8));
    const hol = holidays.get(d);
    num.fill = fill(hol ? "FF70AD47" : "FFFFFFFF");
    if (hol) {
      num.note = hol;
      top.fill = fill("FFC6E0B4");
    }
    for (const c of [top, num]) {
      c.alignment = { horizontal: "center", vertical: "middle" };
      c.font = { bold: !!hol, size: 10, color: { argb: hol ? "FF000000" : "FF0B1F44" } };
      c.border = border;
    }
  });

  // pessoas
  const people = employees.filter((e) => e.active && s.assignments[e.id]);
  people.forEach((e, i) => {
    const r = 4 + i;
    const row = s.assignments[e.id];
    const normal = hasFixedHours(e) ? rangeShort(e.fixedStart, e.fixedEnd) : "";
    const nameCell = ws.getCell(r, 1);
    nameCell.value = e.name;
    nameCell.font = { size: 10 };
    nameCell.border = border;
    const h = ws.getCell(r, 2);
    h.value = normal || hoursLabel(e.dailyHours);
    const hc = HOUR_COLORS[normal];
    h.fill = fill(hc?.[0] ?? "FFF2F2F2");
    h.font = { bold: true, size: 10, color: { argb: hc?.[1] ?? "FF000000" } };
    h.alignment = { horizontal: "center" };
    h.border = border;

    // conteúdo de cada dia
    const cellOf = (d: string): { text: string; bg?: string; fg?: string; bold?: boolean; merge?: string } => {
      const c = row[d];
      if (!c || c.status === "folga" || c.status === "fechado" || c.status === "feriado") return { text: "F", fg: "FF1F3FE0", bold: true };
      if (c.status === "ausencia") {
        const lbl = { ferias: "FÉR", atestado: "AT", licenca: "LIC", folga_extra: "FX", outro: "AUS" }[c.absenceType ?? "outro"];
        return { text: lbl, bg: "FFFFF2CC", fg: "FFB45309", bold: true };
      }
      const txt = rangeShort(c.start, c.end);
      if (c.shift === "feriado") return { text: txt, bg: "FFC6E0B4", fg: "FF000000", bold: true };
      // horário normal fica vazio; no sábado (turno do dia) o horário aparece sempre, como na planilha do setor
      if (txt === normal && c.shift !== "rodizio" && c.shift !== "dia" && c.shift !== "cobertura") return { text: "" };
      const col = HOUR_COLORS[txt];
      return { text: txt, bg: col?.[0] ?? "FFDDEBF7", fg: col?.[1] ?? "FF000000", bold: true, merge: c.shift === "rodizio" || c.shift === "cobertura" ? txt : undefined };
    };
    const vals = days.map(cellOf);
    for (let j = 0; j < days.length; j++) {
      const v = vals[j];
      // faixa mesclada para dias seguidos no mesmo turno do rodízio
      let k = j;
      if (v.merge) while (k + 1 < days.length && vals[k + 1].merge === v.merge) k++;
      if (k > j) ws.mergeCells(r, C0 + j, r, C0 + k);
      const cell = ws.getCell(r, C0 + j);
      cell.value = v.text;
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.font = { size: 10, bold: v.bold, color: { argb: v.fg ?? "FF000000" } };
      if (v.bg) cell.fill = fill(v.bg);
      for (let x = j; x <= k; x++) ws.getCell(r, C0 + x).border = border;
      j = k;
    }
    ws.getRow(r).height = 17;
  });

  // legenda e feriados do período
  const lr = 4 + people.length + 1;
  ws.getCell(lr, 1).value = "Legenda";
  ws.getCell(lr, 1).font = { bold: true, color: { argb: "FF0B1F44" } };
  const legend: [string, string, string, string][] = [
    ["F", "folga", "FFFFFFFF", "FF1F3FE0"],
    ["", "horário normal (coluna Horários)", "FFFFFFFF", "FF000000"],
    ["14-20", "rodízio do fim do dia", HOUR_COLORS["14-20"][0], HOUR_COLORS["14-20"][1]],
    ["13-19", "cobre o horário de quem está no rodízio", HOUR_COLORS["13-19"][0], HOUR_COLORS["13-19"][1]],
    ["8-14", "outro horário no dia (ex.: sábado)", HOUR_COLORS["8-14"][0], HOUR_COLORS["8-14"][1]],
    ["", "feriado (dia em verde)", "FF70AD47", "FF000000"],
  ];
  legend.forEach(([k, txt, bg, fg], i) => {
    const c = ws.getCell(lr + 1 + i, 2);
    c.value = k;
    c.fill = fill(bg);
    c.font = { bold: true, size: 10, color: { argb: fg } };
    c.alignment = { horizontal: "center" };
    c.border = border;
    const d = ws.getCell(lr + 1 + i, C0);
    d.value = txt;
    d.font = { size: 10, color: { argb: "FF475569" } };
  });
  const hols = days.filter((d) => holidays.has(d));
  if (hols.length) {
    const hr = lr + 1 + legend.length + 1;
    ws.getCell(hr, 1).value = "Feriados";
    ws.getCell(hr, 1).font = { bold: true, color: { argb: "FF0B1F44" } };
    hols.forEach((d, i) => {
      ws.getCell(hr + 1 + i, 1).value = `${brShort(d)} ${WEEKDAY_LOWER[weekday(d)]}`;
      ws.getCell(hr + 1 + i, 2).value = holidays.get(d) ?? "";
      ws.getCell(hr + 1 + i, 2).font = { size: 10, color: { argb: "FF475569" } };
    });
  }

  ws.getColumn(1).width = 20;
  ws.getColumn(2).width = 9;
  for (let j = 0; j < days.length; j++) ws.getColumn(C0 + j).width = 5.6;
}

export async function exportExcel(s: Schedule, employees: Employee[], settings: Settings) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Escala Certa";
  monthGrid(wb, s, employees, settings);
  const days = scheduleDays(s);
  for (let w = 0; w < s.weeks; w++) {
    const wd = days.slice(w * 7, w * 7 + 7);
    const sheet = wb.addWorksheet(`Semana ${w + 1} (${brShort(wd[0]).replace("/", "-")})`, {
      properties: { tabColor: { argb: "FF93C5FD" } },
      views: [{ state: "frozen", xSplit: 2, ySplit: 3 }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
    });
    sheet.mergeCells(1, 1, 1, 10);
    sheet.getCell(1, 1).value = `${settings.storeName} · Escala 5x2 · ${brDate(wd[0])} a ${brDate(wd[6])}`;
    sheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF0B1F44" } };
    const header = ["Colaborador", "Função", ...wd.map((d) => `${WEEKDAY_SHORT[weekday(d)]} ${brShort(d)}`), "Horas"];
    const h = sheet.getRow(3);
    h.values = header;
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1F44" } };
      c.alignment = { horizontal: "center", vertical: "middle" };
    });
    rows(s, employees).forEach(({ e }, i) => {
      const row = s.assignments[e.id];
      const total = wd.reduce((sum, d) => sum + cellHours(row[d]), 0);
      const r = sheet.getRow(4 + i);
      r.values = [e.name, e.role, ...wd.map((d) => cellText(row[d])), hoursLabel(total)];
      wd.forEach((d, j) => {
        const c = r.getCell(3 + j);
        c.alignment = { horizontal: "center" };
        const st = row[d]?.status;
        const color = st === "folga" ? "FFFFFFFF" : st === "ausencia" ? "FFFFF7E6" : st === "feriado" ? "FFF1F5F9" : st === "fechado" ? "FFF8FAFC" : st === "trabalho" ? "FFEFF6FF" : undefined;
        if (color) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
        if (st === "folga") c.font = { bold: true, color: { argb: "FF64748B" } };
      });
    });
    sheet.columns.forEach((col, i) => (col.width = i === 0 ? 26 : i === 1 ? 18 : 14));
  }
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  return { blob, filename: `${fileBase(s, settings)}.xlsx` };
}

export async function exportPdf(s: Schedule, employees: Employee[], settings: Settings) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const days = scheduleDays(s);
  for (let w = 0; w < s.weeks; w++) {
    if (w > 0) doc.addPage();
    const wd = days.slice(w * 7, w * 7 + 7);
    doc.setFillColor(11, 27, 51);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text(`${settings.storeName} · Escala 5x2`, 32, 34);
    doc.setFontSize(10);
    doc.text(`Semana ${w + 1} de ${s.weeks} · ${brDate(wd[0])} a ${brDate(wd[6])}`, doc.internal.pageSize.getWidth() - 32, 34, { align: "right" });
    const body = rows(s, employees).map(({ e }) => {
      const row = s.assignments[e.id];
      const total = wd.reduce((sum, d) => sum + cellHours(row[d]), 0);
      return [`${e.name}\n${e.role}`, ...wd.map((d) => cellText(row[d])), hoursLabel(total)];
    });
    autoTable(doc, {
      startY: 76,
      head: [["Colaborador", ...wd.map((d) => `${WEEKDAY_SHORT[weekday(d)]}\n${brShort(d)}`), "Horas"]],
      body,
      styles: { fontSize: 8.5, halign: "center", valign: "middle", cellPadding: 5 },
      columnStyles: { 0: { halign: "left", cellWidth: 150 } },
      headStyles: { fillColor: [11, 31, 68], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const t = String(data.cell.raw ?? "");
        if (t === "FOLGA") {
          data.cell.styles.fillColor = [255, 255, 255];
          data.cell.styles.textColor = [100, 116, 139];
          data.cell.styles.fontStyle = "bold";
        } else if (/FÉRIAS|ATESTADO|LICENÇA|AUSENTE|FOLGA EXTRA/.test(t)) {
          data.cell.styles.fillColor = [255, 247, 230];
          data.cell.styles.textColor = [180, 83, 9];
        }
      },
    });
    doc.setTextColor(120);
    doc.setFontSize(8);
    doc.text(
      `Gerado por Escala Certa em ${new Date().toLocaleString("pt-BR")} · Regras: EC 141/2026 (2 folgas semanais, ${settings.weeklyLimit}h/semana), CLT arts. 66, 71 e 386, Lei 10.101/2000 art. 6º.`,
      32,
      doc.internal.pageSize.getHeight() - 20,
    );
  }
  const blob = doc.output("blob");
  return { blob, filename: `${fileBase(s, settings)}.pdf` };
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Texto curto da escala para WhatsApp/e-mail */
export function scheduleText(s: Schedule, employees: Employee[], settings: Settings, week = 0): string {
  const days = scheduleDays(s).slice(week * 7, week * 7 + 7);
  const lines = [`*${settings.storeName} · Escala 5x2*`, `Semana de ${brDate(days[0])} a ${brDate(days[6])}`, ""];
  for (const d of days) {
    const on = employees.filter((e) => e.active && s.assignments[e.id]?.[d]?.status === "trabalho");
    const off = employees.filter((e) => e.active && ["folga", "feriado"].includes(s.assignments[e.id]?.[d]?.status ?? ""));
    lines.push(`*${WEEKDAY_SHORT[weekday(d)]} ${brShort(d)}*`);
    if (on.length) lines.push(...on.map((e) => `  • ${e.name.split(" ")[0]} ${cellText(s.assignments[e.id][d])}`));
    if (off.length) lines.push(`  Folga: ${off.map((e) => e.name.split(" ")[0]).join(", ")}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function whatsappUrl(text: string, phone?: string) {
  const p = phone?.replace(/\D/g, "");
  return `https://wa.me/${p ? (p.startsWith("55") ? p : "55" + p) : ""}?text=${encodeURIComponent(text)}`;
}

export function mailtoUrl(to: string[], subject: string, body: string) {
  return `mailto:${to.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\*/g, ""))}`;
}

/** Usa o compartilhamento nativo (celular) com o arquivo anexado, quando disponível */
export async function shareFile(blob: Blob, filename: string, text: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type });
  if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename, text });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
