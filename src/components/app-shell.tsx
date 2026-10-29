"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Baby, CalendarDays, LogOut, Menu, Stethoscope, Users, X } from "lucide-react";
import { Suspense, useEffect, useState } from "react";

import { WorkplaceContextBar } from "@/components/workplace-context";
import { logout } from "@/lib/api/auth";
import { useEmbedMode } from "@/lib/embed";
import { useAuthStore } from "@/stores/auth-store";

const NAV = [
  { href: "/home", label: "Agenda", icon: CalendarDays },
  { href: "/patients", label: "Pacientes", icon: Baby },
  { href: "/caregivers", label: "Cuidadores", icon: Users },
];

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const embed = useEmbedMode();
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s.hydrated);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (hydrated && !session) router.replace("/login");
  }, [hydrated, session, router]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-shell text-sm text-muted">
        Carregando…
      </div>
    );
  }
  if (!session) return null;

  if (embed) {
    return (
      <div className="min-h-screen bg-shell p-3 sm:p-4">
        <WorkplaceContextBar />
        {children}
      </div>
    );
  }

  async function onLogout() {
    await logout();
    clearSession();
    router.replace("/login");
  }

  const sidebar = (
    <>
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
            <Stethoscope size={20} />
          </span>
          <div>
            <p className="text-sm font-bold tracking-tight">Acolher TEA</p>
            <p className="text-xs text-sidebar-muted">Painel do médico</p>
          </div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm font-semibold transition duration-150 ${
                active
                  ? "bg-sidebar-active text-sidebar-active-text"
                  : "text-white/85 hover:bg-sidebar-hover"
              }`}
            >
              <Icon size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{session.user.fullName}</p>
            <p className="truncate text-xs text-sidebar-muted">{session.user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="rounded-xl p-2 text-sidebar-muted transition hover:bg-sidebar-hover hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-shell">
      <aside className="hidden h-full w-60 shrink-0 flex-col bg-sidebar text-white md:flex">
        {sidebar}
      </aside>

      {menuOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-sidebar text-white shadow-xl">
            <button
              type="button"
              className="absolute right-3 top-3 rounded-xl p-2 text-white/80 hover:bg-sidebar-hover"
              onClick={() => setMenuOpen(false)}
              aria-label="Fechar"
            >
              <X size={18} />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-3 border-b border-line bg-shell/80 px-4 py-3 backdrop-blur md:hidden">
          <button
            type="button"
            className="rounded-xl border border-line bg-card p-2 text-text-strong shadow-sm"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu size={18} />
          </button>
          <p className="text-sm font-semibold text-text-strong">Acolher TEA</p>
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-8">
          <WorkplaceContextBar />
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-shell text-sm text-muted">
          Carregando…
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
