"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ClipboardPlus, FileText, Paperclip, Stethoscope } from "lucide-react";

const CARDS = [
  {
    href: "medications",
    title: "Medicações",
    body: "Prescrever, ajustar e acompanhar adesão.",
    icon: ClipboardPlus,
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

export default function CareHubPage() {
  const params = useParams<{ id: string }>();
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
              href={`${base}/${card.href}`}
              className="rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)] transition hover:border-primary/50"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Icon size={20} />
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
