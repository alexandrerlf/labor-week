"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarOff, Pencil, Plus, Search, Trash2, UserPlus, Users } from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Segmented } from "@/components/ui";
import { newEmployee, sectorTemplate } from "@/lib/defaults";
import { brDate, hoursLabel, todayLocal, WEEKDAY_SHORT } from "@/lib/dates";
import { uid } from "@/lib/generator";
import { hasFixedHours, windowHours } from "@/lib/rotation";
import { useStore } from "@/lib/store";
import type { Absence, AbsenceType, Employee, Weekday } from "@/lib/types";

const ABS: { value: AbsenceType; label: string }[] = [
  { value: "ferias", label: "Férias" },
  { value: "atestado", label: "Atestado" },
  { value: "licenca", label: "Licença" },
  { value: "folga_extra", label: "Folga extra / banco" },
  { value: "outro", label: "Outro" },
];
const absLabel = (t: AbsenceType) => ABS.find((a) => a.value === t)?.label ?? t;

// rascunho do formulário: se a página fechar no meio do cadastro, ele volta na próxima visita
const DRAFT_KEY = "escala-certa:rascunho-pessoa";
const readDraft = (): Employee | null => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Employee) : null;
  } catch {
    return null;
  }
};
const writeDraft = (e: Employee | null) => {
  try {
    if (e) localStorage.setItem(DRAFT_KEY, JSON.stringify(e));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {}
};

export default function EquipePage() {
  const { ws, update } = useStore();
  const [editing, setEditing] = useState<Employee | null>(null);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const draft = readDraft();
    if (!draft) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reabre o rascunho salvo no aparelho
    setEditing(draft);
    setRestored(true);
  }, []);
  const closeForm = () => {
    writeDraft(null);
    setRestored(false);
    setEditing(null);
  };
  const [q, setQ] = useState("");
  const today = todayLocal();

  const list = useMemo(
    () => ws.employees.filter((e) => `${e.name} ${e.role}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
    [ws.employees, q],
  );

  const save = (e: Employee) => {
    update((w) => {
      const exists = w.employees.some((x) => x.id === e.id);
      return { ...w, employees: exists ? w.employees.map((x) => (x.id === e.id ? e : x)) : [...w.employees, e] };
    });
    closeForm();
  };
  const remove = (id: string) => {
    if (!confirm("Remover esta pessoa da equipe?")) return;
    update((w) => ({ ...w, employees: w.employees.filter((x) => x.id !== id) }));
    closeForm();
  };

  const daily = (e: Employee) => (hasFixedHours(e) ? windowHours(e.fixedStart!, e.fixedEnd!) : e.dailyHours);
  const weekly = (e: Employee) => Math.min(daily(e), ws.settings.dailyLimit) * 5;
  const loadSector = () => {
    if (ws.employees.length && !confirm("Substituir a equipe e o horário de funcionamento pelo modelo do setor (8 pessoas, seg a sex, 8h às 20h)?")) return;
    const t = sectorTemplate();
    update((w) => ({ ...w, employees: t.employees, settings: { ...w.settings, ...t.settings } }));
  };

  return (
    <>
      <PageHeader
        title="Equipe"
        subtitle="Cadastre cada pessoa com a jornada diária, folgas preferidas e ausências. O gerador usa esses dados para montar a escala 5x2."
        actions={
          <>
            <Button variant="secondary" onClick={loadSector}>Modelo do setor (horário fixo)</Button>
            <Button icon={<UserPlus size={16} />} onClick={() => setEditing(newEmployee())}>
              Adicionar pessoa
            </Button>
          </>
        }
      />

      {ws.employees.length === 0 ? (
        <EmptyState
          icon={<Users size={24} />}
          title="Nenhuma pessoa cadastrada"
          text="Comece pelo modelo do setor, com as 8 pessoas e os horários já preenchidos, ou adicione cada pessoa."
          action={
            <>
              <Button variant="secondary" onClick={loadSector}>Usar modelo do setor</Button>
              <Button icon={<Plus size={16} />} onClick={() => setEditing(newEmployee())}>Adicionar pessoa</Button>
            </>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-4 py-2.5 md:px-5">
            <Search size={16} className="text-slate-400" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou função" aria-label="Buscar pessoa" className="h-9 flex-1 bg-transparent text-sm text-ink-900 outline-none placeholder:text-slate-400" />
            <Badge tone="brand"><span className="num">{ws.employees.filter((e) => e.active).length}</span> ativos</Badge>
          </div>
          <div className="divide-y divide-line">
            {list.map((e) => {
              const current = e.absences.find((a) => today >= a.start && today <= a.end);
              const next = e.absences.filter((a) => a.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
              return (
                <button key={e.id} onClick={() => setEditing(e)} className={`group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-muted md:gap-4 md:px-5 ${e.active ? "" : "opacity-55"}`}>
                  <Avatar name={e.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-900">{e.name}</span>
                      {!e.active && <Badge>Inativo</Badge>}
                      {e.rotatesLate && <Badge tone="brand">Rodízio do fim do dia</Badge>}
                      {e.lateCoveredBy && ws.employees.some((x) => x.id === e.lateCoveredBy) && <Badge>Coberta por {ws.employees.find((x) => x.id === e.lateCoveredBy)!.name.split(" ")[0]}</Badge>}
                      {e.worksHolidays === false && <Badge>Sem feriados</Badge>}
                      {current && <Badge tone="warn">{absLabel(current.type)} até {brDate(current.end)}</Badge>}
                    </div>
                    <div className="mt-0.5 text-[13px] text-neutral-600">
                      {e.role} · {hasFixedHours(e) ? <span className="num">{e.fixedStart}–{e.fixedEnd}</span> : `${hoursLabel(e.dailyHours)}/dia`} · {hoursLabel(weekly(e))}/semana
                      {e.preferredOff.length > 0 && <> · prefere folga {e.preferredOff.map((d) => WEEKDAY_SHORT[d]).join(", ")}</>}
                    </div>
                  </div>
                  {next && !current && (
                    <span className="hidden items-center gap-1.5 text-xs text-neutral-600 md:flex">
                      <CalendarOff size={14} /> {absLabel(next.type)} em {brDate(next.start)}
                    </span>
                  )}
                  <Pencil size={16} className="text-slate-300 transition-colors group-hover:text-brand-600" />
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {editing && (
        <EmployeeForm
          initial={editing}
          dailyLimit={ws.settings.dailyLimit}
          isNew={!ws.employees.some((x) => x.id === editing.id)}
          restored={restored}
          others={ws.employees.filter((x) => x.active && x.id !== editing.id)}
          onClose={closeForm}
          onSave={save}
          onDelete={() => remove(editing.id)}
        />
      )}
    </>
  );
}

function EmployeeForm({ initial, isNew, dailyLimit, restored, others = [], onClose, onSave, onDelete }: { initial: Employee; isNew: boolean; dailyLimit: number; restored?: boolean; others?: Employee[]; onClose: () => void; onSave: (e: Employee) => void; onDelete: () => void }) {
  const [e, setE] = useState<Employee>(initial);
  const dirty = JSON.stringify(e) !== JSON.stringify(initial) || !!restored;
  useEffect(() => {
    if (dirty) writeDraft(e);
  }, [e, dirty]);
  const cancel = () => {
    if ((dirty || absTouched) && !confirm("Descartar as alterações desta pessoa?")) return;
    onClose();
  };
  const [abs, setAbs] = useState<Absence>({ id: uid(), type: "ferias", start: todayLocal(), end: todayLocal() });
  // ausência preenchida mas ainda não adicionada à lista: entra junto ao salvar, para não se perder
  const [absTouched, setAbsTouched] = useState(false);
  const editAbs = (a: Absence) => {
    setAbs(a);
    setAbsTouched(true);
  };
  const withPendingAbsence = (list: Absence[]) =>
    absTouched && abs.start && abs.end && !list.some((x) => x.type === abs.type && x.start === abs.start && x.end === abs.end) ? [...list, abs] : list;
  const set = <K extends keyof Employee>(k: K, v: Employee[K]) => setE((x) => ({ ...x, [k]: v }));
  const preset = [6, 8, 8.4].includes(e.dailyHours) ? e.dailyHours : -1;
  const toggleDay = (d: Weekday) => set("preferredOff", e.preferredOff.includes(d) ? e.preferredOff.filter((x) => x !== d) : [...e.preferredOff, d]);

  return (
    <Modal
      open
      wide
      onClose={cancel}
      title={isNew ? "Nova pessoa" : `Editar ${initial.name}`}
      footer={
        <>
          {!isNew && <Button variant="danger" icon={<Trash2 size={15} />} onClick={onDelete} className="mr-auto">Remover</Button>}
          <Button variant="secondary" onClick={cancel}>Cancelar</Button>
          <Button
            disabled={!e.name.trim() || !!e.fixedStart !== !!e.fixedEnd}
            onClick={() => {
              const fixed = e.fixedStart && e.fixedEnd ? Math.min(windowHours(e.fixedStart, e.fixedEnd), dailyLimit) : null;
              onSave({ ...e, name: e.name.trim(), dailyHours: fixed ?? e.dailyHours, fixedStart: e.fixedStart || undefined, fixedEnd: e.fixedEnd || undefined, absences: withPendingAbsence(e.absences) });
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      {restored && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-brand-700">Recuperamos o que você estava preenchendo antes de a página fechar. Confira e salve.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Nome completo">
          <input autoFocus className="input" value={e.name} onChange={(x) => set("name", x.target.value)} placeholder="Ex.: Maria da Silva" />
        </Field>
        <Field label="Função">
          <input className="input" value={e.role} onChange={(x) => set("role", x.target.value)} placeholder="Vendedor(a), Caixa, Estoquista…" />
        </Field>
        <Field label="Jornada diária" hint={`Semana 5x2: ${hoursLabel(Math.min(e.dailyHours, dailyLimit) * 5)}. Intervalo: ${e.dailyHours > 6 ? "1h" : e.dailyHours > 4 ? "15 min" : "não obrigatório"} (CLT art. 71).`}>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={preset}
              onChange={(v) => v > 0 && set("dailyHours", v)}
              options={[
                { value: 6, label: "6h" },
                { value: 8, label: "8h" },
                { value: 8.4, label: "8h24" },
                { value: -1, label: "Outra" },
              ]}
            />
            {preset === -1 && (
              <input type="number" min={1} max={dailyLimit} step={0.5} className="input w-24" value={e.dailyHours} onChange={(x) => set("dailyHours", Number(x.target.value) || 1)} />
            )}
          </div>
          {e.dailyHours > dailyLimit && <span className="mt-1.5 block text-xs text-bad-600">Acima do limite diário configurado ({hoursLabel(dailyLimit)}). O gerador vai limitar.</span>}
        </Field>
        <Field label="Sexo" hint="Usado só para a regra de domingos: mulheres têm revezamento quinzenal (CLT art. 386).">
          <Segmented value={e.gender} onChange={(v) => set("gender", v)} options={[{ value: "F", label: "Feminino" }, { value: "M", label: "Masculino" }, { value: "O", label: "Outro" }]} />
        </Field>
        <Field label="Folgas preferidas" hint="O gerador tenta dar folga nesses dias, se a cobertura permitir.">
          <div className="flex flex-wrap gap-1.5">
            {([1, 2, 3, 4, 5, 6, 0] as Weekday[]).map((d) => (
              <button key={d} type="button" onClick={() => toggleDay(d)} className={`h-9 w-11 rounded-lg border text-xs font-medium transition ${e.preferredOff.includes(d) ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-slate-600 hover:border-slate-300"}`}>
                {WEEKDAY_SHORT[d]}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Turno preferido">
          <select className="input" value={e.preferredShift ?? ""} onChange={(x) => set("preferredShift", x.target.value as Employee["preferredShift"])}>
            <option value="">Rodízio automático</option>
            <option value="abertura">Abertura</option>
            <option value="intermediario">Intermediário</option>
            <option value="fechamento">Fechamento</option>
          </select>
        </Field>
        <Field label="Horário fixo (opcional)" hint="Preencha se a pessoa tem sempre o mesmo horário (ex.: 08:00 às 14:00). Substitui o turno.">
          <div className="flex items-center gap-2">
            <input type="time" className="input min-w-0 flex-1" value={e.fixedStart ?? ""} onChange={(x) => set("fixedStart", x.target.value)} aria-label="Entrada" />
            <span className="text-xs text-slate-400">às</span>
            <input type="time" className="input min-w-0 flex-1" value={e.fixedEnd ?? ""} onChange={(x) => set("fixedEnd", x.target.value)} aria-label="Saída" />
          </div>
        </Field>
        <div className="space-y-2 pt-5">
          <label className="flex items-start gap-2 text-sm text-ink-900">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={!!e.rotatesLate} onChange={(x) => set("rotatesLate", x.target.checked)} />
            <span>Varia 1 semana no mês: entra no rodízio que cobre o fim do dia</span>
          </label>
          {e.rotatesLate && (
            <label className="ml-6 block">
              <span className="mb-1 block text-xs text-neutral-600">Na semana do rodízio, quem faz o horário normal dela/dele{e.fixedStart && e.fixedEnd ? ` (${e.fixedStart}–${e.fixedEnd})` : ""}:</span>
              <select className="input py-2" value={e.lateCoveredBy ?? ""} onChange={(x) => set("lateCoveredBy", x.target.value)}>
                <option value="">Ninguém</option>
                {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
          <label className="flex items-start gap-2 text-sm text-ink-900">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={e.worksHolidays !== false} onChange={(x) => set("worksHolidays", x.target.checked)} />
            <span>Pode trabalhar em feriados (revezamento)</span>
          </label>
        </div>
        <Field label="WhatsApp (opcional)">
          <input className="input" inputMode="tel" value={e.phone ?? ""} onChange={(x) => set("phone", x.target.value)} placeholder="(92) 9 9999-9999" />
        </Field>
        <Field label="E-mail (opcional)">
          <input className="input" type="email" value={e.email ?? ""} onChange={(x) => set("email", x.target.value)} placeholder="nome@empresa.com" />
        </Field>
      </div>

      <div className="mt-6 rounded-xl border border-line bg-surface-muted p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-ink-900">Férias e ausências</div>
            <div className="text-xs text-neutral-600">Nesses dias a pessoa não entra na escala. Depois de salvar, toque em Gerar novamente na Escala.</div>
          </div>
        </div>
        {e.absences.length > 0 && (
          <div className="mb-3 space-y-2">
            {[...e.absences].sort((a, b) => a.start.localeCompare(b.start)).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-sm">
                <span>
                  <Badge tone="warn" className="mr-2">{absLabel(a.type)}</Badge>
                  {brDate(a.start)} a {brDate(a.end)}
                </span>
                <button className="text-slate-400 hover:text-bad-600" onClick={() => set("absences", e.absences.filter((x) => x.id !== a.id))} aria-label="Remover ausência">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
          <select className="input" value={abs.type} onChange={(x) => editAbs({ ...abs, type: x.target.value as AbsenceType })}>
            {ABS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          <input type="date" className="input" value={abs.start} onChange={(x) => editAbs({ ...abs, start: x.target.value, end: abs.end < x.target.value ? x.target.value : abs.end })} aria-label="Início" />
          <input type="date" className="input" value={abs.end} min={abs.start} onChange={(x) => editAbs({ ...abs, end: x.target.value })} aria-label="Fim" />
          <Button variant="secondary" icon={<Plus size={15} />} onClick={() => { set("absences", [...e.absences, abs]); setAbs({ ...abs, id: uid() }); setAbsTouched(false); }}>
            Adicionar
          </Button>
        </div>
      </div>

      <label className="mt-5 flex items-center gap-2 text-sm text-ink-900">
        <input type="checkbox" checked={e.active} onChange={(x) => set("active", x.target.checked)} className="h-4 w-4 accent-brand-600" />
        Ativo na escala
      </label>
    </Modal>
  );
}
