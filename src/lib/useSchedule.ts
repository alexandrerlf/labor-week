"use client";

import { useMemo } from "react";
import { complianceScore, validate } from "./rules";
import { useStore } from "./store";

export function useActiveSchedule() {
  const { ws } = useStore();
  const schedule = ws.schedules.find((s) => s.id === ws.activeScheduleId) ?? ws.schedules[0] ?? null;
  const violations = useMemo(() => (schedule ? validate(schedule, ws.employees, ws.settings) : []), [schedule, ws.employees, ws.settings]);
  const score = useMemo(() => complianceScore(violations), [violations]);
  return { schedule, violations, score };
}
