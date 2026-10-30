"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { monthGrid, startOfLocalDay, toDateKey } from "@/lib/consultation-agenda";
import { todayKeyFortaleza } from "@/lib/fortaleza-date";

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function parseIso(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const date = startOfLocalDay(new Date(y, m - 1, d));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDisplay(iso: string) {
  const d = parseIso(iso);
  if (!d) return "Selecionar data";
  return d.toLocaleDateString("pt-BR");
}

type Props = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
};

/** Campo de data no tema soft (calendário custom, sem popup nativo). */
export function SoftDateField({
  label,
  value,
  onChange,
  required,
  className = "",
  "aria-label": ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = parseIso(value) ?? startOfLocalDay(new Date());
  const [viewMonth, setViewMonth] = useState(() =>
    startOfLocalDay(new Date(selected.getFullYear(), selected.getMonth(), 1)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const selectedKey = value && parseIso(value) ? value : "";
  // Destacar “hoje” no calendário civil Fortaleza (mesmo fuso do backend).
  const todayKey = todayKeyFortaleza();

  function toggleOpen() {
    setOpen((wasOpen) => {
      if (!wasOpen) {
        const base = parseIso(value) ?? new Date();
        setViewMonth(startOfLocalDay(new Date(base.getFullYear(), base.getMonth(), 1)));
      }
      return !wasOpen;
    });
  }

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const monthLabel = viewMonth.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  const cells = monthGrid(viewMonth);

  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium text-text-strong">
        {label}
        {required ? " *" : ""}
      </span>
      <div ref={rootRef} className="relative">
        <button
          type="button"
          aria-label={ariaLabel ?? label}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggleOpen}
          className="flex w-full items-center gap-2 rounded-2xl border border-input-border bg-input-bg px-4 py-2.5 text-left text-sm text-text outline-none transition duration-200 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
        >
          <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden />
          <span className={selectedKey ? "text-text-strong" : "text-muted"}>
            {formatDisplay(value)}
          </span>
        </button>
        {open ? (
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            className="absolute left-0 z-40 mt-2 w-[min(100vw-2rem,20rem)] rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-card)]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                className="rounded-full p-2 text-text-strong transition hover:bg-soft"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
                }
                aria-label="Mês anterior"
              >
                <ChevronLeft size={18} />
              </button>
              <p id={titleId} className="font-semibold capitalize text-text-strong">
                {monthLabel}
              </p>
              <button
                type="button"
                className="rounded-full p-2 text-text-strong transition hover:bg-soft"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
                }
                aria-label="Próximo mês"
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
              {WEEKDAYS.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((d) => {
                const key = toDateKey(d);
                const inMonth = d.getMonth() === viewMonth.getMonth();
                const isSelected = key === selectedKey;
                const isToday = key === todayKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onChange(key);
                      setOpen(false);
                    }}
                    className={`aspect-square rounded-xl text-sm font-semibold transition duration-150 ${
                      isSelected
                        ? "bg-primary text-on-primary shadow-[var(--shadow-soft)]"
                        : isToday
                          ? "bg-primary-soft text-primary-dark hover:bg-primary/15"
                          : inMonth
                            ? "text-text-strong hover:bg-soft"
                            : "text-muted/45 hover:bg-soft/60"
                    }`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </label>
  );
}
