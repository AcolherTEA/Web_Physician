"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Erro</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-text-strong">
        Algo deu errado nesta tela
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        Não foi possível carregar o conteúdo. Você pode tentar de novo ou voltar ao início.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={reset}>
          Tentar de novo
        </Button>
        <Button type="button" variant="secondary" onClick={() => (window.location.href = "/home")}>
          Ir para o início
        </Button>
      </div>
    </div>
  );
}
