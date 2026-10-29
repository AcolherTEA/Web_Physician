"use client";

import { SoftSelect } from "@/components/ui";

function buildTimes(stepMinutes: number) {
  const out: string[] = [];
  for (let m = 0; m < 24 * 60; m += stepMinutes) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    out.push(`${hh}:${mm}`);
  }
  return out;
}

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  stepMinutes?: number;
  required?: boolean;
  className?: string;
  placeholder?: string;
};

/** Seletor de hora no tema soft (lista), sem spinner nativo. */
export function SoftTimeField({
  label,
  value,
  onChange,
  stepMinutes = 15,
  required,
  className = "",
  placeholder = "Selecionar horário",
}: Props) {
  const times = buildTimes(stepMinutes);
  const normalized = value?.length === 5 ? value : value?.slice(0, 5) || "";
  const options = times.map((t) => ({ value: t, label: t }));
  if (normalized && !times.includes(normalized)) {
    options.unshift({ value: normalized, label: normalized });
  }

  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium text-text-strong">
        {label}
        {required ? " *" : ""}
      </span>
      <SoftSelect
        aria-label={label}
        value={normalized}
        onChange={onChange}
        options={options}
        placeholder={placeholder}
      />
    </label>
  );
}
