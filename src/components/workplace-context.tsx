"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { getMyWorkplace } from "@/lib/api/workplace";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

export function WorkplaceContextBar() {
  const session = useAuthStore((s) => s.session);
  const organizationId = useWorkplaceStore((s) => s.organizationId);
  const careSiteId = useWorkplaceStore((s) => s.careSiteId);
  const setContext = useWorkplaceStore((s) => s.setContext);
  const hydrated = useWorkplaceStore((s) => s.hydrated);

  const workplace = useQuery({
    queryKey: ["my-workplace"],
    queryFn: getMyWorkplace,
    enabled: !!session,
    staleTime: 60_000,
  });

  const orgs = workplace.data?.organizations ?? [];
  const sitesForOrg = useMemo(() => {
    const org = orgs.find((o) => o.id === organizationId);
    return org?.sites.filter((s) => s.active) ?? [];
  }, [orgs, organizationId]);

  useEffect(() => {
    if (!hydrated || !workplace.data) return;
    const data = workplace.data;
    if (data.organizations.length === 0) {
      if (organizationId || careSiteId) setContext(null, null);
      return;
    }
    let nextOrg = organizationId;
    let nextSite = careSiteId;
    if (!nextOrg || !data.organizations.some((o) => o.id === nextOrg)) {
      nextOrg = data.organizations[0]?.id ?? null;
      nextSite = data.organizations[0]?.sites.find((s) => s.active)?.id ?? null;
    } else {
      const org = data.organizations.find((o) => o.id === nextOrg);
      const activeSites = org?.sites.filter((s) => s.active) ?? [];
      if (!nextSite || !activeSites.some((s) => s.id === nextSite)) {
        nextSite = activeSites[0]?.id ?? null;
      }
    }
    if (nextOrg !== organizationId || nextSite !== careSiteId) {
      setContext(nextOrg, nextSite);
    }
  }, [hydrated, workplace.data, organizationId, careSiteId, setContext]);

  if (!session) return null;

  if (workplace.isLoading) {
    return (
      <div className="mb-4 rounded-2xl border border-line bg-card px-4 py-3 text-sm text-muted">
        Carregando local de atendimento…
      </div>
    );
  }

  if (workplace.error) {
    return null;
  }

  if (orgs.length === 0) {
    return (
      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Nenhuma unidade vinculada à sua conta. Peça ao administrador para associar você a uma
        organização/unidade antes de agendar consultas.
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-line bg-card px-4 py-3 sm:flex-row sm:items-end sm:gap-4">
      <label className="min-w-0 flex-1 space-y-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          Organização
        </span>
        <select
          className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2 text-sm text-text-strong"
          value={organizationId ?? ""}
          onChange={(e) => {
            const orgId = e.target.value || null;
            const firstSite =
              orgs.find((o) => o.id === orgId)?.sites.find((s) => s.active)?.id ?? null;
            setContext(orgId, firstSite);
          }}
        >
          {orgs.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
      </label>
      <label className="min-w-0 flex-1 space-y-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Unidade</span>
        <select
          className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2 text-sm text-text-strong"
          value={careSiteId ?? ""}
          onChange={(e) => setContext(organizationId, e.target.value || null)}
          disabled={sitesForOrg.length === 0}
        >
          {sitesForOrg.length === 0 ? (
            <option value="">Sem unidades ativas</option>
          ) : (
            sitesForOrg.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
                {site.city ? ` · ${site.city}` : ""}
              </option>
            ))
          )}
        </select>
      </label>
    </div>
  );
}
