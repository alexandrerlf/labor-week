export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = domingo

export type Gender = "F" | "M" | "O";

export type AbsenceType = "ferias" | "atestado" | "licenca" | "folga_extra" | "outro";

export interface Absence {
  id: string;
  type: AbsenceType;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD (inclusivo)
  note?: string;
}

export type ShiftId = "abertura" | "intermediario" | "fechamento";
/** Turnos especiais: horário fixo da pessoa e a semana do rodízio de fim do dia */
export type CellShift = ShiftId | "fixo" | "rodizio" | "feriado" | "dia" | "cobertura";

export type HolidayRegion = "manaus" | "nacional" | "nenhum";

export interface Holiday {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  gender: Gender;
  /** Horas de trabalho efetivo por dia (sem o intervalo). Ex.: 6, 8, 8.4 */
  dailyHours: number;
  /** Dias de folga preferidos (o gerador tenta respeitar) */
  preferredOff: Weekday[];
  /** Turno preferido; se vazio o gerador faz rodízio semanal */
  preferredShift?: ShiftId | "";
  absences: Absence[];
  /** Horário fixo (ex.: 08:00–14:00). Quando preenchido, substitui os turnos da loja. */
  fixedStart?: string;
  fixedEnd?: string;
  /** Entra no rodízio do fim do dia: 1 semana por vez cobre o horário de fechamento */
  rotatesLate?: boolean;
  /** Quem cobre o horário normal desta pessoa na semana em que ela está no rodízio (id; "" = ninguém) */
  lateCoveredBy?: string;
  /** Pode ser escalada em feriados (padrão: sim) */
  worksHolidays?: boolean;
  active: boolean;
  phone?: string;
  email?: string;
}

export interface ShiftDef {
  id: ShiftId;
  label: string;
  start: string; // HH:MM
}

export interface Settings {
  storeName: string;
  managerName: string;
  /** Limite semanal vigente: 42h (16/12/2026 a 15/12/2027) ou 40h (a partir de 16/12/2027) */
  weeklyLimit: number;
  /** Jornada diária máxima permitida (8h, ou 8,4h = 8h24 na transição com acordo/liminar) */
  dailyLimit: number;
  /** Dias em que a loja abre */
  openDays: Weekday[];
  openTime: string;
  closeTime: string;
  /** Mínimo de pessoas por dia da semana (índice 0 = domingo) */
  minStaff: number[];
  shifts: ShiftDef[];
  /** Comércio: domingo de folga ao menos 1x a cada N semanas (Lei 10.101/2000, art. 6º) */
  sundayEveryWeeks: number;
  /** Mulheres: revezamento quinzenal de domingos (CLT, art. 386) */
  womenFortnightlySunday: boolean;
  /** Preferir as duas folgas em dias seguidos */
  preferConsecutiveOff: boolean;
  /** Dias em que a folga da semana pode cair (ex.: de terça a sexta). Vazio ou ausente = qualquer dia. */
  allowedOffDays?: Weekday[];
  /** Faixa coberta pelo rodízio semanal (ex.: 14:00–20:00) */
  lateShiftStart: string;
  lateShiftEnd: string;
  /** Horário diferente em dias específicos (ex.: sábado 08:00–18:00). Chave = dia da semana (0 = domingo). */
  dayHours: Partial<Record<number, DayHours>>;
  /** Feriados: um turno por pessoa escalada (ex.: 08:00–14:00 e 12:00–18:00), em revezamento */
  /** Calendário automático de feriados */
  holidayRegion: HolidayRegion;
  /** Feriados extras cadastrados à mão (ex.: ponte, feriado decretado no ano) */
  holidays: Holiday[];
  /** Datas de feriados automáticos que o gestor decidiu ignorar */
  skippedHolidays: string[];
  holidayShifts: TimeWindow[];
}

export interface TimeWindow {
  start: string; // HH:MM
  end: string; // HH:MM
  /** Só estas pessoas podem fazer este turno (ids). Vazio = qualquer pessoa. */
  eligible?: string[];
}

/** Horário especial de um dia da semana. Com `shifts`, quem trabalha no dia é dividido entre esses turnos. */
export interface DayHours extends TimeWindow {
  /** Uma pessoa por turno neste dia (ex.: sábado 8–14, 9–15, 11–17 e 12–18) */
  shifts?: TimeWindow[];
  /** Quem trabalhou neste dia na semana anterior folga nele nesta semana (equipes alternadas) */
  alternate?: boolean;
}

export type CellStatus = "trabalho" | "folga" | "ausencia" | "fechado" | "feriado";

export interface Cell {
  status: CellStatus;
  shift?: CellShift;
  start?: string;
  end?: string;
  hours?: number;
  absenceType?: AbsenceType;
  locked?: boolean;
}

export interface Schedule {
  id: string;
  name: string;
  startDate: string; // segunda-feira YYYY-MM-DD
  weeks: number;
  createdAt: string;
  updatedAt: string;
  /** assignments[employeeId][YYYY-MM-DD] */
  assignments: Record<string, Record<string, Cell>>;
}

export interface Workspace {
  version: 1;
  settings: Settings;
  employees: Employee[];
  schedules: Schedule[];
  activeScheduleId: string | null;
  updatedAt: string;
}

export type Severity = "erro" | "alerta" | "info";

export interface Violation {
  severity: Severity;
  code: string;
  message: string;
  employeeId?: string;
  date?: string;
}
