"use client";

import {
  ArrowLeft,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type DragEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { blockIfGuarded } from "@/lib/navigation-guard";

function normalizeSearch(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function optionMatchesQuery(opt: { label: string; description?: string }, query: string) {
  if (!query) return true;
  const hay = normalizeSearch(`${opt.label} ${opt.description ?? ""}`);
  return hay.includes(query);
}

/** Volta no histórico do navegador; se não houver origem interna, vai para o fallback (padrão: home). */
export function HistoryBackButton({
  fallbackHref = "/home",
  className = "",
}: {
  fallbackHref?: string;
  className?: string;
}) {
  const router = useRouter();

  function onBack() {
    let useHistoryBack = false;
    try {
      const idx = (window.history.state as { idx?: number } | null)?.idx;
      if (typeof idx === "number" && idx > 0) {
        useHistoryBack = true;
      }
    } catch {
      /* ignore */
    }
    if (
      !useHistoryBack &&
      typeof document !== "undefined" &&
      document.referrer &&
      document.referrer.startsWith(window.location.origin)
    ) {
      useHistoryBack = true;
    }

    if (useHistoryBack) {
      if (blockIfGuarded({ kind: "back" })) return;
      router.back();
      return;
    }
    if (blockIfGuarded({ kind: "href", href: fallbackHref })) return;
    router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={onBack}
      aria-label="Voltar"
      title="Voltar"
      className={`inline-flex h-10 w-10 items-center justify-center rounded-full border border-line/80 bg-card text-text-strong shadow-[var(--shadow-soft)] transition duration-200 hover:bg-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${className}`}
    >
      <ArrowLeft size={18} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** @deprecated Prefer HistoryBackButton for app navigation. */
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
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55";
  const styles =
    variant === "secondary"
      ? "border border-line bg-card text-text-strong shadow-[var(--shadow-soft)] hover:bg-soft active:bg-soft/80"
      : variant === "ghost"
        ? "bg-transparent text-text-strong hover:bg-soft active:bg-soft/80"
        : variant === "danger"
          ? "bg-danger text-white hover:opacity-90 active:opacity-80"
          : variant === "accent"
            ? "bg-amber text-text-strong hover:brightness-105 active:brightness-95"
            : "bg-primary text-on-primary shadow-[var(--shadow-soft)] hover:bg-primary-dark active:bg-primary-dark/90";
  return (
    <button className={`${base} ${styles} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  className = "",
  type,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPassword = type === "password";
  const isPicker = type === "date" || type === "time" || type === "datetime-local";
  const inputType = isPassword ? (passwordVisible ? "text" : "password") : type;

  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-text-strong">{label}</span>
      <span className="relative block">
        <input
          type={inputType}
          className={`w-full rounded-2xl border border-input-border bg-input-bg px-4 py-2.5 text-sm text-text outline-none transition duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20 ${
            isPicker ? "date-input" : ""
          } ${isPassword ? "pr-11" : ""} ${className}`}
          {...props}
        />
        {isPassword ? (
          <button
            type="button"
            className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-text-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onClick={() => setPasswordVisible((v) => !v)}
            aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={passwordVisible}
          >
            {passwordVisible ? (
              <EyeOff size={18} strokeWidth={1.75} aria-hidden />
            ) : (
              <Eye size={18} strokeWidth={1.75} aria-hidden />
            )}
          </button>
        ) : null}
      </span>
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
        className="w-full rounded-full border border-line bg-card py-2.5 pl-11 pr-4 text-sm text-text shadow-[var(--shadow-soft)] outline-none transition duration-200 placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
        {...props}
      />
    </label>
  );
}

export type SoftSelectOption = {
  value: string;
  label: string;
  description?: string;
  /** Optional section header in the dropdown (e.g. "Acompanhados"). */
  group?: string;
};

/** Custom select — native `<option>` lists ignore site styling; this matches soft UI. */
export function SoftSelect({
  value,
  onChange,
  options,
  placeholder = "Selecionar",
  searchPlaceholder = "Buscar…",
  disabled = false,
  tone = "light",
  className = "",
  "aria-label": ariaLabel,
  size = "md",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SoftSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  tone?: "light" | "dark";
  className?: string;
  "aria-label"?: string;
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value);
  const dark = tone === "dark";
  const compact = size === "sm";
  const normalizedQuery = normalizeSearch(query);

  const filtered = useMemo(
    () => options.filter((o) => optionMatchesQuery(o, normalizedQuery)),
    [options, normalizedQuery],
  );

  useLayoutEffect(() => {
    if (!open || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const width = Math.max(rect.width, 220);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const preferUp = spaceBelow < 220 && rect.top > spaceBelow;
    setMenuStyle({
      position: "fixed",
      left: Math.min(rect.left, window.innerWidth - width - 8),
      width,
      zIndex: 80,
      ...(preferUp
        ? { bottom: window.innerHeight - rect.top + 6, maxHeight: Math.min(280, rect.top - 16) }
        : { top: rect.bottom + 6, maxHeight: Math.min(280, spaceBelow) }),
    });
  }, [open, options.length, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onReposition() {
      if (!rootRef.current) return;
      const rect = rootRef.current.getBoundingClientRect();
      const width = Math.max(rect.width, 220);
      setMenuStyle((prev) => ({
        ...prev,
        left: Math.min(rect.left, window.innerWidth - width - 8),
        width,
        top: rect.bottom + 6,
        bottom: undefined,
      }));
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className="overflow-hidden rounded-2xl border border-line/80 bg-card shadow-[var(--shadow-card)]"
            role="presentation"
          >
            <div className="border-b border-line/70 p-2">
              <label className="flex items-center gap-2 rounded-xl border border-input-border bg-input-bg px-2.5 py-1.5">
                <Search size={14} className="shrink-0 text-muted" aria-hidden />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                />
                {query ? (
                  <button
                    type="button"
                    className="rounded-full p-0.5 text-muted hover:text-text-strong"
                    onClick={() => setQuery("")}
                    aria-label="Limpar busca"
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </label>
            </div>
            <ul
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              className="max-h-52 overflow-y-auto overscroll-contain p-1.5"
            >
              {options.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-muted">{placeholder}</li>
              ) : filtered.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-muted">Nenhuma opção encontrada.</li>
              ) : (
                filtered.map((opt, index) => {
                  const active = opt.value === value;
                  const showGroup =
                    !!opt.group && (index === 0 || filtered[index - 1]?.group !== opt.group);
                  return (
                    <li key={opt.value} role="option" aria-selected={active}>
                      {showGroup ? (
                        <div
                          className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted"
                          aria-hidden
                        >
                          {opt.group}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        className={`flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left transition duration-150 ${
                          active
                            ? "bg-primary-soft text-text-strong"
                            : "text-text-strong hover:bg-soft"
                        }`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pick(opt.value);
                        }}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-snug">{opt.label}</span>
                          {opt.description ? (
                            <span className="mt-0.5 block text-xs text-muted">{opt.description}</span>
                          ) : null}
                        </span>
                        {active ? (
                          <Check size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                        ) : null}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center gap-2 rounded-full border text-left outline-none transition duration-200 focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-sm"
        } ${
          dark
            ? "border-white/15 bg-white/10 text-white focus-visible:border-white/35 focus-visible:ring-white/20"
            : "border-input-border bg-input-bg text-text focus-visible:border-primary focus-visible:ring-primary/20"
        }`}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? "" : dark ? "text-sidebar-muted" : "text-muted"}`}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          size={compact ? 14 : 16}
          className={`shrink-0 transition duration-200 ${open ? "rotate-180" : ""} ${
            dark ? "text-sidebar-muted" : "text-muted"
          }`}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}

/** Multi-select with search — same soft chrome as SoftSelect. */
export function SoftMultiSelect({
  values,
  onChange,
  options,
  placeholder = "Selecionar",
  searchPlaceholder = "Buscar…",
  disabled = false,
  className = "",
  "aria-label": ariaLabel,
  size = "md",
}: {
  values: string[];
  onChange: (values: string[]) => void;
  options: SoftSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const compact = size === "sm";
  const valueSet = useMemo(() => new Set(values), [values]);
  const normalizedQuery = normalizeSearch(query);

  const filtered = useMemo(
    () => options.filter((o) => optionMatchesQuery(o, normalizedQuery)),
    [options, normalizedQuery],
  );

  const selectedLabels = useMemo(
    () => options.filter((o) => valueSet.has(o.value)).map((o) => o.label),
    [options, valueSet],
  );

  const triggerLabel =
    selectedLabels.length === 0
      ? placeholder
      : selectedLabels.length <= 2
        ? selectedLabels.join(", ")
        : `${selectedLabels.length} selecionados`;

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle(value: string) {
    if (valueSet.has(value)) onChange(values.filter((v) => v !== value));
    else onChange([...values, value]);
  }

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center gap-2 rounded-full border border-input-border bg-input-bg text-left text-text outline-none transition duration-200 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-sm"
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${selectedLabels.length ? "" : "text-muted"}`}
        >
          {triggerLabel}
        </span>
        <ChevronDown
          size={compact ? 14 : 16}
          className={`shrink-0 text-muted transition duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          className="absolute left-0 right-0 z-[60] mt-1.5 overflow-hidden rounded-2xl border border-line/80 bg-card shadow-[var(--shadow-card)]"
          role="presentation"
        >
          <div className="border-b border-line/70 p-2">
            <label className="flex items-center gap-2 rounded-xl border border-input-border bg-input-bg px-2.5 py-1.5">
              <Search size={14} className="shrink-0 text-muted" aria-hidden />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
                aria-label={searchPlaceholder}
                autoComplete="off"
              />
              {query ? (
                <button
                  type="button"
                  className="rounded-full p-0.5 text-muted hover:text-text-strong"
                  onClick={() => setQuery("")}
                  aria-label="Limpar busca"
                >
                  <X size={14} />
                </button>
              ) : null}
            </label>
          </div>
          <ul
            id={listId}
            role="listbox"
            aria-multiselectable
            aria-label={ariaLabel}
            className="max-h-52 overflow-y-auto overscroll-contain p-1.5"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2.5 text-sm text-muted">{placeholder}</li>
            ) : filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-sm text-muted">Nenhuma opção encontrada.</li>
            ) : (
              filtered.map((opt, index) => {
                const active = valueSet.has(opt.value);
                const showGroup =
                  !!opt.group && (index === 0 || filtered[index - 1]?.group !== opt.group);
                return (
                  <li key={opt.value} role="option" aria-selected={active}>
                    {showGroup ? (
                      <div
                        className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted"
                        aria-hidden
                      >
                        {opt.group}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className={`flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left transition duration-150 ${
                        active
                          ? "bg-primary-soft text-text-strong"
                          : "text-text-strong hover:bg-soft"
                      }`}
                      onClick={() => toggle(opt.value)}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          active
                            ? "border-primary bg-primary text-on-primary"
                            : "border-line bg-card"
                        }`}
                        aria-hidden
                      >
                        {active ? <Check size={12} strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-snug">{opt.label}</span>
                        {opt.description ? (
                          <span className="mt-0.5 block text-xs text-muted">{opt.description}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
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
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE_STYLES[variant]} ${className}`}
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
  if (reason === "CRISIS" || reason === "CRISIS_DIARY" || reason === "CRISIS_ALERT") {
    return "crisis";
  }
  if (reason === "PENDING_CAREGIVER") return "pending";
  if (reason === "LATE_DIARY" || reason === "LOW_ADHERENCE") return "late";
  return "default";
}

export function Avatar({
  name,
  className = "",
  tone = "solid",
}: {
  name: string;
  className?: string;
  /** soft = pastel like the patients list mock */
  tone?: "solid" | "soft";
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const hue =
    Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360;
  const soft = tone === "soft";
  return (
    <span
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        soft ? "" : "text-white"
      } ${className}`}
      style={
        soft
          ? {
              backgroundColor: `hsl(${hue} 42% 90%)`,
              color: `hsl(${hue} 32% 32%)`,
            }
          : { backgroundColor: `hsl(${hue} 26% 40%)` }
      }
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
    <div className="min-w-0 rounded-2xl border border-line bg-card p-4 text-center shadow-[var(--shadow-card)] sm:text-left">
      <p className={`text-2xl font-semibold tabular-nums tracking-tight ${valueColor}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">
        {label}
        {hint ? ` · ${hint}` : ""}
      </p>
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
      className={`min-w-0 rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-card)] transition duration-200 sm:p-6 ${className}`}
    >
      {title || actions || description ? (
        <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-lg font-semibold text-text-strong">{title}</h2>
            ) : null}
            {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="min-w-0 w-full sm:ml-auto sm:w-auto">{actions}</div> : null}
        </div>
      ) : null}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/**
 * Sized frame for Recharts 3 charts.
 * Prefer chart `responsive` + style width/height 100% over ResponsiveContainer
 * (ResponsiveContainer often measures width/height as -1 in flex/mobile layouts).
 */
export function ChartBox({
  children,
  className = "",
  heightClass = "h-64 sm:h-72",
}: {
  children: ReactNode;
  className?: string;
  /** Tailwind height classes for the chart frame */
  heightClass?: string;
}) {
  return (
    <div className={`relative w-full min-w-0 ${heightClass} ${className}`}>
      <div className="absolute inset-0 min-w-0">{children}</div>
    </div>
  );
}

/** Apply to LineChart/BarChart with `responsive` inside ChartBox. */
export const chartFillStyle = {
  width: "100%",
  height: "100%",
  minWidth: 0,
  display: "block",
} as const;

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
  const many = options.length > 4;
  return (
    <div
      role="tablist"
      className={
        emphasis && !many
          ? `grid w-full max-w-full gap-1 rounded-full border border-line/80 bg-soft p-1 ${className}`
          : `inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-line/80 bg-soft p-1 sm:rounded-full ${className}`
      }
      style={
        emphasis && !many
          ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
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
              `min-w-0 rounded-full px-3 py-2 text-sm font-semibold transition duration-200 ease-out sm:px-3.5 ${
                emphasis && !many ? "truncate" : "shrink-0"
              } ${
                active
                  ? "bg-card text-text-strong shadow-[var(--shadow-soft)]"
                  : "text-muted hover:text-text-strong"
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
  const [query, setQuery] = useState("");
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = options.filter((o) => values.includes(o.id));
  const preview = selected.slice(0, 4);
  const extra = Math.max(0, selected.length - preview.length);
  const normalizedQuery = normalizeSearch(query);
  const filteredOptions = useMemo(
    () => options.filter((o) => optionMatchesQuery({ label: o.label }, normalizedQuery)),
    [options, normalizedQuery],
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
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
            title={opt.label}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary sm:max-w-[16rem]"
          >
            {colors?.[i] ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-white/90"
                style={{ boxShadow: `inset 0 0 0 4px ${colors[i]}` }}
                aria-hidden
              />
            ) : null}
            <span className="truncate">{opt.label}</span>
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
              <div className="flex min-h-0 flex-col">
                <div className="border-b border-line p-3">
                  <label className="flex items-center gap-2 rounded-xl border border-input-border bg-input-bg px-2.5 py-1.5">
                    <Search size={14} className="shrink-0 text-muted" aria-hidden />
                    <input
                      ref={searchRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar…"
                      className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
                      aria-label="Buscar opções"
                      autoComplete="off"
                    />
                    {query ? (
                      <button
                        type="button"
                        className="rounded-full p-0.5 text-muted hover:text-text-strong"
                        onClick={() => setQuery("")}
                        aria-label="Limpar busca"
                      >
                        <X size={14} />
                      </button>
                    ) : null}
                  </label>
                </div>
                <div
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
                  onWheel={(e) => e.stopPropagation()}
                >
                  <ul className="space-y-1">
                    {filteredOptions.length === 0 ? (
                      <li className="px-3 py-2.5 text-sm text-muted">Nenhuma opção encontrada.</li>
                    ) : (
                      filteredOptions.map((opt) => {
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
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-line"
                                  aria-hidden
                                />
                              )}
                              <span className="font-medium">{opt.label}</span>
                            </label>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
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

/** Alerta de erro estilizado (formulários, inline). Para falha de carga de página, prefira `QueryErrorState`. */
export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className="rounded-2xl border border-danger/25 bg-danger-soft/55 px-4 py-3 text-sm font-medium text-danger shadow-[var(--shadow-soft)]"
    >
      {children}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[1.25rem] border border-dashed border-line bg-soft/50 px-4 py-10 text-center text-sm text-muted">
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
