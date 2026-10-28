"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui";

type Props = {
  dirty: boolean;
  /** Persist draft before leaving. Return true if ok to navigate. */
  onSave: () => Promise<boolean>;
};

/**
 * Intercepts in-app link clicks and browser unload when `dirty`.
 * Offers: permanecer · sair sem salvar · sair e salvar.
 */
export function UnsavedLeaveGuard({ dirty, onSave }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const allowNext = useRef(false);

  const requestLeave = useCallback((href: string) => {
    setPendingHref(href);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!dirty) return;

    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;

    function onClick(e: MouseEvent) {
      if (allowNext.current) {
        allowNext.current = false;
        return;
      }
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const el = (e.target as Element | null)?.closest?.("a[href]");
      if (!el) return;
      const anchor = el as HTMLAnchorElement;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const next = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next === current) return;
      // Stay within the same consultation page (e.g. hash) — allow
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      requestLeave(next);
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty, requestLeave]);

  function stay() {
    setOpen(false);
    setPendingHref(null);
  }

  function leaveWithoutSaving() {
    if (!pendingHref) return;
    const href = pendingHref;
    allowNext.current = true;
    setOpen(false);
    setPendingHref(null);
    router.push(href);
  }

  async function leaveAndSave() {
    if (!pendingHref) return;
    setBusy(true);
    try {
      const ok = await onSave();
      if (!ok) return;
      const href = pendingHref;
      allowNext.current = true;
      setOpen(false);
      setPendingHref(null);
      router.push(href);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal
      aria-labelledby="unsaved-leave-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={stay}
      />
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-card p-5 shadow-2xl">
        <h2 id="unsaved-leave-title" className="font-display text-xl font-semibold text-text-strong">
          Sair da consulta?
        </h2>
        <p className="mt-2 text-sm text-muted">
          Há alterações que ainda não foram salvas. Você pode salvar o rascunho e sair, sair sem
          salvar ou permanecer nesta tela.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button type="button" onClick={() => void leaveAndSave()} disabled={busy}>
            {busy ? "Salvando…" : "Sair e salvar"}
          </Button>
          <Button type="button" variant="secondary" onClick={leaveWithoutSaving} disabled={busy}>
            Sair sem salvar
          </Button>
          <Button type="button" variant="ghost" onClick={stay} disabled={busy}>
            Permanecer
          </Button>
        </div>
      </div>
    </div>
  );
}
