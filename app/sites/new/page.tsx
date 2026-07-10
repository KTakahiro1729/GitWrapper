"use client";

// サイト作成（F-03）— テンプレートを選んで表示名を入力するだけ。
// v0.2: テンプレート一覧は lib/templates-catalog.ts から直接、作成は githubClient.createSite()。

import { useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import ErrorNotice from "@/components/ErrorNotice";
import { toAppError } from "@/components/errors";
import { useCurrentUser } from "@/components/useCurrentUser";
import * as githubClient from "@/lib/github-client";
import { TEMPLATES } from "@/lib/templates-catalog";
import type { AppError } from "@/lib/types";

export default function NewSitePage() {
  const router = useRouter();
  const { loading: userLoading } = useCurrentUser();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  async function handleCreate() {
    if (!templateId || !displayName.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const site = await githubClient.createSite({
        displayName: displayName.trim(),
        templateId,
      });
      router.push(`/site?name=${encodeURIComponent(site.repoName)}`);
    } catch (e) {
      setError(toAppError(e));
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
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 16,
            }}
          >
            {TEMPLATES.map((t) => (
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
