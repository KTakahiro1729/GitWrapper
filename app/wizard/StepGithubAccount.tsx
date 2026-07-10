"use client";

// ステップ1: GitHubアカウントの用意（F-01-2）
// 未保有者向けに作成手順を段階表示する。スクリーンショットはプレースホルダー枠で代替。

import { useState } from "react";

/** スクリーンショット差し込み用のプレースホルダー枠 */
function ScreenshotPlaceholder({ caption }: { caption: string }) {
  return (
    <div
      style={{
        border: "2px dashed var(--border)",
        borderRadius: "var(--radius)",
        background: "var(--bg)",
        padding: "40px 16px",
        textAlign: "center",
        margin: "12px 0",
      }}
    >
      <div style={{ fontSize: 32 }} aria-hidden>
        🖼
      </div>
      <div className="muted">スクリーンショット：{caption}</div>
    </div>
  );
}

const GUIDE_STEPS: { title: string; body: string; caption: string }[] = [
  {
    title: "GitHubのアカウント作成ページを開く",
    body: "下の「作成ページを開く」ボタンを押すと、新しいタブでGitHubのアカウント作成ページが開きます。GitHubは、サイトの中身を安全に保管してくれる世界中で使われているサービスです。無料で使えます。",
    caption: "GitHubのアカウント作成ページ（Sign up）",
  },
  {
    title: "メールアドレスとパスワードを入力する",
    body: "ふだんお使いのメールアドレスを入力し、新しいパスワードを決めて入力します。パスワードは他のサービスと同じものを使い回さないようにしましょう。",
    caption: "メールアドレスとパスワードの入力画面",
  },
  {
    title: "ユーザー名を決める",
    body: "半角の英字と数字で、あなたの名前（ニックネームで大丈夫です）を入力します。すでに使われている名前は選べないので、数字を足すなどして調整してください。",
    caption: "ユーザー名（Username）の入力画面",
  },
  {
    title: "届いたメールの確認コードを入力する",
    body: "入力したメールアドレスに確認コードが届きます。メールを開いてコードを確認し、GitHubの画面に入力すれば完了です。届かない場合は迷惑メールフォルダも確認してください。",
    caption: "確認コード（8桁）の入力画面",
  },
];

export default function StepGithubAccount({ onNext }: { onNext: () => void }) {
  const [guideIndex, setGuideIndex] = useState<number | null>(null);

  // ガイド表示中（段階表示）
  if (guideIndex !== null) {
    const step = GUIDE_STEPS[guideIndex];
    const isLast = guideIndex === GUIDE_STEPS.length - 1;
    return (
      <div className="card">
        <p className="muted" style={{ margin: "0 0 4px" }}>
          アカウント作成ガイド（{guideIndex + 1} / {GUIDE_STEPS.length}）
        </p>
        <h2 style={{ marginTop: 0 }}>{step.title}</h2>
        <p>{step.body}</p>
        <ScreenshotPlaceholder caption={step.caption} />
        {guideIndex === 0 && (
          <p>
            <a
              className="btn btn-secondary"
              href="https://github.com/signup"
              target="_blank"
              rel="noopener noreferrer"
            >
              作成ページを開く（新しいタブ）
            </a>
          </p>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button
            className="btn btn-secondary"
            onClick={() =>
              setGuideIndex(guideIndex === 0 ? null : guideIndex - 1)
            }
          >
            戻る
          </button>
          {isLast ? (
            <button className="btn btn-primary" onClick={onNext}>
              アカウントを作成できた — 次へ進む
            </button>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => setGuideIndex(guideIndex + 1)}
            >
              できたら次の手順へ
            </button>
          )}
        </div>
      </div>
    );
  }

  // 入口: 保有確認
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>GitHubのアカウントはお持ちですか？</h2>
      <p className="muted">
        GitHubは、あなたのサイトの中身を保管しておく場所です。無料で作れて、
        このサービスをやめてもサイトの中身はあなたのGitHubアカウントに残ります。
      </p>
      <div style={{ display: "grid", gap: 12, marginTop: 24 }}>
        <button className="btn btn-primary" onClick={onNext}>
          持っている — 次へ進む
        </button>
        <button className="btn btn-secondary" onClick={() => setGuideIndex(0)}>
          持っていない — 作り方をていねいに見る
        </button>
      </div>
    </div>
  );
}
