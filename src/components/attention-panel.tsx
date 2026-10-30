"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui";
import { getAttentionInbox } from "@/lib/api/clinical";
import { attentionReasons } from "@/lib/attention-reasons";
import { useAuthStore } from "@/stores/auth-store";

const VISIBLE = 6;

export function AttentionPanel() {
  const session = useAuthStore((s) => s.session);
  const query = useQuery({
    queryKey: ["attention-inbox"],
    queryFn: getAttentionInbox,
    enabled: !!session,
  });
  const items = query.data ?? [];
  if (items.length === 0) return null;

  return (
    <section className="rounded-[1.25rem] border border-danger/20 bg-card p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-text-strong">Precisa de atenção</h2>
        <p className="text-xs text-muted">Últimos 7 dias</p>
      </div>
      <ul className="divide-y divide-line/70">
        {items.slice(0, VISIBLE).map((item) => {
          const reasons = attentionReasons(item);
          return (
            <li key={item.patientId}>
              <Link
                href={`/patients/${item.patientId}${reasons[0]?.path ?? ""}`}
                className="group flex flex-wrap items-center gap-2 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <span className="min-w-0 flex-1 truncate font-semibold text-text-strong">
                  {item.fullName}
                </span>
                {reasons.map((reason, i) => {
                  const Icon = reason.icon;
                  return (
                    <Badge key={`${reason.rank}-${i}`} variant={reason.variant} className="gap-1">
                      <Icon size={12} aria-hidden />
                      {reason.label(item)}
                    </Badge>
                  );
                })}
                <ArrowRight
                  size={16}
                  className="text-muted transition duration-150 group-hover:translate-x-0.5 group-hover:text-text-strong"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
      {items.length > VISIBLE ? (
        <Link
          href="/patients"
          className="mt-2 inline-block text-sm font-semibold text-primary transition hover:text-primary-dark"
        >
          Ver todos os pacientes ({items.length})
        </Link>
      ) : null}
    </section>
  );
}
