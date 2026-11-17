"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Activity, CalendarDays, ClipboardPlus, FileText, Paperclip, Stethoscope } from "lucide-react";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/skeleton";
import { useEmbedMode, withEmbed } from "@/lib/embed";

const CARDS = [
  {
    href: "medications",
    title: "Medicações",
    body: "Prescrever, ajustar e acompanhar adesão — incluindo doses avulsas do cuidador.",
    icon: ClipboardPlus,
  },
  {
    href: "care-events",
    title: "Agenda de eventos",
    body: "Terapias, fisioterapia e outros — presença e observações do cuidador.",
    icon: CalendarDays,
  },
  {
    href: "monitors",
    title: "Desfechos acompanhados",
    body: "Ver e editar o que a família acompanha no diário — adicionar ou remover desfechos.",
    icon: Activity,
  },
  {
    href: "clinical",
    title: "Perfil clínico",
    body: "Diagnóstico, nível de suporte e notas de ficha.",
    icon: Stethoscope,
  },
  {
    href: "notes",
    title: "Notas do médico",
    body: "Observações clínicas da consulta.",
    icon: FileText,
  },
  {
    href: "attachments",
    title: "Anexos",
    body: "Laudos e arquivos enviados pelo cuidador.",
    icon: Paperclip,
  },
] as const;

function CareHubInner() {
  const params = useParams<{ id: string }>();
  const embed = useEmbedMode();
  const base = `/patients/${params.id}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Tudo que envolve manejo clínico da criança — medicação, perfil e documentos.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={withEmbed(`${base}/${card.href}`, embed)}
              className="rounded-[1.25rem] border border-line/80 bg-card p-5 shadow-[var(--shadow-soft)] transition duration-200 hover:border-primary/30 hover:shadow-[var(--shadow-card)]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Icon size={20} strokeWidth={1.75} />
              </span>
              <h2 className="mt-3 font-display text-lg font-semibold text-text-strong">
                {card.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{card.body}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function CareHubPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="grid" />}>
      <CareHubInner />
    </Suspense>
  );
}
