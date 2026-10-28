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
    <nav
      aria-label="Seções do paciente"
      className="mb-6 w-full rounded-2xl bg-primary p-1.5 shadow-[var(--shadow-card)]"
    >
      <div role="tablist" className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {SECTIONS.map((tab) => {
          const href = withEmbed(`${base}${tab.href}`, embed);
          const active = tab.match(base, pathname);
          return (
            <Link
              key={tab.href || "overview"}
              href={href}
              role="tab"
              aria-selected={active}
              className={`rounded-xl px-3 py-3 text-center text-sm font-semibold transition-all duration-200 ease-out sm:text-base ${
                active
                  ? "bg-sidebar-active text-sidebar-active-text shadow-sm"
                  : "text-on-primary/80 hover:bg-white/10 hover:text-on-primary"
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
