"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2, MapPin } from "lucide-react";
import { useEffect, useMemo } from "react";

import { SoftSelect } from "@/components/ui";
import { getMyWorkplace } from "@/lib/api/workplace";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

function useWorkplaceData() {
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

  const selectedOrg = orgs.find((o) => o.id === organizationId);
  const selectedSite = sitesForOrg.find((s) => s.id === careSiteId);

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

  return {
    session,
    workplace,
    orgs,
    sitesForOrg,
    organizationId,
    careSiteId,
    setContext,
    selectedOrg,
    selectedSite,
  };
}

/** Dark top strip — same tone as the sidebar, flush with the top of the main column. */
export function WorkplaceTopBar({ visible }: { visible: boolean }) {
  const {
    session,
    workplace,
    orgs,
    sitesForOrg,
    organizationId,
    careSiteId,
    setContext,
  } = useWorkplaceData();

  if (!session) return null;

  if (!visible) return null;

  if (workplace.isLoading) {
    return (
      <div className="shrink-0 bg-sidebar text-white">
        <p className="px-4 py-3 text-sm text-sidebar-muted sm:px-6">
          Carregando local de atendimento…
        </p>
      </div>
    );
  }

  if (workplace.error) return null;

  if (orgs.length === 0) {
    return (
      <div className="shrink-0 bg-amber-soft">
        <p className="px-4 py-3 text-sm text-text-strong sm:px-6">
          Nenhuma unidade vinculada à sua conta. Peça ao administrador para associar você a uma
          organização/unidade.
        </p>
      </div>
    );
  }

  const orgOptions = orgs.map((org) => ({ value: org.id, label: org.name }));
  const siteOptions =
    sitesForOrg.length === 0
      ? [{ value: "", label: "Sem unidades ativas" }]
      : sitesForOrg.map((site) => ({
          value: site.id,
          label: site.name,
          description: site.city || undefined,
        }));

  return (
    <div className="relative z-30 shrink-0 overflow-visible bg-sidebar text-white">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-end sm:gap-4 sm:px-6 sm:py-3.5">
        <label className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">
            <Building2 size={12} aria-hidden />
            Organização
          </span>
          <SoftSelect
            tone="dark"
            aria-label="Organização"
            value={organizationId ?? ""}
            options={orgOptions}
            onChange={(orgId) => {
              const next = orgId || null;
              const firstSite =
                orgs.find((o) => o.id === next)?.sites.find((s) => s.active)?.id ?? null;
              setContext(next, firstSite);
            }}
          />
        </label>
        <label className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">
            <MapPin size={12} aria-hidden />
            Unidade
          </span>
          <SoftSelect
            tone="dark"
            aria-label="Unidade"
            value={careSiteId ?? ""}
            options={siteOptions}
            disabled={sitesForOrg.length === 0}
            placeholder="Sem unidades ativas"
            onChange={(siteId) => setContext(organizationId, siteId || null)}
          />
        </label>
      </div>
    </div>
  );
}

/** Compact workplace editors for the sidebar (shown after the top bar collapses). */
export function WorkplaceSidebarControls({ visible }: { visible: boolean }) {
  const {
    session,
    workplace,
    orgs,
    sitesForOrg,
    organizationId,
    careSiteId,
    setContext,
    selectedOrg,
    selectedSite,
  } = useWorkplaceData();

  if (!session || workplace.isLoading || workplace.error || orgs.length === 0) {
    return null;
  }

  if (!visible) return null;

  const orgOptions = orgs.map((org) => ({ value: org.id, label: org.name }));
  const siteOptions =
    sitesForOrg.length === 0
      ? [{ value: "", label: "Sem unidades" }]
      : sitesForOrg.map((site) => ({
          value: site.id,
          label: site.name,
          description: site.city || undefined,
        }));

  return (
    <div className="border-t border-white/10" aria-hidden={false}>
      <div className="space-y-2.5 px-3 py-3">
        <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted">
          Local de atendimento
        </p>
        <div title={selectedOrg?.name}>
          <span className="sr-only">Organização</span>
          <SoftSelect
            tone="dark"
            size="sm"
            aria-label="Organização"
            value={organizationId ?? ""}
            options={orgOptions}
            onChange={(orgId) => {
              const next = orgId || null;
              const firstSite =
                orgs.find((o) => o.id === next)?.sites.find((s) => s.active)?.id ?? null;
              setContext(next, firstSite);
            }}
          />
        </div>
        <div title={selectedSite?.name}>
          <span className="sr-only">Unidade</span>
          <SoftSelect
            tone="dark"
            size="sm"
            aria-label="Unidade"
            value={careSiteId ?? ""}
            options={siteOptions}
            disabled={sitesForOrg.length === 0}
            placeholder="Sem unidades"
            onChange={(siteId) => setContext(organizationId, siteId || null)}
          />
        </div>
      </div>
    </div>
  );
}

/** Legacy alias — prefer WorkplaceTopBar in the shell. */
export function WorkplaceContextBar() {
  return <WorkplaceTopBar visible />;
}
