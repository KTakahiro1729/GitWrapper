"use client";

// ダッシュボード — サイト一覧（画面一覧 §10-3）。複数サイト対応の構造。

import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import StatusBadge from "@/components/StatusBadge";
import ErrorNotice from "@/components/ErrorNotice";
import { apiFetch, ApiCallError } from "@/components/api";
import { formatDateTime } from "@/components/format";
import { useCurrentUser } from "@/components/useCurrentUser";
import { TERMS } from "@/lib/terms";
import type { Site } from "@/lib/types";

export default function DashboardPage() {
  const { user, loading: userLoading } = useCurrentUser();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [error, setError] = useState<ApiCallError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    apiFetch<{ sites: Site[] }>("/api/sites")
      .then(({ sites }) => {
        if (!cancelled) setSites(sites);
      })
      .catch((e: ApiCallError) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (userLoading) {
    return (
      <main className="container">
        <p className="muted">読み込み中…</p>
      </main>
    );
  }

  return (
    <>
      <Header />
      <main className="container">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 24,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24 }}>あなたの{TERMS.site}</h1>
          <Link href="/sites/new" className="btn btn-primary">
            {TERMS.createSite}
          </Link>
        </div>

        {error && (
          <ErrorNotice
            message={error.message}
            recoveryPrompt={error.recoveryPrompt}
          />
        )}

        {!error && sites === null && <p className="muted">読み込み中…</p>}

        {sites !== null && sites.length === 0 && (
          <div className="card" style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 17, marginTop: 0 }}>
              まだ{TERMS.site}がありません。
            </p>
            <p className="muted">
              最初の{TERMS.site}を作って、公開してみましょう。
            </p>
            <Link href="/sites/new" className="btn btn-primary">
              {TERMS.createSite}
            </Link>
          </div>
        )}

        {sites !== null && sites.length > 0 && (
          <div style={{ display: "grid", gap: 16 }}>
            {sites.map((site) => (
              <Link
                key={site.id}
                href={`/sites/${site.id}`}
                className="card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  textDecoration: "none",
                  color: "var(--text)",
                }}
              >
                <div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>
                    {site.displayName}
                  </div>
                  <div className="muted">
                    最終更新: {formatDateTime(site.lastPublishedAt)}
                  </div>
                </div>
                <StatusBadge status={site.deployStatus} />
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
