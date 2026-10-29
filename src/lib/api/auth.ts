import { apiFetch } from "./client";
import type { AuthTokensResponse, MessageResponse } from "./types";

export function login(email: string, password: string) {
  return apiFetch<AuthTokensResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password }),
  });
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

export function registerPhysician(input: {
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
  return apiFetch<AuthTokensResponse>(`/api/v1/auth/register${qs ? `?${qs}` : ""}`, {
    method: "POST",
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
}

export async function logout() {
  try {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
  } catch {
    /* limpa sessão local mesmo se a API falhar */
  }
}
