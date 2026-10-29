"use client";

import { Expand, X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

import { Badge, Button, SectionCard } from "@/components/ui";

export type InsightChip = {
  text: string;
  tone?: "up" | "down" | "flat" | "danger";
};

function insightVariant(tone?: InsightChip["tone"]) {
  if (tone === "up") return "success" as const;
  if (tone === "down" || tone === "danger") return "crisis" as const;
  return "muted" as const;
}

export function ChartPanel({
  title,
  description,
  insights = [],
  toolbar,
  children,
  detailTitle,
  detailFilters,
  detailChart,
  detailHistory,
  detailLegend,
}: {
  title: string;
  description?: string;
  insights?: InsightChip[];
  toolbar?: ReactNode;
  children: ReactNode;
  detailTitle?: string;
  detailFilters?: ReactNode;
  detailChart?: ReactNode;
  detailHistory?: ReactNode;
  detailLegend?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <SectionCard
        title={title}
        description={description}
        actions={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            {toolbar ? <div className="min-w-0 w-full sm:w-auto">{toolbar}</div> : null}
            <Button type="button" variant="secondary" onClick={() => setOpen(true)} className="self-start">
              <Expand size={14} />
              Expandir
            </Button>
          </div>
        }
      >
        {insights.length > 0 ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {insights.map((chip) => (
              <Badge key={chip.text} variant={insightVariant(chip.tone)}>
                {chip.text}
              </Badge>
            ))}
          </div>
        ) : null}
        <div className="min-w-0">{children}</div>
      </SectionCard>

      {open ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center p-3 sm:items-center sm:p-6">
          <button
            type="button"
            className="absolute inset-0 bg-text-strong/40"
            aria-label="Fechar"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-50 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-card)]"
            onWheel={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h3 id={titleId} className="font-display text-xl font-semibold text-text-strong">
                  {detailTitle ?? title}
                </h3>
                {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
                {insights.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {insights.map((chip) => (
                      <Badge key={chip.text} variant={insightVariant(chip.tone)}>
                        {chip.text}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="rounded-xl p-2 text-muted hover:bg-soft hover:text-text"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            {detailFilters ? (
              <div className="border-b border-line px-4 py-3 sm:px-5">{detailFilters}</div>
            ) : null}

            <div className="grid min-h-0 flex-1 gap-0 overflow-hidden lg:grid-cols-[minmax(0,1fr)_200px]">
              <div
                className="min-w-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
                onWheel={(e) => e.stopPropagation()}
              >
                {detailLegend ? (
                  <div className="lg:hidden">{detailLegend}</div>
                ) : null}
                <div className="min-h-[220px] min-w-0 sm:min-h-[280px]">{detailChart ?? children}</div>
                {detailHistory}
              </div>
              {detailLegend ? (
                <aside className="hidden overflow-y-auto overscroll-contain border-l border-line bg-soft/40 p-4 lg:block">
                  {detailLegend}
                </aside>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-line px-4 py-3 sm:px-5">
              <Button type="button" onClick={() => setOpen(false)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
