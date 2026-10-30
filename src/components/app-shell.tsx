"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Baby, CalendarDays, LogOut, Menu, Stethoscope, Users, X } from "lucide-react";
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { PageSkeleton } from "@/components/skeleton";
import {
  WorkplaceSidebarControls,
  WorkplaceTopBar,
  workplaceHeightCollapse,
  workplaceSideFade,
  workplaceTopFade,
} from "@/components/workplace-context";
import { logout } from "@/lib/api/auth";
import { useEmbedMode } from "@/lib/embed";
import { useAuthStore } from "@/stores/auth-store";

const NAV = [
  { href: "/home", label: "Agenda", icon: CalendarDays },
  { href: "/patients", label: "Pacientes", icon: Baby },
  { href: "/caregivers", label: "Cuidadores", icon: Users },
];

/** Scroll distance (px) that maps to full collapse progress. */
const SCROLL_RANGE = 150;

/** SoftSelect / chip tone for goo blobs (matches dark SoftSelect surface on sidebar). */
const GOO_CHIP = "#1b625a";

type AnchorRect = { cx: number; cy: number; w: number; h: number };

function clamp01(t: number) {
  return Math.min(1, Math.max(0, t));
}

function smoothstep(t: number) {
  return t * t * (3 - 2 * t);
}

function segment(t: number, keys: number[], values: number[]) {
  for (let i = 0; i < 3; i++) {
    if (t <= keys[i + 1]!) {
      const u = smoothstep((t - keys[i]!) / (keys[i + 1]! - keys[i]!));
      return values[i]! + (values[i + 1]! - values[i]!) * u;
    }
  }
  return values[3]!;
}

