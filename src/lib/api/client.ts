import { useAuthStore } from "@/stores/auth-store";
import type { ApiErrorBody, AuthTokensResponse } from "./types";

const CLIENT_ID = "web-physician";
const AUTH_PUBLIC_PATH_RE =
  /\/api\/v1\/(?:health|legal-terms\/|auth\/(?:register|login|consents|refresh|forgot-password|verify-reset-code|reset-password|google\/))/;
const REFRESH_PATH = "/api/v1/auth/refresh";

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: ApiErrorBody = {},
  ) {
    super(message);
  }
}

let refreshing: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const session = useAuthStore.getState().session;
  if (!session?.refreshToken) return "";
  refreshing ??= fetch(`${getApiBaseUrl()}${REFRESH_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client-Id": CLIENT_ID },
    body: JSON.stringify({ refreshToken: session.refreshToken }),
  })
    .then(async (response) => {
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          useAuthStore.getState().clearSession();
        }
        return "";
      }
      const data = (await response.json()) as AuthTokensResponse;
      useAuthStore.getState().setSessionFromResponse(data);
      return data.accessToken;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("X-Client-Id", CLIENT_ID);

  const authorized = !AUTH_PUBLIC_PATH_RE.test(path);
  const send = (accessToken?: string) => {
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    else headers.delete("Authorization");
    return fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  };

  let response = await send(authorized ? useAuthStore.getState().session?.accessToken : undefined);
  if (authorized && response.status === 401) {
    const next = await refreshAccessToken();
    if (next) response = await send(next);
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as ApiErrorBody;
    const message = data.detail || data.message || data.error || `Erro ${response.status}`;
    throw new ApiError(message, response.status, data);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function apiFetchRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Client-Id", CLIENT_ID);
  const authorized = !AUTH_PUBLIC_PATH_RE.test(path);
  const send = (accessToken?: string) => {
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    else headers.delete("Authorization");
    return fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  };
  let response = await send(authorized ? useAuthStore.getState().session?.accessToken : undefined);
  if (authorized && response.status === 401) {
    const next = await refreshAccessToken();
    if (next) response = await send(next);
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as ApiErrorBody;
    const message = data.detail || data.message || data.error || `Erro ${response.status}`;
    throw new ApiError(message, response.status, data);
  }
  return response;
}

const ERROR_CODE_MAP: Record<string, string> = {
  INVALID_CREDENTIALS: "E-mail ou senha incorretos.",
  EMAIL_ALREADY_REGISTERED: "Já existe uma conta com este e-mail.",
  CPF_ALREADY_REGISTERED: "Já existe uma conta com este CPF.",
  INVALID_CPF: "CPF inválido.",
  CRM_ALREADY_REGISTERED: "CRM já cadastrado.",
  ACCOUNT_INACTIVE: "Conta inativa. Contate o suporte.",
  FIELD_LOCKED: "Este campo não pode ser alterado no momento.",
  OUTCOME_NOT_MONITORED: "Este desfecho não está sendo acompanhado agora.",
  WEEKDAY_REQUIRED: "Informe o dia da semana para o acompanhamento semanal.",
  DIARY_CYCLE_NOT_FOUND: "Registro do diário não encontrado.",
  NOT_FOUND: "Registro não encontrado.",
  ACCESS_DENIED: "Você não tem permissão para esta ação.",
  VALIDATION_ERROR: "Revise os dados informados e tente de novo.",
  INVALID_RESET_CODE: "Código inválido ou expirado. Solicite um novo.",
  RATE_LIMITED: "Muitas tentativas. Aguarde um momento e tente de novo.",
};

const STATUS_FALLBACK: Record<number, string> = {
  400: "Não foi possível salvar. Revise os dados e tente de novo.",
  401: "Sua sessão expirou. Entre novamente.",
  403: "Você não tem permissão para esta ação.",
  404: "Não encontramos o que você procura.",
  409: "Conflito com dados já existentes.",
  422: "Alguns dados são inválidos. Revise e tente de novo.",
  429: "Muitas tentativas. Aguarde um momento.",
  500: "Erro no servidor. Tente novamente em instantes.",
  502: "Serviço temporariamente indisponível.",
  503: "Serviço temporariamente indisponível.",
};

/** Mensagem amigável para UI — nunca expõe detail técnico do backend. */
export function friendlyError(error: unknown): string {
  if (error instanceof ApiError) {
    const code = String(error.data.code ?? error.data.details?.[0] ?? "");
    if (code && ERROR_CODE_MAP[code]) return ERROR_CODE_MAP[code];
    if (STATUS_FALLBACK[error.status]) return STATUS_FALLBACK[error.status];
    return "Não foi possível concluir a operação. Tente de novo.";
  }
  if (error instanceof Error && /failed to fetch|network|load failed/i.test(error.message)) {
    return "Sem conexão com o servidor. Verifique a rede e tente de novo.";
  }
  return "Não foi possível concluir a operação. Tente de novo.";
}

/** @deprecated Prefer friendlyError — mantido para imports existentes. */
export function authErrorMessage(error: unknown): string {
  return friendlyError(error);
}
