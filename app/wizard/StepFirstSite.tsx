"use client";

// ステップ5: 最初のサイト作成（F-03）
// v0.2: テンプレートは lib/templates-catalog.ts の定数を直接表示し、
// 作成は githubClient.createSite()（ブラウザからGitHub APIを直接呼ぶ）。
// 完了後は公開URLと「AIに最初の指示を出す」導線（F-03-4）。

import { useState } from "react";
import type { Site } from "@/lib/types";
import { TERMS } from "@/lib/terms";
import { TEMPLATES } from "@/lib/templates-catalog";
import * as githubClient from "@/lib/github-client";

const FALLBACK_MESSAGE = "うまくいきませんでした。もう一度お試しください。";

/** AppError（lib側が翻訳して投げる）/ Error のどちらでも message を取り出す */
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

export default function StepFirstSite({
  onBack,
  onDone,
}: {
  onBack: () => void;
  /** サイト作成が完了した時に呼ぶ（進捗を done として保存する） */
  onDone: () => void;
}) {
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSite, setCreatedSite] = useState<Site | null>(null);

  async function handleCreate() {
    if (!templateId || displayName.trim() === "") return;
    setSubmitting(true);
    setError(null);
    try {
      const site = await githubClient.createSite({
        displayName: displayName.trim(),
        templateId,
      });
      setCreatedSite(site);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  // 完了画面（F-03-4）
  if (createdSite) {
    return (
      <div className="card" style={{ textAlign: "center" }}>
        <div style={{ fontSize: 40 }} aria-hidden>
          🎉
        </div>
        <h2 style={{ marginTop: 8 }}>
          「{createdSite.displayName}」ができました！
        </h2>
        {createdSite.publishedUrl ? (
          <p>
            あなたのサイトはこちらで公開されます：
            <br />
            <a
              href={createdSite.publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: 17, fontWeight: 600 }}
            >
              {createdSite.publishedUrl}
            </a>
          </p>
        ) : (
          <p className="muted">
            公開の準備をしています。公開ページのアドレスは、数分後にサイトの画面で確認できます。
          </p>
        )}
        <p className="muted">
          つぎは、AIにお願いしてサイトをあなた好みに変えていきましょう。
          変更が届くと、GitHubからお知らせメールも届きます。
        </p>
        <a
          className="btn btn-primary"
          href={`/site?name=${encodeURIComponent(createdSite.repoName)}&tab=fix`}
          style={{ fontSize: 17, padding: "14px 32px", marginTop: 8 }}
        >
          AIに最初の指示を出す
        </a>
      </div>
    );
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{TERMS.createSite}</h2>
      <p className="muted">
        お好みのひな形を選んで、{TERMS.site}の名前を決めてください。
        中身はあとからAIにお願いして自由に変えられます。
      </p>

      <div
        role="radiogroup"
        aria-label="ひな形の選択"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 16,
          margin: "24px 0",
        }}
      >
        {TEMPLATES.map((template) => {
          const isSelected = templateId === template.id;
          return (
            <button
              key={template.id}
              role="radio"
              aria-checked={isSelected}
              onClick={() => setTemplateId(template.id)}
              className="card"
              style={{
                cursor: "pointer",
                textAlign: "left",
                fontFamily: "inherit",
                fontSize: 15,
                padding: 12,
                borderColor: isSelected ? "var(--primary)" : "var(--border)",
                borderWidth: 2,
                background: isSelected ? "#eff6ff" : "var(--surface)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={template.previewImage}
                alt={`${template.name}のプレビュー`}
                style={{
                  width: "100%",
                  aspectRatio: "4 / 3",
                  objectFit: "cover",
                  borderRadius: 6,
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  display: "block",
                  marginBottom: 8,
                }}
              />
              <strong style={{ display: "block" }}>
                {template.name}
                {isSelected && (
                  <span style={{ color: "var(--primary)", marginLeft: 8 }}>✓</span>
                )}
              </strong>
              <span className="muted">{template.description}</span>
            </button>
          );
        })}
      </div>

      <label style={{ display: "block", marginBottom: 16 }}>
        <span style={{ display: "block", fontWeight: 600, marginBottom: 6 }}>
          {TERMS.site}の名前
        </span>
        <input
          className="input"
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="例：山田花店のホームページ"
          maxLength={60}
        />
        <span className="muted">日本語で大丈夫です。あとから変更できます。</span>
      </label>

      {error && (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <button className="btn btn-secondary" onClick={onBack} disabled={submitting}>
          戻る
        </button>
        <button
          className="btn btn-primary"
          onClick={handleCreate}
          disabled={!templateId || displayName.trim() === "" || submitting}
        >
          {submitting ? "作っています…（少し時間がかかります）" : TERMS.createSite}
        </button>
      </div>
    </div>
  );
}
