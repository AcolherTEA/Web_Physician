"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui";
import {
  earlyStartDescription,
  needsEarlyStartConfirm,
} from "@/lib/consultation-start-guard";

type Props = {
  scheduledAt?: string | null;
  onStart: () => void;
  busy?: boolean;
  label?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
  className?: string;
};

/** Inicia consulta; pede confirmação se o horário for muito no futuro. */
export function StartConsultationButton({
  scheduledAt,
  onStart,
  busy = false,
  label = "Iniciar",
  variant = "primary",
  className,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const needsConfirm = needsEarlyStartConfirm(scheduledAt);

  function handleClick() {
    if (needsConfirm) {
      setConfirmOpen(true);
      return;
    }
    onStart();
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={className}
        onClick={handleClick}
        disabled={busy}
      >
        {busy ? "Iniciando…" : label}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title="Iniciar consulta antes do horário?"
        description={
          scheduledAt
            ? earlyStartDescription(scheduledAt)
            : "Deseja iniciar esta consulta agora?"
        }
        confirmLabel="Iniciar mesmo assim"
        cancelLabel="Voltar"
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onStart();
        }}
      />
    </>
  );
}
