"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2, MapPin } from "lucide-react";
import { useEffect, useMemo, type CSSProperties } from "react";

import { SoftSelect } from "@/components/ui";
import { getMyWorkplace } from "@/lib/api/workplace";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

/** Thin residual chrome when fully collapsed (keeps panel border-radius readable). */
export const WP_TOP_THIN_PX = 14;
/** Collapsible portion of the top workplace strip (labels + SoftSelects). */
export const WP_TOP_FULL_PX = 78;

function clamp01(t: number) {
  return Math.min(1, Math.max(0, t));
}

/** Top SoftSelect fade — matches prototype `--a`. */
export function workplaceTopFade(collapseProgress: number) {
  return Math.max(0, 1 - collapseProgress * 9);
}

/** Sidebar SoftSelect fade — matches prototype `--b`. */
export function workplaceSideFade(collapseProgress: number) {
  return Math.max(0, (collapseProgress - 0.88) * 8.3);
}

/** Height collapse factor — matches prototype `--c`. */
export function workplaceHeightCollapse(collapseProgress: number) {
  return clamp01((collapseProgress - 0.3) / 0.7);
}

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

/**
 * Dark top strip — collapses with scroll progress into a thin residual chrome.
 * SoftSelects stay mounted (for goo anchors); opacity/height driven by progress.
 */
export function WorkplaceTopBar({ collapseProgress }: { collapseProgress: number }) {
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

  const c = workplaceHeightCollapse(collapseProgress);
  const a = workplaceTopFade(collapseProgress);
  const interactive = a > 0.05;
  const heightStyle: CSSProperties = {
    height: `calc(${WP_TOP_THIN_PX}px + ${WP_TOP_FULL_PX}px * (1 - var(--wp-height-c, ${c})))`,
  };
  const fadeStyle: CSSProperties = {
    opacity: `var(--wp-top-fade, ${a})`,
    pointerEvents: interactive ? "auto" : "none",
  };

  if (workplace.isLoading) {
    return (
      <div
        className="shrink-0 overflow-hidden bg-sidebar text-white"
        style={heightStyle}
        aria-hidden={!interactive}
      >
        <p className="px-4 py-3 text-sm text-sidebar-muted sm:px-6" style={fadeStyle}>
          Carregando local de atendimento…
        </p>
      </div>
    );
  }

  if (workplace.error) {
    return (
      <div
        className="shrink-0 bg-sidebar"
        style={{ height: WP_TOP_THIN_PX }}
        aria-hidden
      />
    );
  }

  if (orgs.length === 0) {
    return (
      <div className="shrink-0 overflow-hidden bg-amber-soft" style={heightStyle}>
        <p className="px-4 py-3 text-sm text-text-strong sm:px-6" style={fadeStyle}>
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
    <div
      className="relative z-30 shrink-0 overflow-hidden bg-sidebar text-white"
      style={heightStyle}
      aria-hidden={!interactive}
    >
      <div
        className="flex h-[78px] flex-col gap-3 px-4 pt-3 sm:flex-row sm:items-end sm:gap-4 sm:px-6"
        style={fadeStyle}
      >
        <label className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">
            <Building2 size={12} aria-hidden />
            Organização
          </span>
          <div data-workplace-anchor="top-org" className="relative z-30">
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
          </div>
        </label>
        <label className="min-w-0 flex-1 space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">
            <MapPin size={12} aria-hidden />
            Unidade
          </span>
          <div data-workplace-anchor="top-site" className="relative z-30">
            <SoftSelect
              tone="dark"
              aria-label="Unidade"
              value={careSiteId ?? ""}
              options={siteOptions}
              disabled={sitesForOrg.length === 0}
              placeholder="Sem unidades ativas"
              onChange={(siteId) => {
                if (!siteId || siteId === careSiteId) return;
                setContext(organizationId, siteId);
              }}
            />
          </div>
        </label>
      </div>
    </div>
  );
}

/**
 * Compact workplace editors for the sidebar.
 * Fades in near the end of collapse; stays mounted for goo anchors.
 * `alwaysVisible` keeps full opacity (mobile drawer).
 */
export function WorkplaceSidebarControls({
  collapseProgress,
  alwaysVisible = false,
}: {
  collapseProgress: number;
  alwaysVisible?: boolean;
}) {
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

  const b = alwaysVisible ? 1 : workplaceSideFade(collapseProgress);
  const interactive = b > 0.05;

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
    <div
      className="border-t border-white/10"
      style={{
        opacity: alwaysVisible ? 1 : `var(--wp-side-fade, ${b})`,
        pointerEvents: interactive ? "auto" : "none",
      }}
      aria-hidden={!interactive}
    >
      <div className="space-y-2.5 px-3 py-3">
        <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted">
          Local de atendimento
        </p>
        <p className="px-1 text-[10px] leading-snug text-sidebar-muted">
          Só para agendar consultas. Pacientes são visão global entre médicos.
        </p>
        <div data-workplace-anchor="side-org" className="relative z-30" title={selectedOrg?.name}>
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
        <div data-workplace-anchor="side-site" className="relative z-30" title={selectedSite?.name}>
          <span className="sr-only">Unidade</span>
          <SoftSelect
            tone="dark"
            size="sm"
            aria-label="Unidade"
            value={careSiteId ?? ""}
            options={siteOptions}
            disabled={sitesForOrg.length === 0}
            placeholder="Sem unidades"
            onChange={(siteId) => {
              if (!siteId || siteId === careSiteId) return;
              setContext(organizationId, siteId);
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** Legacy alias — prefer WorkplaceTopBar in the shell. */
export function WorkplaceContextBar() {
  return <WorkplaceTopBar collapseProgress={0} />;
}
