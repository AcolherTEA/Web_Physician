import { useAuthStore } from "@/stores/auth-store";
import { ApiError } from "./client";
import type { AuthTokensResponse, MessageResponse } from "./types";
import { apiFetch } from "./client";

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      detail?: string;
      message?: string;
      error?: string;
      code?: string;
      details?: string[];
    };
    throw new ApiError(
      data.detail || data.message || data.error || `Erro ${response.status}`,
      response.status,
      data,
    );
  }
  return (await response.json()) as T;
}

/** Login via BFF — refresh vai para cookie HttpOnly. */
export async function login(email: string, password: string) {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await parseJson<AuthTokensResponse>(response);
  useAuthStore.getState().setSessionFromResponse(data);
  return data;
}

export function forgotPassword(email: string) {
  return apiFetch<MessageResponse>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export function verifyResetCode(email: string, code: string) {
  return apiFetch<MessageResponse>("/api/v1/auth/verify-reset-code", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
  });
}

export function resetPassword(email: string, code: string, newPassword: string) {
  return apiFetch<MessageResponse>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      code,
      newPassword,
    }),
  });
}

export async function registerPhysician(input: {
  fullName: string;
  cpf: string;
  email: string;
  password: string;
  phone?: string;
  crm: string;
  crmState: string;
  specialty: string;
  registrationInviteToken?: string;
}) {
  const params = new URLSearchParams();
  if (input.registrationInviteToken?.trim()) {
    params.set("registrationInviteToken", input.registrationInviteToken.trim());
  }
  const qs = params.toString();
  const response = await fetch(`/api/auth/register${qs ? `?${qs}` : ""}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "PHYSICIAN",
      fullName: input.fullName.trim(),
      cpf: input.cpf.replace(/\D/g, ""),
      email: input.email.trim().toLowerCase(),
      password: input.password,
      phone: input.phone?.trim() || null,
      crm: input.crm.trim(),
      crmState: input.crmState.trim().toUpperCase(),
      specialty: input.specialty.trim(),
    }),
  });
  const data = await parseJson<AuthTokensResponse>(response);
  useAuthStore.getState().setSessionFromResponse(data);
  return data;
}

export async function logout() {
  const access = useAuthStore.getState().session?.accessToken;
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: access ? { Authorization: `Bearer ${access}` } : {},
    });
  } catch {
    /* limpa sessão local mesmo se a API falhar */
  }
  useAuthStore.getState().clearSession();
}
