import { addDays, mondayOf, todayLocal } from "./dates";
import { defaultShifts, uid } from "./generator";
import { LEGAL } from "./rules";
import type { Employee, Settings, Workspace } from "./types";

export function defaultSettings(stable = false): Settings {
  const openTime = "09:00";
  const closeTime = "21:00";
  return {
    storeName: "Minha loja",
    managerName: "",
    weeklyLimit: !stable && todayLocal() >= LEGAL.phase2Start ? 40 : 42,
    dailyLimit: 8,
    openDays: [0, 1, 2, 3, 4, 5, 6],
    openTime,
    closeTime,
    minStaff: [3, 3, 3, 3, 3, 4, 4],
    shifts: defaultShifts(openTime, closeTime),
    sundayEveryWeeks: 3,
    womenFortnightlySunday: true,
    preferConsecutiveOff: true,
    lateShiftStart: "14:00",
    lateShiftEnd: closeTime,
    dayHours: {},
    holidayRegion: "manaus",
    holidays: [],
    skippedHolidays: [],
    holidayShifts: [
      { start: "08:00", end: "14:00" },
      { start: "12:00", end: "18:00" },
    ],
  };
}

export function newEmployee(partial: Partial<Employee> = {}): Employee {
  return {
    id: uid(),
    name: "",
    role: "Vendedor(a)",
    gender: "F",
    dailyHours: 8,
    preferredOff: [],
    preferredShift: "",
    absences: [],
    active: true,
    ...partial,
  };
}

export function demoEmployees(): Employee[] {
  const base = mondayOf(todayLocal());
  const people: [string, string, Employee["gender"], number][] = [
    ["Ana Souza", "Vendedora", "F", 8],
    ["Bruno Lima", "Vendedor", "M", 8],
    ["Carla Mendes", "Caixa", "F", 8],
    ["Diego Ferreira", "Estoquista", "M", 8],
    ["Elaine Rocha", "Vendedora", "F", 6],
    ["Fábio Nunes", "Vendedor", "M", 8],
    ["Gabriela Alves", "Fiscal de caixa", "F", 8],
    ["Henrique Costa", "Vendedor", "M", 6],
  ];
  return people.map(([name, role, gender, dailyHours], i) =>
    newEmployee({
      name,
      role,
      gender,
      dailyHours,
      preferredOff: i === 1 ? [3] : [],
      absences:
        i === 2
          ? [{ id: uid(), type: "ferias", start: addDays(base, 14), end: addDays(base, 27) }]
          : [],
    }),
  );
}

export function emptyWorkspace(stable = false): Workspace {
  return {
    version: 1,
    settings: defaultSettings(stable),
    employees: [],
    schedules: [],
    activeScheduleId: null,
    updatedAt: stable ? "" : new Date().toISOString(),
  };
}

/**
 * Modelo de setor com horário fixo por pessoa: segunda a sexta das 8h às 20h e sábado das 8h às 18h.
 * A faixa das 14h às 20h não tem ninguém fixo; quem "varia 1 semana no mês" entra no rodízio.
 * Sábado: 4 pessoas (8–14, 9–15, 11–17 e 12–18 com Isaac ou Dallyne), em equipes alternadas.
 * Cada pessoa trabalha 5 dias e folga 2 (domingo + sábado, ou domingo + 1 dia útil quando trabalha o sábado).
 * Em feriados trabalham 2 pessoas, em revezamento: uma das 8h às 14h e outra das 12h às 18h.
 */
export function sectorTemplate(): { settings: Partial<Settings>; employees: Employee[] } {
  const people: [string, string, string, boolean][] = [
    ["Helena", "08:00", "14:00", false],
    ["Emanuela", "08:00", "14:00", true],
    ["Carla", "08:00", "14:00", true],
    ["Monaliza", "09:00", "15:00", false],
    ["Michelly", "09:00", "15:00", true],
    ["Dallyne", "10:00", "16:00", false],
    ["Isaac", "11:00", "17:00", true],
    ["Thais", "13:00", "19:00", true],
  ];
  const employees = people.map(([name, fixedStart, fixedEnd, rotatesLate]) =>
    newEmployee({ name, role: "Atendimento", gender: name === "Isaac" ? "M" : "F", dailyHours: 6, fixedStart, fixedEnd, rotatesLate }),
  );
  const idOf = (name: string) => employees.find((e) => e.name === name)!.id;
  const openTime = "08:00";
  const closeTime = "20:00";
  return {
    settings: {
      openDays: [1, 2, 3, 4, 5, 6],
      openTime,
      closeTime,
      // sábado: 4 pessoas, uma por turno; 12–18h só Isaac ou Dallyne; quem trabalhou num sábado folga no seguinte
      dayHours: {
        6: {
          start: "08:00",
          end: "18:00",
          alternate: true,
          shifts: [
            { start: "08:00", end: "14:00" },
            { start: "09:00", end: "15:00" },
            { start: "11:00", end: "17:00" },
            { start: "12:00", end: "18:00", eligible: [idOf("Isaac"), idOf("Dallyne")] },
          ],
        },
      },
      minStaff: [0, 6, 6, 6, 6, 6, 4],
      shifts: defaultShifts(openTime, closeTime),
      lateShiftStart: "14:00",
      lateShiftEnd: closeTime,
      holidayShifts: [
        { start: "08:00", end: "14:00" },
        { start: "12:00", end: "18:00" },
      ],
      holidayRegion: "manaus",
    },
    employees,
  };
}
