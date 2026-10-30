"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { forgotPassword, resetPassword, verifyResetCode } from "@/lib/api/auth";
import { ApiError, authErrorMessage } from "@/lib/api/client";
import { Button, ErrorText, Field } from "@/components/ui";

type Step = "email" | "code" | "password" | "success";

const RESEND_COOLDOWN_SECONDS = 60;

function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!user || !domain) return email;
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${"*".repeat(Math.max(user.length - visible.length, 2))}@${domain}`;
}

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const code = useMemo(() => digits.join(""), [digits]);
  const maskedEmail = useMemo(() => (email ? maskEmail(email.trim().toLowerCase()) : ""), [email]);

  function setDigit(index: number, value: string) {
    const cleaned = value.replace(/\D/g, "").slice(-1);
    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (cleaned && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function onDigitKeyDown(index: number, key: string) {
    if (key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  }

  function onDigitPaste(raw: string) {
    const chars = raw.replace(/\D/g, "").slice(0, 6).split("");
    if (!chars.length) return;
    setDigits((prev) => {
      const next = [...prev];
      for (let i = 0; i < 6; i += 1) next[i] = chars[i] ?? "";
      return next;
    });
    inputsRef.current[Math.min(chars.length, 5)]?.focus();
  }

  function startResendCooldown() {
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
  }

  function applyAuthError(err: unknown) {
    if (
      err instanceof ApiError &&
      (err.status === 429 || err.data.code === "RATE_LIMITED")
    ) {
      startResendCooldown();
    }
    setError(authErrorMessage(err));
  }

  async function onRequestCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await forgotPassword(email);
      setDigits(["", "", "", "", "", ""]);
      startResendCooldown();
      setStep("code");
    } catch (err) {
      applyAuthError(err);
    } finally {
      setPending(false);
    }
  }

  async function onVerifyCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (code.length !== 6) {
      setError("Informe o código de 6 dígitos enviado por e-mail.");
      return;
    }
    setPending(true);
    try {
      await verifyResetCode(email, code);
      setStep("password");
    } catch (err) {
      applyAuthError(err);
    } finally {
      setPending(false);
    }
  }

  async function onResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }
    setPending(true);
    try {
      await resetPassword(email, code, newPassword);
      setStep("success");
    } catch (err) {
      applyAuthError(err);
    } finally {
      setPending(false);
    }
  }

  async function onResend() {
    if (resendCooldown > 0 || pending) return;
    setError(null);
    setPending(true);
    try {
      await forgotPassword(email);
      setDigits(["", "", "", "", "", ""]);
      startResendCooldown();
      inputsRef.current[0]?.focus();
    } catch (err) {
      applyAuthError(err);
    } finally {
      setPending(false);
    }
  }

  const resendDisabled = pending || resendCooldown > 0;
  const resendLabel =
    resendCooldown > 0 ? `Reenviar código (${resendCooldown}s)` : "Reenviar código";

  return (
    <div className="rounded-[1.5rem] border border-line/80 bg-card p-6 shadow-[var(--shadow-card)] sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Acolher TEA</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-text-strong">
        {step === "success" ? "Senha atualizada" : "Esqueci minha senha"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {step === "email" && "Informe o e-mail da sua conta de médico."}
        {step === "code" && `Enviamos um código de 6 dígitos para ${maskedEmail}.`}
        {step === "password" && "Defina uma nova senha para acessar o painel."}
        {step === "success" && "Você já pode entrar com a nova senha."}
      </p>

      {step === "email" ? (
        <form className="mt-6 space-y-4" onSubmit={(e) => void onRequestCode(e)}>
          <Field
            label="E-mail"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Enviando…" : "Enviar código"}
          </Button>
        </form>
      ) : null}

      {step === "code" ? (
        <form className="mt-6 space-y-4" onSubmit={(e) => void onVerifyCode(e)}>
          <div>
            <span className="text-sm font-medium text-text-strong">Código</span>
            <div className="mt-2 flex justify-between gap-2">
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputsRef.current[index] = el;
                  }}
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={digit}
                  onChange={(e) => setDigit(index, e.target.value)}
                  onKeyDown={(e) => onDigitKeyDown(index, e.key)}
                  onPaste={(e) => {
                    e.preventDefault();
                    onDigitPaste(e.clipboardData.getData("text"));
                  }}
                  className="h-12 w-11 rounded-2xl border border-input-border bg-input-bg text-center text-lg font-semibold text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  aria-label={`Dígito ${index + 1}`}
                />
              ))}
            </div>
          </div>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Validando…" : "Validar código"}
          </Button>
          <button
            type="button"
            className="w-full text-sm font-semibold text-primary hover:underline disabled:opacity-55 disabled:no-underline"
            disabled={resendDisabled}
            onClick={() => void onResend()}
          >
            {resendLabel}
          </button>
        </form>
      ) : null}

      {step === "password" ? (
        <form className="mt-6 space-y-4" onSubmit={(e) => void onResetPassword(e)}>
          <Field
            label="Nova senha"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
          />
          <Field
            label="Confirmar nova senha"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Salvando…" : "Redefinir senha"}
          </Button>
        </form>
      ) : null}

      {step === "success" ? (
        <div className="mt-6 space-y-4">
          <p className="rounded-2xl bg-primary-soft/40 px-4 py-3 text-sm text-text-strong">
            Sua senha foi redefinida. Todas as sessões anteriores foram encerradas por segurança.
          </p>
          <Link href="/login" className="block">
            <Button type="button" className="w-full">
              Ir para o login
            </Button>
          </Link>
        </div>
      ) : null}

      {step !== "success" ? (
        <p className="mt-4 text-center text-sm text-muted">
          Lembrou a senha?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Voltar ao login
          </Link>
        </p>
      ) : null}
    </div>
  );
}
