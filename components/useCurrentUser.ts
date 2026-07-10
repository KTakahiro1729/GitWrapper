"use client";

// ログイン状態の確認とリダイレクト誘導。
// 未ログイン → / へ。requireWizardDone のとき wizardStep が "done" でなければ /wizard へ。

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/lib/types";
import { apiFetch } from "./api";

export function useCurrentUser(options?: { requireWizardDone?: boolean }) {
  const requireWizardDone = options?.requireWizardDone ?? true;
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ user: User | null }>("/api/me")
      .then(({ user }) => {
        if (cancelled) return;
        if (!user) {
          router.replace("/");
          return;
        }
        if (requireWizardDone && user.wizardStep !== "done") {
          router.replace("/wizard");
          return;
        }
        setUser(user);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) router.replace("/");
      });
    return () => {
      cancelled = true;
    };
  }, [router, requireWizardDone]);

  return { user, loading };
}
