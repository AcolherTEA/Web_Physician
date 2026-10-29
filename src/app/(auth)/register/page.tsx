"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";

import { registerPhysician } from "@/lib/api/auth";
import { authErrorMessage } from "@/lib/api/client";
import { Button, ErrorText, Field } from "@/components/ui";
import { useAuthStore } from "@/stores/auth-store";

const UF = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setSession = useAuthStore((s) => s.setSessionFromResponse);
  const inviteToken = searchParams.get("registrationInviteToken")?.trim() || "";
  const [form, setForm] = useState({
    fullName: "",
    cpf: "",
    email: "",
    password: "",
    phone: "",
    crm: "",
    crmState: "CE",
    specialty: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const email = searchParams.get("email");
    if (email) {
      setForm((prev) => ({ ...prev, email: email.trim().toLowerCase() }));
    }
  }, [searchParams]);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const tokens = await registerPhysician({
        ...form,
        registrationInviteToken: inviteToken || undefined,
      });
      setSession(tokens);
      router.replace("/home");
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-6 shadow-[var(--shadow-card)] sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Acolher TEA</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-text-strong">Cadastro do médico</h1>
      <p className="mt-1 text-sm text-muted">CRM e especialidade são obrigatórios.</p>
      {inviteToken ? (
        <p className="mt-2 rounded-xl bg-primary-soft/50 px-3 py-2 text-xs font-medium text-primary">
          Convite administrativo detectado — use o mesmo e-mail do convite.
        </p>
      ) : null}
      <form className="mt-6 space-y-3" onSubmit={(e) => void onSubmit(e)}>
        <Field label="Nome completo" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} required />
        <Field label="CPF" value={form.cpf} onChange={(e) => set("cpf", e.target.value)} required />
        <Field
          label="E-mail"
          type="email"
          value={form.email}
          onChange={(e) => set("email", e.target.value)}
          required
          readOnly={!!inviteToken && !!form.email}
        />
        <Field label="Telefone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        <Field label="Senha" type="password" value={form.password} onChange={(e) => set("password", e.target.value)} required minLength={8} />
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Field label="CRM" value={form.crm} onChange={(e) => set("crm", e.target.value)} required />
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-strong">UF</span>
            <select
              className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm"
              value={form.crmState}
              onChange={(e) => set("crmState", e.target.value)}
            >
              {UF.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </select>
          </label>
        </div>
        <Field label="Especialidade" value={form.specialty} onChange={(e) => set("specialty", e.target.value)} required />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Cadastrando…" : "Criar conta"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-line bg-card p-8 text-sm text-muted">
          Carregando cadastro…
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
