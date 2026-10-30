"use client";

import Link from "next/link";
import { useMemo } from "react";

import type { PatientInsights } from "@/lib/api/clinical";
import type { PatientAnalytics } from "@/lib/api/patients";
import {
  buildClinicalNarratives,
  type NarrativeCard,
} from "@/lib/clinical-narratives";

type Props = {
  patientId: string;
  insights?: PatientInsights | null;
  analytics?: PatientAnalytics | null;
  loading?: boolean;
};

export function ConsultationTrendStrip({
  patientId,
  insights,
  analytics,
  loading,
}: Props) {
  const narratives = useMemo(() => {
    if (!insights && !analytics) return [] as NarrativeCard[];
    return buildClinicalNarratives({ insights, analytics }).slice(0, 4);
  }, [insights, analytics]);

  const crisis = insights?.crisisDiaryCount ?? 0;
  const inter = insights?.intercurrenceCount ?? 0;
  const meds = insights?.medicationAdherence;
  const adherence =
    meds && meds.asPlanned + meds.skipped + meds.different + meds.adhoc > 0
      ? Math.round(
          (meds.asPlanned /
            (meds.asPlanned + meds.skipped + meds.different + meds.adhoc)) *
            100,
        )
      : null;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Metric label="Crises (30d)" value={loading ? "…" : String(crisis)} />
        <Metric label="Intercorrências (30d)" value={loading ? "…" : String(inter)} />
        <Metric
          label="Adesão (30d)"
          value={loading ? "…" : adherence != null ? `${adherence}%` : "—"}
        />
      </div>
      {narratives.length > 0 ? (
        <ul className="space-y-1.5">
          {narratives.map((n) => (
            <li
              key={n.id}
              className="rounded-xl bg-soft px-3 py-2 text-sm text-muted"
            >
              <span className="font-semibold text-text-strong">{n.title}. </span>
              {n.body}
            </li>
          ))}
        </ul>
      ) : !loading ? (
        <p className="text-sm text-muted">Sem tendências suficientes no período.</p>
      ) : null}
      <Link
        href={`/patients/${patientId}/analysis?view=insights`}
        className="inline-flex text-sm font-semibold text-primary hover:underline"
      >
        Ver análises
      </Link>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line/80 bg-card px-3 py-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-text-strong">{value}</p>
    </div>
  );
}
