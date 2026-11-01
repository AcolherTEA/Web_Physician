"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { SoftTimeField } from "@/components/soft-time-field";
import { Button, Field, SoftSelect } from "@/components/ui";
import type { MedicationCourseType, SaveMedicationBody } from "@/lib/api/clinical";
import {
  DOSE_UNITS,
  PERIOD_OPTIONS,
  SCHEDULE_OPTIONS,
  draftToSaveBody,
  emptyPrescriptionDraft,
  formatDoseDisplay,
  plannedIntervalDoses,
  previewCourseEndsOn,
  previewCourseHint,
  scheduleModeLabel,
  suggestTimes,
  type PeriodOfDay,
  type PrescriptionDraft,
  type ScheduleMode,
} from "@/lib/medication-schedule";

type Props = {
  pending?: boolean;
  /** Prefill for edit mode. */
  initialDraft?: PrescriptionDraft;
  /** When set, submits a single medication update instead of a create queue. */
  medicationId?: string;
  submitLabel?: string;
  onSubmit: (bodies: SaveMedicationBody[], medicationId?: string) => Promise<void> | void;
  onCancel?: () => void;
};

export function PrescriptionForm({
  pending,
  initialDraft,
  medicationId,
  submitLabel,
  onSubmit,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState<PrescriptionDraft>(
    () => initialDraft ?? emptyPrescriptionDraft(),
  );
  const [queue, setQueue] = useState<PrescriptionDraft[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const editing = !!medicationId;

  useEffect(() => {
    if (initialDraft) setDraft(initialDraft);
  }, [initialDraft]);

  const suggested = useMemo(() => suggestTimes(draft), [draft]);

  function patch(partial: Partial<PrescriptionDraft>) {
    setDraft((prev) => ({ ...prev, ...partial }));
  }

  function validate(item: PrescriptionDraft) {
    if (!item.name.trim()) return "Informe o nome do medicamento.";
    if (item.courseType === "FIXED_DAYS" && (item.durationDays < 1 || item.durationDays > 3650)) {
      return "Duração deve ser entre 1 e 3650 dias.";
    }
    if (item.scheduleMode === "EVERY_N_HOURS" && (item.intervalHours < 1 || item.intervalHours > 24)) {
      return "Intervalo deve ser entre 1 e 24 horas.";
    }
    if (item.scheduleMode === "TIMES_PER_DAY" && (item.timesPerDay < 1 || item.timesPerDay > 12)) {
      return "Vezes ao dia deve ser entre 1 e 12.";
    }
    if (item.scheduleMode === "PERIODS_OF_DAY" && item.periods.length === 0) {
      return "Selecione ao menos um período do dia.";
    }
    if (item.scheduleMode === "FIXED_TIMES" && suggestTimes(item).length === 0) {
      return "Informe ao menos um horário.";
    }
    return null;
  }

  function addToQueue() {
    const err = validate(draft);
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError(null);
    setQueue((prev) => [...prev, draft]);
    setDraft(emptyPrescriptionDraft());
  }

  async function submitAll() {
    if (editing) {
      const err = validate(draft);
      if (err) {
        setLocalError(err);
        return;
      }
      setLocalError(null);
      await onSubmit([draftToSaveBody(draft)], medicationId);
      return;
    }
    const items = [...queue];
    if (draft.name.trim() || items.length === 0) {
      const err = validate(draft);
      if (err) {
        setLocalError(err);
        return;
      }
      items.push(draft);
    }
    if (!items.length) {
      setLocalError("Adicione ao menos um medicamento.");
      return;
    }
    setLocalError(null);
    const bodies = items.map((item) => draftToSaveBody(item));
    await onSubmit(bodies);
    setQueue([]);
    setDraft(emptyPrescriptionDraft());
  }

  function togglePeriod(code: PeriodOfDay) {
    setDraft((prev) => {
      const has = prev.periods.includes(code);
      return {
        ...prev,
        periods: has ? prev.periods.filter((p) => p !== code) : [...prev.periods, code],
      };
    });
  }

  return (
    <div className={`space-y-4 ${editing ? "" : "border-t border-line pt-4"}`}>
      {!editing && queue.length > 0 ? (
        <ul className="space-y-2">
          {queue.map((item) => (
            <li
              key={item.key}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line bg-primary-soft/40 px-3 py-2 text-sm"
            >
              <div>
                <p className="font-semibold text-text-strong">
                  {item.name}
                  {item.doseAmount
                    ? ` · ${formatDoseDisplay(item.doseAmount, item.doseUnit)}`
                    : ""}
                </p>
                <p className="text-xs text-muted">
                  {scheduleModeLabel(item.scheduleMode)} · {suggestTimes(item).join(", ")}
                  {item.courseType === "FIXED_DAYS"
                    ? item.scheduleMode === "EVERY_N_HOURS"
                      ? ` · ${item.durationDays} dias · ≈ ${plannedIntervalDoses(item.durationDays, item.intervalHours)} doses${
                          previewCourseEndsOn(item.startsOn, item.durationDays)
                            ? ` · previsão ${previewCourseEndsOn(item.startsOn, item.durationDays)}`
                            : ""
                        }`
                      : ` · ${item.durationDays} dias${
                          previewCourseEndsOn(item.startsOn, item.durationDays)
                            ? ` · até ${previewCourseEndsOn(item.startsOn, item.durationDays)}`
                            : ""
                        }`
                    : " · contínuo"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                className="!px-2 !py-1"
                onClick={() => setQueue((prev) => prev.filter((q) => q.key !== item.key))}
                aria-label="Remover da lista"
              >
                <Trash2 size={16} />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Medicamento"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="Nome"
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Dose"
            value={draft.doseAmount}
            onChange={(e) => patch({ doseAmount: e.target.value })}
            placeholder="ex.: 1"
          />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-strong">Unidade</span>
            <SoftSelect
              aria-label="Unidade"
              value={draft.doseUnit}
              onChange={(v) => patch({ doseUnit: v })}
              options={DOSE_UNITS.map((u) => ({ value: u.code, label: u.label }))}
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-text-strong">Curso</span>
          <SoftSelect
            aria-label="Curso"
            value={draft.courseType}
            onChange={(v) => patch({ courseType: v as MedicationCourseType })}
            options={[
              { value: "CONTINUOUS", label: "Uso contínuo" },
              { value: "FIXED_DAYS", label: "Por período (dias)" },
            ]}
          />
        </label>
        {draft.courseType === "FIXED_DAYS" ? (
          <>
            <Field
              label="Duração (dias)"
              type="number"
              min={1}
              max={3650}
              value={String(draft.durationDays)}
              onChange={(e) => patch({ durationDays: Number(e.target.value) || 30 })}
            />
            <SoftDateField
              label="Início do curso"
              value={draft.startsOn}
              onChange={(iso) => patch({ startsOn: iso })}
            />
            <p className="sm:col-span-2 text-xs text-muted">{previewCourseHint(draft)}</p>
          </>
        ) : (
          <p className="self-end text-sm text-muted">Sem data de término automática.</p>
        )}

        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium text-text-strong">Frequência</span>
          <SoftSelect
            aria-label="Frequência"
            value={draft.scheduleMode}
            onChange={(v) => patch({ scheduleMode: v as ScheduleMode })}
            options={SCHEDULE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          <span className="text-xs text-muted">
            {SCHEDULE_OPTIONS.find((o) => o.value === draft.scheduleMode)?.hint}
          </span>
        </label>

        {draft.scheduleMode === "EVERY_N_HOURS" ? (
          <>
            <Field
              label="Intervalo (horas)"
              type="number"
              min={1}
              max={24}
              value={String(draft.intervalHours)}
              onChange={(e) => patch({ intervalHours: Number(e.target.value) || 8 })}
            />
            <SoftTimeField
              label="1ª dose"
              value={draft.anchorTime}
              onChange={(v) => patch({ anchorTime: v })}
              stepMinutes={5}
            />
          </>
        ) : null}

        {draft.scheduleMode === "TIMES_PER_DAY" ? (
          <>
            <Field
              label="Vezes ao dia"
              type="number"
              min={1}
              max={12}
              value={String(draft.timesPerDay)}
              onChange={(e) => patch({ timesPerDay: Number(e.target.value) || 2 })}
            />
            <SoftTimeField
              label="1ª dose"
              value={draft.anchorTime}
              onChange={(v) => patch({ anchorTime: v })}
              stepMinutes={5}
            />
            <div className="sm:col-span-2">
              <Field
                label="Horários manuais (opcional)"
                value={draft.extraTimes}
                onChange={(e) => patch({ extraTimes: e.target.value })}
                placeholder="Se preencher a quantidade exata, usa estes"
              />
            </div>
          </>
        ) : null}

        {draft.scheduleMode === "PERIODS_OF_DAY" ? (
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-text-strong">Períodos</p>
            <div className="flex flex-wrap gap-2">
              {PERIOD_OPTIONS.map((p) => {
                const active = draft.periods.includes(p.code);
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => togglePeriod(p.code)}
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      active
                        ? "bg-primary text-on-primary"
                        : "border border-line bg-card text-text-strong hover:bg-soft"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {draft.scheduleMode === "FIXED_TIMES" ? (
          <>
            <SoftTimeField
              label="1º horário"
              value={draft.anchorTime}
              onChange={(v) => patch({ anchorTime: v })}
              stepMinutes={5}
            />
            <Field
              label="Demais horários (vírgula)"
              value={draft.extraTimes}
              onChange={(e) => patch({ extraTimes: e.target.value })}
              placeholder="12:00, 20:00"
            />
          </>
        ) : null}

        <div className="rounded-2xl border border-dashed border-line bg-soft/50 px-3 py-3 sm:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Horários sugeridos
          </p>
          <p className="mt-1 text-sm font-medium text-text-strong">
            {suggested.length ? suggested.join(" · ") : "—"}
          </p>
        </div>

        <div className="sm:col-span-2">
          <Field
            label="Observações (opcional)"
            value={draft.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </div>
      </div>

      {localError ? <p className="text-sm text-danger">{localError}</p> : null}

      <div className="flex flex-wrap gap-2">
        {!editing ? (
          <Button type="button" variant="secondary" onClick={addToQueue} disabled={pending}>
            <Plus size={16} />
            Adicionar outro
          </Button>
        ) : null}
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
        ) : null}
        <Button type="button" onClick={() => void submitAll()} disabled={pending}>
          {pending
            ? "Salvando…"
            : submitLabel
              ? submitLabel
              : (() => {
                  if (editing) return "Salvar alterações";
                  const n = queue.length + (draft.name.trim() ? 1 : queue.length ? 0 : 1);
                  return n > 1
                    ? `Prescrever ${n} medicamentos`
                    : "Prescrever e vincular à consulta";
                })()}
        </Button>
      </div>
    </div>
  );
}
