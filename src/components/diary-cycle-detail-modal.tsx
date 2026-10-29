"use client";

import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect } from "react";

import { SkeletonText } from "@/components/skeleton";
import { Badge, Button, EmptyState, ErrorText } from "@/components/ui";
import {
  getDiaryCycle,
  type DiaryFieldAnswer,
  type DiaryHistoryItem,
  type DiaryQuestion,
} from "@/lib/api/clinical";
import { friendlyError } from "@/lib/api/client";

type Props = {
  patientId: string;
  item: DiaryHistoryItem | null;
  open: boolean;
  onClose: () => void;
};

function formatWhen(iso?: string | null) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function formatPeriod(start: string, end: string) {
  if (!end || end === start) return start;
  return `${start} → ${end}`;
}

function fillLabel(status: string, late: boolean) {
  const base =
    status === "COMPLETE"
      ? "Completo"
      : status === "PARTIAL"
        ? "Parcial"
        : status === "PENDING"
          ? "Pendente"
          : status;
  return late ? `${base} · atrasado` : base;
}

function fillVariant(status: string, late: boolean): "success" | "pending" | "crisis" | "muted" {
  if (late) return "crisis";
  if (status === "COMPLETE") return "success";
  if (status === "PARTIAL") return "pending";
  return "muted";
}

function formatFieldValue(field: DiaryFieldAnswer): string {
  if (field.boolValue != null) return field.boolValue ? "Sim" : "Não";
  if (field.numberValue != null) {
    const n = field.numberValue;
    if (field.fieldType === "LIKERT" || field.likertMin != null || field.likertMax != null) {
      const parts = [`${n}`];
      if (field.likertMin != null && field.likertMax != null) {
        parts.push(`(${field.likertMin}–${field.likertMax})`);
      }
      if (n === field.likertMin && field.likertMinLabel) parts.push(`· ${field.likertMinLabel}`);
      if (n === field.likertMax && field.likertMaxLabel) parts.push(`· ${field.likertMaxLabel}`);
      return parts.join(" ");
    }
    return String(n);
  }
  if (field.text != null && String(field.text).trim()) return String(field.text).trim();
  return "—";
}

function hasAnswer(field: DiaryFieldAnswer) {
  return (
    field.boolValue != null ||
    field.numberValue != null ||
    (field.text != null && String(field.text).trim().length > 0)
  );
}

function QuestionsBlock({ questions }: { questions: DiaryQuestion[] }) {
  const withAnswers = questions
    .map((q) => ({
      ...q,
      fields: (q.fields ?? []).filter(hasAnswer),
    }))
    .filter((q) => q.fields.length > 0);

  if (!withAnswers.length) {
    return <EmptyState>Nenhuma resposta registrada neste ciclo.</EmptyState>;
  }

  return (
    <div className="space-y-4">
      {withAnswers.map((q) => (
        <section key={q.code} className="rounded-2xl border border-line/70 bg-soft/40 p-4">
          <h3 className="text-sm font-semibold text-text-strong">{q.prompt || q.code}</h3>
          <ul className="mt-3 space-y-2">
            {q.fields.map((f) => (
              <li key={f.code} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="text-muted">{f.label}</span>
                <span className="font-medium text-text-strong">{formatFieldValue(f)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function DiaryCycleDetailModal({ patientId, item, open, onClose }: Props) {
  const cycleQuery = useQuery({
    queryKey: ["diary-cycle", patientId, item?.cycleId],
    queryFn: () => getDiaryCycle(patientId, item!.cycleId),
    enabled: open && !!patientId && !!item?.cycleId,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || !item) return null;

  const card = cycleQuery.data;
  const loading = cycleQuery.isLoading;
  const error = cycleQuery.error;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="diary-cycle-detail-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Detalhe do registro
            </p>
            <h2
              id="diary-cycle-detail-title"
              className="mt-1 font-display text-xl font-semibold text-text-strong"
            >
              {card?.outcomeName || item.outcomeName || item.outcomeCode}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {formatPeriod(item.periodStart, item.periodEnd)}
              {item.savedAt || card?.savedAt
                ? ` · salvo ${formatWhen(card?.savedAt || item.savedAt)}`
                : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant={fillVariant(card?.fillStatus || item.fillStatus, item.late)}>
                {fillLabel(card?.fillStatus || item.fillStatus, item.late)}
              </Badge>
              {item.outcomeCode ? <Badge variant="muted">{item.outcomeCode}</Badge> : null}
            </div>
          </div>
          <Button type="button" variant="ghost" onClick={onClose} aria-label="Fechar" className="shrink-0">
            <X size={18} />
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ErrorText>{error ? friendlyError(error) : null}</ErrorText>
          {loading ? (
            <SkeletonText lines={5} />
          ) : card ? (
            <QuestionsBlock questions={card.questions ?? []} />
          ) : (
            <EmptyState>
              Não foi possível carregar as respostas deste registro. O ciclo pode ter sido
              removido.
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
