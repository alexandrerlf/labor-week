"use client";

import { brDate, brShort, hoursLabel, WEEKDAY_SHORT, weekday } from "./dates";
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

export async function exportExcel(s: Schedule, employees: Employee[], settings: Settings) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Escala Certa";
  const days = scheduleDays(s);
  for (let w = 0; w < s.weeks; w++) {
    const wd = days.slice(w * 7, w * 7 + 7);
    const sheet = wb.addWorksheet(`Semana ${w + 1} (${brShort(wd[0]).replace("/", "-")})`, {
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
          data.cell.styles.textColor = [161, 98, 7];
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
