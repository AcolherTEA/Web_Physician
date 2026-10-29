"use client";

import type { ReactNode } from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-2xl bg-soft ${className}`}
      aria-hidden
    />
  );
}

export function SkeletonText({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={`h-3 ${i === lines - 1 ? "w-2/3" : "w-full"} rounded-full`}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({
  className = "",
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-card)] sm:p-6 ${className}`}
    >
      {children ?? (
        <>
          <Skeleton className="mb-3 h-5 w-40" />
          <SkeletonText lines={3} />
        </>
      )}
    </div>
  );
}

export function PageSkeleton({
  variant = "page",
}: {
  variant?: "page" | "ficha" | "list" | "form" | "grid";
}) {
  if (variant === "list") {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full rounded-full" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-[1.25rem]" />
        ))}
      </div>
    );
  }
  if (variant === "form") {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-2/3" />
        <Skeleton className="h-11 w-32 rounded-full" />
      </div>
    );
  }
  if (variant === "grid") {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando">
        <Skeleton className="h-8 w-52" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    );
  }
  if (variant === "ficha") {
    return (
      <div className="space-y-5" role="status" aria-label="Carregando ficha">
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4" role="status" aria-label="Carregando">
      <Skeleton className="h-8 w-56" />
      <SkeletonText lines={2} className="max-w-md" />
      <SkeletonCard className="min-h-40" />
    </div>
  );
}

export function QueryErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-[1.25rem] border border-danger/25 bg-danger-soft/40 px-5 py-8 text-center shadow-[var(--shadow-soft)]"
    >
      <p className="font-semibold text-text-strong">Algo deu errado</p>
      <p className="mt-2 text-sm text-muted">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary shadow-[var(--shadow-soft)] transition hover:bg-primary-dark"
        >
          Tentar de novo
        </button>
      ) : null}
    </div>
  );
}
