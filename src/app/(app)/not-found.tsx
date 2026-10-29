import Link from "next/link";

import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">404</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-text-strong">
        Página não encontrada
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        O endereço não existe ou foi movido. Volte ao painel para continuar.
      </p>
      <Link href="/home" className="mt-6">
        <Button type="button">Ir para o início</Button>
      </Link>
    </div>
  );
}
