import { apiFetch } from "./client";

export type CareSite = {
  id: string;
  organizationId: string;
  organizationName: string | null;
  code: string;
  name: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  active: boolean;
};

export type Organization = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  sites: CareSite[];
};

export type PhysicianWorkplace = {
  organizations: Organization[];
  sites: CareSite[];
};

export function getMyWorkplace() {
  return apiFetch<PhysicianWorkplace>("/api/v1/me/workplace");
}

export function formatCareSiteLabel(site: CareSite | null | undefined): string {
  if (!site) return "";
  const place = [site.city, site.state].filter(Boolean).join("/");
  return place ? `${site.name} · ${place}` : site.name;
}

export function formatCareSiteAddress(
  site: {
    name?: string | null;
    organizationName?: string | null;
    addressLine?: string | null;
    city?: string | null;
    state?: string | null;
  } | null | undefined,
): string {
  if (!site) return "";
  const parts = [
    site.organizationName,
    site.name,
    site.addressLine,
    [site.city, site.state].filter(Boolean).join("/"),
  ].filter(Boolean);
  return parts.join(" · ");
}
