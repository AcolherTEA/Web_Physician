"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/** Auditoria fica fora do fluxo do médico; rota mantida só por compatibilidade. */
function AuditRedirect() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const embed = searchParams.get("embed") === "1";

  useEffect(() => {
    const qs = embed ? "?embed=1" : "";
    router.replace(`/patients/${params.id}/history${qs}`);
  }, [params.id, embed, router]);

  return <p className="text-sm text-muted">Redirecionando para o histórico do diário…</p>;
}

export default function AuditPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
      <AuditRedirect />
    </Suspense>
  );
}
