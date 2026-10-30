"use client";

import { ExternalLink, Maximize2, Minimize2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui";

type ViewMode = "floating" | "fullscreen";

type Props = {
  patientId: string;
  open: boolean;
  onClose: () => void;
  /** Path under /patients/:id, e.g. "/care" or "" for overview */
  initialPath?: string;
};

export function PatientProfileModal({ patientId, open, onClose, initialPath = "" }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<ViewMode>("floating");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  function closeModal() {
    setMode("floating");
    onClose();
  }

  if (!open) return null;

  const profilePath = `/patients/${patientId}${initialPath}`;
  // Absolute same-origin URL avoids ambiguous localhost resolution in the iframe.
  const src =
    typeof window !== "undefined"
      ? `${window.location.origin}${profilePath}?embed=1`
      : `${profilePath}?embed=1`;
  const fullscreen = mode === "fullscreen";

  function openAsPage() {
    closeModal();
    router.push(profilePath);
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-stretch justify-center ${
        fullscreen ? "p-0 sm:p-2" : "p-3 sm:p-6"
      }`}
      role="dialog"
      aria-modal
      aria-label="Perfil do paciente"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar perfil"
        onClick={closeModal}
      />
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden border border-line bg-shell shadow-2xl transition-[max-width,border-radius] duration-200 ${
          fullscreen
            ? "max-w-none rounded-none sm:rounded-2xl"
            : "max-w-5xl rounded-3xl"
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Perfil do paciente
            </p>
            <p className="text-sm text-text-strong">
              {fullscreen
                ? "Tela cheia · feche para voltar ao atendimento"
                : "Janela flutuante · navegue pelas seções abaixo"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {fullscreen ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setMode("floating")}
                className="shrink-0"
                title="Modo janela flutuante"
              >
                <Minimize2 size={16} />
                Flutuante
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setMode("fullscreen")}
                className="shrink-0"
                title="Expandir em tela cheia"
              >
                <Maximize2 size={16} />
                Tela cheia
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={openAsPage}
              className="shrink-0"
              title="Abrir a página de perfil (sem modal)"
            >
              <ExternalLink size={16} />
              Ir ao perfil
            </Button>
            <Button type="button" variant="secondary" onClick={closeModal} className="shrink-0">
              <X size={16} />
              Fechar
            </Button>
          </div>
        </div>
        <iframe title="Perfil do paciente" src={src} className="min-h-0 w-full flex-1 bg-shell" />
      </div>
    </div>
  );
}
