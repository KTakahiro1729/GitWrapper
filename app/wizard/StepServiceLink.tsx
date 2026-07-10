"use client";

// ステップ2: 本サービスとGitHubの連携（F-01-1, F-01-3）
// /api/auth/login 経由でGitHub Appのインストール・認可へ誘導する。

import type { User } from "@/lib/types";

export default function StepServiceLink({
  user,
  onNext,
  onBack,
}: {
  user: User | null;
  onNext: () => void;
  onBack: () => void;
}) {
  const linked = user !== null;

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>このサービスとGitHubをつなぐ</h2>

      {linked ? (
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
            連携が完了しています（{user.githubLogin} さん）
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
            「連携する」ボタンを押すとGitHubの画面が開きます。
            画面の案内にしたがって許可すると、自動でこの画面に戻ってきます。
          </p>
          <p className="muted">
            許可するのは、このサービスがあなたのサイトをお預かりして更新するために
            必要な最小限の範囲だけです。
          </p>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
            <button className="btn btn-secondary" onClick={onBack}>
              戻る
            </button>
            <a className="btn btn-primary" href="/api/auth/login">
              GitHubと連携する
            </a>
          </div>
        </>
      )}
    </div>
  );
}
