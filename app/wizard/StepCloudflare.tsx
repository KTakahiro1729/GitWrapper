"use client";

// ステップ3: Cloudflare連携（F-02-2）
// 公式「Cloudflare Workers and Pages」GitHub Appのインストール画面へ誘導し、
// 完了は「完了した」ボタンで自己申告 → POST /api/wizard/cloudflare-linked

import { useState } from "react";
import type { User } from "@/lib/types";
import { postJson } from "./api";

const CLOUDFLARE_APP_URL =
  "https://github.com/apps/cloudflare-workers-and-pages";

export default function StepCloudflare({
  user,
  onNext,
  onBack,
}: {
  user: User | null;
  onNext: () => void;
  onBack: () => void;
}) {
  const [opened, setOpened] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alreadyLinked = user?.cloudflareLinked === true;

  async function handleDone() {
    setSubmitting(true);
    setError(null);
    try {
      await postJson("/api/wizard/cloudflare-linked", { linked: true });
      onNext();
    } catch (e) {
      setError(e instanceof Error ? e.message : "うまくいきませんでした。もう一度お試しください。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>サイトを公開するための設定（Cloudflare）</h2>

      {alreadyLinked ? (
        <>
          <div
            style={{
              background: "#dcfce7",
              border: "1px solid #bbf7d0",
              borderRadius: "var(--radius)",
              padding: 16,
              color: "var(--success)",
              marginBottom: 16,
            }}
          >
            Cloudflareとの連携は完了しています
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
            <button className="btn btn-secondary" onClick={onBack}>
              戻る
            </button>
            <button className="btn btn-primary" onClick={onNext}>
              次へ進む
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            Cloudflareは、あなたのサイトをインターネットに無料で公開してくれるサービスです。
            一度つなげば、以後の公開はぜんぶ自動で行われます。
          </p>
          <ol className="muted" style={{ paddingLeft: 20 }}>
            <li>下のボタンで設定ページを開きます（新しいタブが開きます）</li>
            <li>緑色の「Install」ボタンを押し、画面の案内にしたがって進めます</li>
            <li>終わったらこの画面に戻り、「設定が完了した」を押してください</li>
          </ol>

          <p style={{ marginTop: 16 }}>
            <a
              className="btn btn-secondary"
              href={CLOUDFLARE_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpened(true)}
            >
              Cloudflareの設定ページを開く（新しいタブ）
            </a>
          </p>

          {error && (
            <div className="error-box" style={{ marginTop: 16 }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
            <button className="btn btn-secondary" onClick={onBack} disabled={submitting}>
              戻る
            </button>
            <button
              className="btn btn-primary"
              onClick={handleDone}
              disabled={submitting}
              title={opened ? undefined : "先に設定ページでの操作を済ませてください"}
            >
              {submitting ? "確認しています…" : "設定が完了した — 次へ進む"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
