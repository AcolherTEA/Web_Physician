"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { History, Shield } from "lucide-react";

export default function RecordHubPage() {
  const params = useParams<{ id: string }>();
  const base = `/patients/${params.id}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Linha do tempo do diário e trilha de auditoria.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href={`${base}/history`}
          className="rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)] transition hover:border-primary/50"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <History size={20} />
          </span>
          <h2 className="mt-3 font-display text-lg font-semibold text-text-strong">
            Histórico do diário
          </h2>
          <p className="mt-1 text-sm text-muted">Ciclos preenchidos pelo cuidador, por período.</p>
        </Link>
        <Link
          href={`${base}/audit`}
          className="rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)] transition hover:border-primary/50"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Shield size={20} />
          </span>
          <h2 className="mt-3 font-display text-lg font-semibold text-text-strong">Auditoria</h2>
          <p className="mt-1 text-sm text-muted">Eventos clínicos e administrativos da ficha.</p>
        </Link>
      </div>
    </div>
  );
}
