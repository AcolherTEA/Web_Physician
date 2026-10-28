"use client";

import { ArrowLeft, Search, SlidersHorizontal, Upload, X } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type DragEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

export function BackLink({
  href,
  children = "Voltar",
  className = "",
}: {
  href: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition hover:text-primary-dark ${className}`}
    >
      <ArrowLeft size={16} aria-hidden />
      {children}
    </Link>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55";
  const styles =
    variant === "secondary"
      ? "border border-line bg-card text-text-strong hover:bg-soft active:bg-soft/80"
      : variant === "ghost"
        ? "bg-transparent text-text-strong hover:bg-soft active:bg-soft/80"
        : variant === "danger"
          ? "bg-danger text-white hover:opacity-90 active:opacity-80"
          : variant === "accent"
            ? "bg-amber text-text-strong shadow-sm hover:brightness-105 active:brightness-95"
            : "bg-primary text-on-primary hover:bg-primary-dark active:bg-primary-dark/90";
  return (
    <button className={`${base} ${styles} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-text-strong">{label}</span>
      <input
        className="w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        {...props}
      />
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </label>
  );
}

export function SearchField({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { className?: string }) {
  return (
    <label className={`relative block min-w-0 flex-1 ${className}`}>
      <Search
        size={16}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        className="w-full rounded-2xl border border-input-border bg-card py-2.5 pl-10 pr-3 text-sm text-text shadow-[var(--shadow-card)] outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
        {...props}
      />
    </label>
  );
}

export type BadgeVariant = "pending" | "crisis" | "late" | "success" | "muted" | "default";

const BADGE_STYLES: Record<BadgeVariant, string> = {
  pending: "bg-amber-soft text-amber",
  crisis: "bg-danger-soft text-danger",
  late: "bg-amber-soft text-amber",
  success: "bg-success-soft text-success",
  muted: "bg-soft text-muted",
  default: "bg-primary-soft text-primary-dark",
};

export function Badge({
  children,
  variant = "default",
  className = "",
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE_STYLES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const pending = status === "PENDING_CAREGIVER";
  return (
    <Badge variant={pending ? "pending" : "success"}>
      {pending ? "Cuidador pendente" : "Completo"}
    </Badge>
  );
}

export function reasonBadgeVariant(reason: string): BadgeVariant {
  if (reason === "CRISIS") return "crisis";
  if (reason === "PENDING_CAREGIVER") return "pending";
  if (reason === "LATE_DIARY" || reason === "LOW_ADHERENCE") return "late";
  return "default";
}

export function Avatar({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const hue =
    Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360;
  return (
    <span
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${className}`}
      style={{ backgroundColor: `hsl(${hue} 42% 42%)` }}
      aria-hidden
    >
      {initials || "?"}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "danger" | "success";
}) {
  const valueColor =
    tone === "danger"
      ? "text-danger"
      : tone === "success"
        ? "text-success"
        : "text-text-strong";
  return (
    <div className="rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)]">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={`mt-2 font-display text-4xl font-semibold tracking-tight ${valueColor}`}>
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)] ${className}`}
    >
      {title || actions || description ? (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              {title ? (
                <h2 className="font-display text-xl font-semibold text-text-strong">{title}</h2>
              ) : null}
              {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
            </div>
          </div>
          {actions ? <div className="min-w-0">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  display = false,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  display?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1
          className={`${display ? "font-display text-3xl md:text-4xl" : "text-2xl"} font-semibold tracking-tight text-text-strong`}
        >
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = "",
  variant = "default",
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  variant?: "default" | "emphasis";
}) {
  const emphasis = variant === "emphasis";
  return (
    <div
      role="tablist"
      className={
        emphasis
          ? `grid w-full gap-1 rounded-2xl bg-primary p-1.5 shadow-[var(--shadow-card)] ${className}`
          : `inline-flex flex-wrap gap-1 rounded-2xl border border-line bg-soft p-1 ${className}`
      }
      style={
        emphasis
          ? { gridTemplateColumns: `repeat(${Math.min(options.length, 4)}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={
              emphasis
                ? `rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 ease-out ${
                    active
                      ? "bg-sidebar-active text-sidebar-active-text shadow-sm"
                      : "text-on-primary/80 hover:bg-white/10 hover:text-on-primary"
                  }`
                : `rounded-xl px-3 py-1.5 text-sm font-semibold transition duration-150 ${
                    active
                      ? "bg-card text-text-strong shadow-sm"
                      : "text-muted hover:text-text"
                  }`
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChipSelect({
  options,
  values,
  onChange,
  title = "Selecionar séries",
  colors,
}: {
  options: Array<{ id: string; label: string }>;
  values: string[];
  onChange: (next: string[]) => void;
  title?: string;
  colors?: string[];
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const selected = options.filter((o) => values.includes(o.id));
  const preview = selected.slice(0, 4);
  const extra = Math.max(0, selected.length - preview.length);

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

  function toggle(id: string) {
    onChange(values.includes(id) ? values.filter((v) => v !== id) : [...values, id]);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {preview.map((opt, i) => (
          <span
            key={opt.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
          >
            {colors?.[i] ? (
              <span
                className="h-2 w-2 rounded-full bg-white/90"
                style={{ boxShadow: `inset 0 0 0 4px ${colors[i]}` }}
                aria-hidden
              />
            ) : null}
            {opt.label}
          </span>
        ))}
        {extra > 0 ? (
          <span className="rounded-full border border-line bg-soft px-2.5 py-1.5 text-xs font-semibold text-muted">
            +{extra} selecionados
          </span>
        ) : null}
        {selected.length === 0 ? (
          <span className="text-xs text-muted">Nenhuma série selecionada</span>
        ) : null}
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          <SlidersHorizontal size={14} />
          Gerenciar
        </Button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center">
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
            className="relative z-50 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-card)]"
            onWheel={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h3 id={titleId} className="font-display text-xl font-semibold text-text-strong">
                  {title}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Marque as séries do gráfico. A legenda mostra as cores ativas.
                </p>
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

            <div className="grid min-h-0 flex-1 gap-0 overflow-hidden md:grid-cols-[minmax(0,1fr)_220px]">
              <div
                className="overflow-y-auto overscroll-contain p-4"
                onWheel={(e) => e.stopPropagation()}
              >
                <ul className="space-y-1">
                  {options.map((opt) => {
                    const on = values.includes(opt.id);
                    const colorIdx = values.indexOf(opt.id);
                    const color =
                      colorIdx >= 0 && colors?.length
                        ? colors[colorIdx % colors.length]
                        : undefined;
                    return (
                      <li key={opt.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                            on ? "bg-primary-soft text-text-strong" : "hover:bg-soft"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-primary"
                            checked={on}
                            onChange={() => toggle(opt.id)}
                          />
                          {color ? (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden
                            />
                          ) : (
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-line" aria-hidden />
                          )}
                          <span className="font-medium">{opt.label}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <aside className="border-t border-line bg-soft/50 p-4 md:border-l md:border-t-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Legenda</p>
                {selected.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">Nada selecionado.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {selected.map((opt, i) => (
                      <li key={opt.id} className="flex items-center gap-2 text-sm text-text-strong">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: colors?.length
                              ? colors[i % colors.length]
                              : "var(--primary)",
                          }}
                          aria-hidden
                        />
                        <span className="leading-snug">{opt.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </aside>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
              <button
                type="button"
                className="text-sm font-semibold text-muted hover:text-text"
                onClick={() => onChange([])}
              >
                Limpar
              </button>
              <Button type="button" onClick={() => setOpen(false)}>
                Aplicar
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function ChartLegend({
  items,
}: {
  items: Array<{ id: string; label: string; color: string }>;
}) {
  if (!items.length) return null;
  return (
    <aside className="w-full shrink-0 rounded-2xl border border-line bg-soft/40 p-3 md:w-44">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Legenda</p>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 text-xs text-text-strong">
            <span
              className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
              aria-hidden
            />
            <span className="leading-snug">{item.label}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="text-sm text-danger">{children}</p>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-line bg-soft/60 px-4 py-10 text-center text-sm text-muted">
      {children}
    </p>
  );
}

export function FileDropzone({
  accept,
  disabled,
  pending,
  hint = "PDF, imagem ou documento",
  onFile,
}: {
  accept?: string;
  disabled?: boolean;
  pending?: boolean;
  hint?: string;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function pick(file?: File | null) {
    if (!file || disabled || pending) return;
    onFile(file);
  }

  function onDragOver(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !pending) setDragging(true);
  }

  function onDragLeave(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  }

  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={() => inputRef.current?.click()}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-4 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-55 ${
        dragging
          ? "border-primary bg-primary-soft"
          : "border-input-border bg-soft/40 hover:border-primary/50 hover:bg-primary-soft/60"
      }`}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
          dragging ? "bg-primary text-on-primary" : "bg-primary-soft text-primary"
        }`}
      >
        <Upload size={18} aria-hidden />
      </span>
      <span className="max-w-md">
        <span className="block text-sm font-semibold text-text-strong">
          {pending ? "Enviando arquivo…" : "Arraste um arquivo ou clique para escolher"}
        </span>
        <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      </span>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        disabled={disabled || pending}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </button>
  );
}
