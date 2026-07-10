"use client";

// ステップ2: 本サービスとGitHubの連携（F-01-1, F-01-3）
// v0.2: lib/auth.loginUrl() のGitHub認可画面へ遷移し、/callback で戻ってくる。
// 連携済みかどうかは親（wizard/page.tsx）がトークン有無＋getViewer()で判定して渡す。

import type { Viewer } from "@/lib/types";
import { loginUrl } from "@/lib/auth";

export default function StepServiceLink({
  loggedIn,
  viewer,
  onNext,
  onBack,
}: {
  loggedIn: boolean;
  viewer: Viewer | null;
  onNext: () => void;
  onBack: () => void;
}) {
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>このサービスとGitHubをつなぐ</h2>

      {loggedIn ? (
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
            {viewer
              ? `連携が完了しています（${viewer.login} さん）`
              : "連携が完了しています"}
          </div>
          <p className="muted">
            これから、サイトに変更が届いたときは、GitHubからお知らせメールも届きます。
            この画面を開いていないときでも、メールで気づくことができます。
          </p>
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
            <button
              className="btn btn-primary"
              onClick={() => {
                window.location.href = loginUrl();
              }}
            >
              GitHubと連携する
            </button>
          </div>
        </>
      )}
    </div>
  );
}
