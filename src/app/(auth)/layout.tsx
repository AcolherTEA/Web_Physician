"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuthStore } from "@/stores/auth-store";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s.hydrated);
  const router = useRouter();

  useEffect(() => {
    if (hydrated && session) router.replace("/home");
  }, [hydrated, session, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-shell px-4 py-10">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
