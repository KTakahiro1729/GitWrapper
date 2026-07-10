"use client";

// ログイン状態の確認とリダイレクト誘導（v0.2 ステートレス構成）。
// - storage.getTokens() が無ければ / へ
// - requireWizardDone のとき storage.getWizardStep() !== "done" なら /wizard へ
// - ユーザー情報は githubClient.getViewer()（GitHub API から都度取得。永続化しない）

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Viewer } from "@/lib/types";
import * as storage from "@/lib/storage";
import * as githubClient from "@/lib/github-client";

export function useCurrentUser(options?: { requireWizardDone?: boolean }) {
  const requireWizardDone = options?.requireWizardDone ?? true;
  const router = useRouter();
  const [user, setUser] = useState<Viewer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storage.getTokens()) {
      router.replace("/");
      return;
    }
    if (requireWizardDone && storage.getWizardStep() !== "done") {
      router.replace("/wizard");
      return;
    }
    let cancelled = false;
    githubClient
      .getViewer()
      .then((viewer) => {
        if (cancelled) return;
        setUser(viewer);
        setLoading(false);
      })
      .catch(() => {
        // トークン失効等。再ログイン導線（ランディング）へ
        if (!cancelled) router.replace("/");
      });
    return () => {
      cancelled = true;
    };
  }, [router, requireWizardDone]);

  return { user, loading };
}