function readRect(el: Element | null): AnchorRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height };
}

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const embed = useEmbedMode();
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s.hydrated);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapseProgress, setCollapseProgress] = useState(0);

  const mainRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const gooRef = useRef<HTMLDivElement>(null);
  const blobRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const progressCur = useRef(0);
  const progressTgt = useRef(0);
  const progressPublished = useRef(0);
  const rafRef = useRef(0);
  const reduceMotionRef = useRef(false);
  const startAnchors = useRef<[AnchorRect, AnchorRect] | null>(null);
  const endAnchors = useRef<[AnchorRect, AnchorRect] | null>(null);
  const mdMqRef = useRef<MediaQueryList | null>(null);

  useEffect(() => {
    if (hydrated && !session) router.replace("/login");
  }, [hydrated, session, router]);

  const applyCssVars = useCallback((p: number) => {
    const root = shellRef.current;
    if (!root) return;
    const a = workplaceTopFade(p);
    const b = workplaceSideFade(p);
    const c = workplaceHeightCollapse(p);
    root.style.setProperty("--wp-collapse", String(p));
    root.style.setProperty("--wp-top-fade", String(a));
    root.style.setProperty("--wp-side-fade", String(b));
    root.style.setProperty("--wp-height-c", String(c));
  }, []);

  const drawGoo = useCallback((p: number) => {
    const goo = gooRef.current;
    const blobs = blobRefs.current;
    const S = startAnchors.current;
    const E = endAnchors.current;
    const md = mdMqRef.current?.matches ?? false;
    const reduce = reduceMotionRef.current;

    if (!goo || !S || !E || !md || reduce || blobs.length < 6) {
      if (goo) goo.style.filter = "none";
      for (const el of blobs) {
        if (el) el.style.cssText = "width:0;height:0;opacity:0";
      }
      return;
    }

    const mid = p > 0.003 && p < 0.997;
    goo.style.filter = mid ? "url(#workplace-goo-filter)" : "none";
    goo.style.opacity = mid ? "1" : "0";

    const keys = [0, 0.2, 0.72, 1];
    const mainBlobs = [blobs[0], blobs[1]];
    const dripBlobs = [blobs[2], blobs[3], blobs[4], blobs[5]];

    mainBlobs.forEach((el, i) => {
      if (!el) return;
      const d = i * 0.1;
      const t = clamp01((p - d) / (1 - d));
      const s = S[i]!;
      const e = E[i]!;
      const m = smoothstep(t);
      const w = segment(t, keys, [s.w, 42, 42, e.w]);
      const h = segment(t, keys, [s.h, 42, 42, e.h]);
      const cx = s.cx + (e.cx - s.cx) * m + Math.sin(Math.PI * t) * (i ? -60 : 45);
      const cy = s.cy + (e.cy - s.cy) * m;
      el.style.cssText = `width:${w}px;height:${h}px;left:${cx - w / 2}px;top:${cy - h / 2}px;opacity:1`;
    });

    dripBlobs.forEach((el, j) => {
      if (!el) return;
      const t = clamp01((p - 0.05 - j * 0.05) / 0.7);
      const m = smoothstep(t);
      const a = S[j % 2]!;
      const b = E[(j + 1) % 2]!;
      const z = Math.sin(Math.PI * t) * (20 - j * 3);
      const cx = a.cx + (b.cx - a.cx) * m + Math.sin(Math.PI * 2 * t + j * 1.7) * 30;
      const cy = a.cy + (b.cy - a.cy) * m;
      el.style.cssText = `width:${z}px;height:${z}px;left:${cx - z / 2}px;top:${cy - z / 2}px;opacity:1`;
    });
  }, []);

  const measureAnchors = useCallback(() => {
    const root = shellRef.current;
    if (!root) return;

    const topOrg = root.querySelector('[data-workplace-anchor="top-org"]');
    const topSite = root.querySelector('[data-workplace-anchor="top-site"]');
    // Prefer desktop sidebar slots (mobile drawer duplicates anchors when open).
    const desktopAside = root.querySelector("aside.hidden.md\\:flex") ?? root.querySelector("aside");
    const sideOrg =
      desktopAside?.querySelector('[data-workplace-anchor="side-org"]') ??
      root.querySelector('[data-workplace-anchor="side-org"]');
    const sideSite =
      desktopAside?.querySelector('[data-workplace-anchor="side-site"]') ??
      root.querySelector('[data-workplace-anchor="side-site"]');

    const s0 = readRect(topOrg);
    const s1 = readRect(topSite);
    const e0 = readRect(sideOrg);
    const e1 = readRect(sideSite);

    if (s0 && s1 && e0 && e1 && s0.w > 0 && e0.w > 0) {
      startAnchors.current = [s0, s1];
      endAnchors.current = [e0, e1];
    } else {
      startAnchors.current = null;
      endAnchors.current = null;
    }

    drawGoo(progressCur.current);
  }, [drawGoo]);

  useEffect(() => {
    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMd = window.matchMedia("(min-width: 768px)");
    reduceMotionRef.current = mqReduce.matches;
    mdMqRef.current = mqMd;

    const onReduce = () => {
      reduceMotionRef.current = mqReduce.matches;
      drawGoo(progressCur.current);
    };
    const onMd = () => {
      measureAnchors();
    };

    mqReduce.addEventListener("change", onReduce);
    mqMd.addEventListener("change", onMd);
    return () => {
      mqReduce.removeEventListener("change", onReduce);
      mqMd.removeEventListener("change", onMd);
    };
  }, [drawGoo, measureAnchors]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    function tick() {
      rafRef.current = 0;
      const reduce = reduceMotionRef.current;
      const cur = progressCur.current;
      const tgt = progressTgt.current;
      const next = cur + (tgt - cur) * (reduce ? 1 : 0.14);
      const settled = Math.abs(tgt - next) < 0.001;
      progressCur.current = settled ? tgt : next;
      const p = progressCur.current;
      applyCssVars(p);
      drawGoo(p);
      // Publish to React in coarse steps — CSS vars + goo already drive the frame.
      const bucket = Math.round(p * 40) / 40;
      if (bucket !== progressPublished.current || settled) {
        progressPublished.current = bucket;
        setCollapseProgress(p);
      }
      if (!settled) rafRef.current = requestAnimationFrame(tick);
    }

    function onScroll() {
      const main = mainRef.current;
      if (!main) return;
      const maxScroll = main.scrollHeight - main.clientHeight;
      // Too little overflow: stay expanded.
      const tgt = maxScroll < SCROLL_RANGE * 0.5 ? 0 : clamp01(main.scrollTop / SCROLL_RANGE);
      // Capture SoftSelect rects while still expanded, before the morph runs.
      if (progressTgt.current < 0.02 && tgt >= 0.02) measureAnchors();
      progressTgt.current = tgt;
      if (!rafRef.current) rafRef.current = requestAnimationFrame(tick);
    }

    function onResize() {
      measureAnchors();
      onScroll();
    }

    progressCur.current = 0;
    progressTgt.current = 0;
    applyCssVars(0);
    setCollapseProgress(0);

    // Measure after SoftSelects paint.
    const measureRaf = requestAnimationFrame(() => {
      measureAnchors();
      onScroll();
    });

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(measureRaf);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [hydrated, session, embed, applyCssVars, drawGoo, measureAnchors]);

  // Remeasure after SoftSelects mount / workplace query settles.
  useEffect(() => {
    const t0 = window.setTimeout(() => measureAnchors(), 50);
    const t1 = window.setTimeout(() => measureAnchors(), 300);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [hydrated, session, measureAnchors]);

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

  function renderSidebar(opts: {
    collapseProgress: number;
    alwaysShowWorkplace?: boolean;
    onNavigate?: () => void;
  }) {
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

        <WorkplaceSidebarControls
          collapseProgress={opts.collapseProgress}
          alwaysVisible={opts.alwaysShowWorkplace}
        />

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
    <div
      ref={shellRef}
      className="flex h-dvh overflow-hidden bg-sidebar"
      style={
        {
          "--wp-collapse": collapseProgress,
          "--wp-top-fade": workplaceTopFade(collapseProgress),
          "--wp-side-fade": workplaceSideFade(collapseProgress),
          "--wp-height-c": workplaceHeightCollapse(collapseProgress),
        } as CSSProperties
      }
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <filter id="workplace-goo-filter">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"
            />
          </filter>
        </defs>
      </svg>

      {/* Goo sits above chrome/panel, below SoftSelect anchors (z-30). */}
      <div
        ref={gooRef}
        id="workplace-goo"
        className="pointer-events-none fixed inset-0 z-[25] opacity-0"
        aria-hidden="true"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <span
            key={i}
            ref={(node) => {
              blobRefs.current[i] = node;
            }}
            className="absolute left-0 top-0 block rounded-full"
            style={{ background: GOO_CHIP, width: 0, height: 0 }}
          />
        ))}
      </div>

      <aside className="hidden h-full w-60 shrink-0 flex-col bg-sidebar text-white md:flex">
        {renderSidebar({ collapseProgress })}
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
              collapseProgress: 0,
              alwaysShowWorkplace: true,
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

        <WorkplaceTopBar collapseProgress={collapseProgress} />

        {/* Soft top corner always — thin residual chrome keeps radius readable when collapsed. */}
        <main
          ref={mainRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-tl-[1.75rem] bg-shell p-4 sm:p-6 md:rounded-tl-[2.25rem] md:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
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
