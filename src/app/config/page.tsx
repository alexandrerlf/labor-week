"use client";

import { useRef, useState } from "react";
import { Cloud, Download, LogOut, RotateCcw, Upload } from "lucide-react";
import { Badge, Button, Card, Field, PageHeader, Segmented } from "@/components/ui";
import { emptyWorkspace } from "@/lib/defaults";
import { WEEKDAY_SHORT } from "@/lib/dates";
import { defaultShifts } from "@/lib/generator";
import { LEGAL } from "@/lib/rules";
import { useStore } from "@/lib/store";
import type { Settings, Weekday, Workspace } from "@/lib/types";

export default function ConfigPage() {
  const { ws, update, replace, cloudEnabled, session, signIn, signOut, sync } = useStore();
  const s = ws.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((w) => ({ ...w, settings: { ...w.settings, [k]: v } }));
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const days: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

  return (
    <>
      <PageHeader eyebrow="Ajustes" title="Loja e regras" subtitle="Horário da loja, mínimo de pessoas por dia e a fase da regra 5x2." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="space-y-4 p-6">
          <div className="font-semibold text-ink-900">Loja</div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nome da loja"><input className="input" value={s.storeName} onChange={(e) => set("storeName", e.target.value)} placeholder="Ex.: Loja Shopping Ponta Negra" /></Field>
            <Field label="Gestor(a)"><input className="input" value={s.managerName} onChange={(e) => set("managerName", e.target.value)} /></Field>
            <Field label="Abre às"><input type="time" className="input" value={s.openTime} onChange={(e) => update((w) => ({ ...w, settings: { ...w.settings, openTime: e.target.value, shifts: defaultShifts(e.target.value, w.settings.closeTime) } }))} /></Field>
            <Field label="Fecha às"><input type="time" className="input" value={s.closeTime} onChange={(e) => update((w) => ({ ...w, settings: { ...w.settings, closeTime: e.target.value, shifts: defaultShifts(w.settings.openTime, e.target.value) } }))} /></Field>
          </div>
          <Field label="Dias de funcionamento e mínimo de pessoas" hint="O gerador evita deixar o dia abaixo do mínimo.">
            <div className="grid grid-cols-7 gap-1.5">
              {days.map((d) => {
                const open = s.openDays.includes(d);
                return (
                  <div key={d} className={`rounded-xl border p-2 text-center ${open ? "border-ink-900/20 bg-white" : "border-line bg-slate-50 opacity-60"}`}>
                    <button type="button" className={`w-full text-xs font-semibold ${open ? "text-ink-900" : "text-slate-400"}`} onClick={() => set("openDays", open ? s.openDays.filter((x) => x !== d) : [...s.openDays, d])}>{WEEKDAY_SHORT[d]}</button>
                    <input type="number" min={0} max={99} disabled={!open} className="tabular mt-1 w-full rounded-lg bg-slate-50 py-1 text-center text-sm outline-none" value={s.minStaff[d]} onChange={(e) => { const m = [...s.minStaff]; m[d] = Number(e.target.value) || 0; set("minStaff", m); }} aria-label={`Mínimo ${WEEKDAY_SHORT[d]}`} />
                  </div>
                );
              })}
            </div>
          </Field>
          <Field label="Turnos" hint="Início de cada turno. O fim é calculado pela jornada de cada pessoa + intervalo.">
            <div className="grid grid-cols-3 gap-2">
              {s.shifts.map((sh, i) => (
                <div key={sh.id}>
                  <div className="mb-1 text-[11px] text-slate-500">{sh.label}</div>
                  <input type="time" className="input" value={sh.start} onChange={(e) => { const arr = [...s.shifts]; arr[i] = { ...sh, start: e.target.value }; set("shifts", arr); }} />
                </div>
              ))}
            </div>
          </Field>
        </Card>

        <Card className="space-y-5 p-6">
          <div className="font-semibold text-ink-900">Regra da jornada</div>
          <Field label="Limite semanal" hint={`42h de 16/12/2026 a 15/12/2027; 40h a partir de ${LEGAL.phase2Start.split("-").reverse().join("/")}. O app aplica 40h automaticamente nas semanas depois dessa data.`}>
            <Segmented value={s.weeklyLimit} onChange={(v) => set("weeklyLimit", v)} options={[{ value: 42, label: "42h (transição)" }, { value: 40, label: "40h" }]} />
          </Field>
          <Field label="Limite diário" hint="8h24 só com acordo/convenção coletiva ou pela liminar do STF, e só até 15/12/2027.">
            <Segmented value={s.dailyLimit} onChange={(v) => set("dailyLimit", v)} options={[{ value: 8, label: "8h" }, { value: 8.4, label: "8h24 (com acordo)" }]} />
          </Field>
          <Field label="Domingo de folga ao menos 1x a cada" hint="Comércio: Lei 10.101/2000, art. 6º (3 semanas). Algumas convenções pedem menos.">
            <Segmented value={s.sundayEveryWeeks} onChange={(v) => set("sundayEveryWeeks", v)} options={[{ value: 2, label: "2 semanas" }, { value: 3, label: "3 semanas" }]} />
          </Field>
          <label className="flex items-start gap-3 text-sm text-slate-600">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink-900" checked={s.womenFortnightlySunday} onChange={(e) => set("womenFortnightlySunday", e.target.checked)} />
            <span>Revezamento quinzenal de domingos para mulheres (CLT art. 386)</span>
          </label>
          <label className="flex items-start gap-3 text-sm text-slate-600">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink-900" checked={s.preferConsecutiveOff} onChange={(e) => set("preferConsecutiveOff", e.target.checked)} />
            <span>Preferir as duas folgas em dias seguidos</span>
          </label>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-ink-900"><Cloud size={17} /> Nuvem e painel ao vivo</div>
            {cloudEnabled ? <Badge tone={sync === "sincronizado" ? "ok" : "neutral"}>{sync}</Badge> : <Badge>modo local</Badge>}
          </div>
          {!cloudEnabled ? (
            <p className="text-sm text-slate-500">Os dados estão salvos só neste aparelho. Quando o Supabase for configurado, você entra com o e-mail e o painel fica sincronizado ao vivo no celular e no computador.</p>
          ) : session ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-600">Conectada como <b>{session.user.email}</b>. As mudanças aparecem em tempo real nos seus aparelhos.</p>
              <Button variant="secondary" icon={<LogOut size={15} />} onClick={signOut}>Sair</Button>
            </div>
          ) : (
            <form className="flex flex-col gap-2 md:flex-row" onSubmit={async (e) => { e.preventDefault(); const err = await signIn(email); setMsg(err ?? "Enviamos um link de acesso para o seu e-mail."); }}>
              <input className="input" type="email" required placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button type="submit">Receber link</Button>
            </form>
          )}
          {msg && <p className="text-xs text-slate-500">{msg}</p>}
        </Card>

        <Card className="space-y-4 p-6">
          <div className="font-semibold text-ink-900">Backup</div>
          <p className="text-sm text-slate-500">Baixe uma cópia de todos os dados (time, ausências e escalas) ou restaure de um arquivo.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Download size={15} />} onClick={() => {
              const blob = new Blob([JSON.stringify(ws, null, 2)], { type: "application/json" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `escala-certa-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
            }}>Baixar backup</Button>
            <Button variant="secondary" icon={<Upload size={15} />} onClick={() => file.current?.click()}>Restaurar</Button>
            <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const data = JSON.parse(await f.text()) as Workspace; if (data.version !== 1) throw new Error(); replace(data); setMsg("Backup restaurado."); } catch { setMsg("Arquivo inválido."); }
            }} />
            <Button variant="danger" icon={<RotateCcw size={15} />} onClick={() => confirm("Apagar todos os dados deste aparelho?") && replace(emptyWorkspace())}>Apagar tudo</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
