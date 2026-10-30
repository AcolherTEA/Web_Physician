"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { monthGrid, startOfLocalDay, toDateKey } from "@/lib/consultation-agenda";

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

type Props = {
  value: Date;
  onChange: (day: Date) => void;
  label?: string;
  className?: string;
};

export function DatePickerButton({
  value,
  onChange,
  label = "Escolher data",
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() =>
    startOfLocalDay(new Date(value.getFullYear(), value.getMonth(), 1)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const selectedKey = toDateKey(value);
  const todayKey = toDateKey(new Date());

  function toggleOpen() {
    setOpen((wasOpen) => {
      if (!wasOpen) {
        setViewMonth(startOfLocalDay(new Date(value.getFullYear(), value.getMonth(), 1)));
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
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-semibold text-text-strong shadow-[var(--shadow-soft)] transition duration-200 hover:bg-soft"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggleOpen}
      >
        <CalendarDays size={16} className="text-muted" aria-hidden />
        {label}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="absolute right-0 z-30 mt-2 w-[min(100vw-2rem,20rem)] rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-card)]"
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
            <p id={titleId} className="font-semibold text-text-strong first-letter:uppercase">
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
              const selected = key === selectedKey;
              const isToday = key === todayKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onChange(startOfLocalDay(d));
                    setOpen(false);
                  }}
                  className={`aspect-square rounded-xl text-sm font-semibold transition duration-150 ${
                    selected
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

          <div className="mt-3 flex justify-between gap-2 border-t border-line/70 pt-3">
            <button
              type="button"
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-soft hover:text-text-strong"
              onClick={() => {
                onChange(startOfLocalDay(new Date()));
                setOpen(false);
              }}
            >
              Hoje
            </button>
            <button
              type="button"
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-soft hover:text-text-strong"
              onClick={() => setOpen(false)}
            >
              Fechar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
