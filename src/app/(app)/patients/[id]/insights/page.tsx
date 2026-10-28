"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

/** Insights agora vivem em /analysis?view=insights — redireciona links antigos. */
export default function InsightsRedirectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  useEffect(() => {
    router.replace(`/patients/${params.id}/analysis?view=insights`);
  }, [params.id, router]);

  return <p className="text-sm text-muted">Abrindo insights…</p>;
}
