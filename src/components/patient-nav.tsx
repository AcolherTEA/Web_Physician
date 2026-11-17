"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { withEmbed } from "@/lib/embed";

const SECTIONS = [
  {
    href: "",
    label: "Visão geral",
    match: (base: string, path: string) => path === base || path === `${base}/`,
  },
  {
    href: "/care",
    label: "Cuidado",
    match: (base: string, path: string) =>
      path.startsWith(`${base}/care`) ||
      path.startsWith(`${base}/medications`) ||
      path.startsWith(`${base}/care-events`) ||
      path.startsWith(`${base}/monitors`) ||
      path.startsWith(`${base}/clinical`) ||
      path.startsWith(`${base}/notes`) ||
      path.startsWith(`${base}/attachments`),
  },
  {
    href: "/analysis",
    label: "Análises",
    match: (base: string, path: string) =>
      path.startsWith(`${base}/analysis`) ||
      path.startsWith(`${base}/insights`) ||
      path.startsWith(`${base}/outcomes`),
  },
  {
    href: "/history",
    label: "Registro",
    match: (base: string, path: string) =>
      path.startsWith(`${base}/record`) || path.startsWith(`${base}/history`),
  },
] as const;

export function PatientNav({
  patientId,
  embed = false,
}: {
  patientId: string;
  embed?: boolean;
}) {
  const pathname = usePathname();
  const base = `/patients/${patientId}`;

  return (
    <nav aria-label="Seções do paciente" className="mb-6 min-w-0">
      <div
        role="tablist"
        className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line/80 bg-soft/80 p-1 shadow-[var(--shadow-soft)]"
      >
        {SECTIONS.map((tab) => {
          const href = withEmbed(`${base}${tab.href}`, embed);
          const active = tab.match(base, pathname);
          return (
            <Link
              key={tab.href || "overview"}
              href={href}
              role="tab"
              aria-selected={active}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition duration-200 ease-out ${
                active
                  ? "bg-card text-primary shadow-[var(--shadow-soft)]"
                  : "text-muted hover:text-text-strong"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
