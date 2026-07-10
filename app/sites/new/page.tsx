"use client";

// サイト作成（F-03）— テンプレートを選んで表示名を入力するだけ。

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import ErrorNotice from "@/components/ErrorNotice";
import { apiFetch, ApiCallError } from "@/components/api";
import { useCurrentUser } from "@/components/useCurrentUser";
import type { Site, SiteTemplate } from "@/lib/types";

export default function NewSitePage() {
  const router = useRouter();
  const { user, loading: userLoading } = useCurrentUser();
  const [templates, setTemplates] = useState<SiteTemplate[] | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<ApiCallError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    apiFetch<{ templates: SiteTemplate[] }>("/api/templates")
      .then(({ templates }) => {
        if (!cancelled) setTemplates(templates);
      })
      .catch((e: ApiCallError) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleCreate() {
    if (!templateId || !displayName.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const { site } = await apiFetch<{ site: Site }>("/api/sites", {
        method: "POST",
        body: JSON.stringify({
          displayName: displayName.trim(),
          templateId,
        }),
      });
      router.push(`/sites/${site.id}`);
    } catch (e) {
      setError(e as ApiCallError);
      setCreating(false);
    }
  }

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
        <h1 style={{ fontSize: 24 }}>サイトを新しく作る</h1>

        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 18 }}>1. デザインのひな形を選ぶ</h2>
          {templates === null && !error && (
            <p className="muted">読み込み中…</p>
          )}
          {templates !== null && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: 16,
              }}
            >
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="card"
                  onClick={() => setTemplateId(t.id)}
                  style={{
                    cursor: "pointer",
                    textAlign: "left",
                    font: "inherit",
                    padding: 16,
                    borderColor:
                      templateId === t.id ? "var(--primary)" : "var(--border)",
                    borderWidth: 2,
                    outline: "none",
                  }}
                  aria-pressed={templateId === t.id}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={t.previewImage}
                    alt={`${t.name}のプレビュー`}
                    style={{
                      width: "100%",
                      borderRadius: 6,
                      border: "1px solid var(--border)",
                      display: "block",
                      marginBottom: 10,
                    }}
                  />
                  <div style={{ fontWeight: 600 }}>{t.name}</div>
                  <div className="muted">{t.description}</div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 18 }}>2. サイトの名前を決める</h2>
          <p className="muted">
            あとから変えられます。日本語でかまいません（例: 山田花店）。
          </p>
          <input
            className="input"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="サイトの名前"
            maxLength={60}
            style={{ maxWidth: 420 }}
          />
        </section>

        {error && (
          <ErrorNotice
            message={error.message}
            recoveryPrompt={error.recoveryPrompt}
          />
        )}

        <div style={{ marginTop: 24 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={!templateId || !displayName.trim() || creating}
          >
            {creating ? "作成しています…" : "この内容で作る"}
          </button>
          {creating && (
            <p className="muted" style={{ marginTop: 8 }}>
              サイトの置き場所を用意しています。1分ほどかかることがあります。
            </p>
          )}
        </div>
      </main>
    </>
  );
}
