"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Baby, CalendarDays, LogOut, Menu, Stethoscope, Users, X } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";

import { PageSkeleton } from "@/components/skeleton";
import {
  WorkplaceSidebarControls,
  WorkplaceTopBar,
} from "@/components/workplace-context";
import { logout } from "@/lib/api/auth";
import { useEmbedMode } from "@/lib/embed";
import { useAuthStore } from "@/stores/auth-store";

const NAV = [
  { href: "/home", label: "Agenda", icon: CalendarDays },
  { href: "/patients", label: "Pacientes", icon: Baby },
  { href: "/caregivers", label: "Cuidadores", icon: Users },
];

/**
 * Collapse top workplace after scrolling past COLLAPSE; expand only near top while
 * scrolling up. Ignore events briefly after a toggle — hiding the top bar grows
 * <main> and can clamp scrollTop to 0, which used to re-expand and flicker.
 */
const SCROLL_COLLAPSE_AT = 80;
const SCROLL_EXPAND_AT = 12;
const SCROLL_LOCK_MS = 180;

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const embed = useEmbedMode();
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s.hydrated);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [menuOpen, setMenuOpen] = useState(false);
  const [topWorkplaceVisible, setTopWorkplaceVisible] = useState(true);
  const mainRef = useRef<HTMLElement>(null);
  const lastScrollTop = useRef(0);
  const ignoreScrollUntil = useRef(0);
  const topVisibleRef = useRef(true);

  useEffect(() => {
    if (hydrated && !session) router.replace("/login");
  }, [hydrated, session, router]);

  useEffect(() => {
    topVisibleRef.current = topWorkplaceVisible;
  }, [topWorkplaceVisible]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    function applyVisible(next: boolean) {
      if (next === topVisibleRef.current) return;
      topVisibleRef.current = next;
      ignoreScrollUntil.current = Date.now() + SCROLL_LOCK_MS;
      setTopWorkplaceVisible(next);
    }

    function onScroll() {
      const main = mainRef.current;
      if (!main) return;
      const y = main.scrollTop;
      const prevY = lastScrollTop.current;
      lastScrollTop.current = y;

      if (Date.now() < ignoreScrollUntil.current) return;

      const maxScroll = main.scrollHeight - main.clientHeight;
      // Too little overflow: keep top bar; sidebar copy stays hidden.
      if (maxScroll < SCROLL_COLLAPSE_AT) {
        applyVisible(true);
        return;
      }

      const visible = topVisibleRef.current;
      if (visible && y >= SCROLL_COLLAPSE_AT) {
        applyVisible(false);
        return;
      }
      // Expand only when user scrolls toward the top (not when layout clamped scrollTop).
      if (!visible && y <= SCROLL_EXPAND_AT && y < prevY) {
        applyVisible(true);
      }
    }

    lastScrollTop.current = el.scrollTop;
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [hydrated, session, embed]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-shell p-6">
        <div className="w-full max-w-md">
          <PageSkeleton />
        </div>
      </div>
    );
  }
  if (!session) return null;

  if (embed) {
    return <div className="min-h-screen bg-shell p-3 sm:p-5">{children}</div>;
  }

  async function onLogout() {
    await logout();
    clearSession();
    router.replace("/login");
  }

  const userName = session.user.fullName;
  const userInitials =
    userName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?";

  function renderSidebar(opts: { showWorkplace: boolean; onNavigate?: () => void }) {
    return (
      <>
        <div className="border-b border-white/10 px-5 py-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-white">
              <Stethoscope size={18} strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-display text-base font-semibold tracking-tight text-white">
                Acolher TEA
              </p>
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
                onClick={() => opts.onNavigate?.()}
                className={`flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-medium transition duration-200 ease-out ${
                  active
                    ? "bg-sidebar-active text-sidebar-active-text shadow-[var(--shadow-soft)]"
                    : "text-white/80 hover:bg-sidebar-hover hover:text-white"
                }`}
              >
                <Icon size={18} strokeWidth={1.75} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <WorkplaceSidebarControls visible={opts.showWorkplace} />

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
                {userInitials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{userName}</p>
                <p className="truncate text-xs text-sidebar-muted">Médico</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="rounded-full p-2 text-sidebar-muted transition duration-200 hover:bg-sidebar-hover hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              aria-label="Sair"
              title="Sair"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-sidebar">
      <aside className="hidden h-full w-60 shrink-0 flex-col bg-sidebar text-white md:flex">
        {renderSidebar({ showWorkplace: !topWorkplaceVisible })}
      </aside>

      {menuOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-sidebar text-white shadow-xl">
            <button
              type="button"
              className="absolute right-3 top-3 rounded-full p-2 text-white/80 hover:bg-sidebar-hover"
              onClick={() => setMenuOpen(false)}
              aria-label="Fechar"
            >
              <X size={18} />
            </button>
            {renderSidebar({
              showWorkplace: true,
              onNavigate: () => setMenuOpen(false),
            })}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-sidebar">
        <div className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-sidebar px-4 py-3 text-white md:hidden">
          <button
            type="button"
            className="rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/15"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu size={18} />
          </button>
          <p className="text-sm font-semibold">Acolher TEA</p>
        </div>

        <WorkplaceTopBar visible={topWorkplaceVisible} />

        {/*
          Soft inner corner only while the workplace header is visible.
          When it collapses into the sidebar, the content edge goes square again.
        */}
        <main
          ref={mainRef}
          className={`min-h-0 flex-1 overflow-y-auto overscroll-contain bg-shell p-4 transition-[border-radius] duration-300 ease-out sm:p-6 md:p-8 ${
            topWorkplaceVisible
              ? "rounded-tl-[1.75rem] md:rounded-tl-[2.25rem]"
              : "rounded-tl-none"
          }`}
        >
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
        <div className="flex min-h-screen items-center justify-center bg-shell p-6">
          <div className="w-full max-w-md">
            <PageSkeleton />
          </div>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
