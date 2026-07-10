"use client";

// OAuthコールバック（v0.2 / F-01）
// GitHubの認可画面から ?code= 付きで戻ってくるページ。
// lib/auth.handleCallback(code) でトークンを受け取り（localStorageへ保存）、
// ウィザードの進みぐあいに応じて /dashboard または /wizard へ移動する。
// 静的エクスポートのため useSearchParams は Suspense でラップする。

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { handleCallback, loginUrl } from "@/lib/auth";
import { getWizardStep } from "@/lib/storage";

const FALLBACK_MESSAGE =
  "ログインの処理でうまくいきませんでした。お手数ですが、もう一度ログインをお試しください。";

function errorMessage(e: unknown): string {
  if (
    e &&
    typeof e === "object" &&
    "message" in e &&
    typeof (e as { message: unknown }).message === "string" &&
    (e as { message: string }).message !== ""
  ) {
    return (e as { message: string }).message;
  }
  return FALLBACK_MESSAGE;
}

function CallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    if (!code) {
      // GitHub側でキャンセルした場合など（?error= で戻ることがある）
      setError(
        "ログインに必要な情報を受け取れませんでした。とちゅうで画面を閉じた場合などに起こります。もう一度ログインをお試しください。"
      );
      return;
    }

    let cancelled = false;
    handleCallback(code)
      .then(() => {
        if (cancelled) return;
        const next = getWizardStep() === "done" ? "/dashboard" : "/wizard";
        router.replace(next);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, router]);

  if (error) {
    return (
      <div className="card" style={{ textAlign: "center" }}>
        <h1 style={{ fontSize: 22, marginTop: 0 }}>ログインできませんでした</h1>
        <div className="error-box" style={{ textAlign: "left", margin: "16px 0" }}>
          {error}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <button
            className="btn btn-primary"
            onClick={() => {
              window.location.href = loginUrl();
            }}
          >
            もう一度ログインする
          </button>
          <a href="/" className="muted">
            最初のページに戻る
          </a>
        </div>
      </div>
    );
  }

  return (
    <p className="muted" style={{ textAlign: "center", padding: "64px 0" }}>
      ログインしています。そのままお待ちください…
    </p>
  );
}

export default function CallbackPage() {
  return (
    <main className="container" style={{ maxWidth: 560 }}>
      <Suspense
        fallback={
          <p className="muted" style={{ textAlign: "center", padding: "64px 0" }}>
            読み込んでいます…
          </p>
        }
      >
        <CallbackInner />
      </Suspense>
    </main>
  );
}
