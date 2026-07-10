"use client";

// ランディング / ログイン（要件 §10-1）
// 訴求: 追加のAI課金ゼロ・ホスティング無料・資産は自分のGitHubに残る
// v0.2: ログイン状態は localStorage のトークン有無で判定（サーバーAPIなし）。
// ログインは lib/auth.loginUrl() への遷移（GitHub認可 → /callback で受け取る）。

import { useEffect, useState } from "react";
import { loginUrl } from "@/lib/auth";
import { getTokens, getWizardStep } from "@/lib/storage";
import { TERMS } from "@/lib/terms";

export default function LandingPage() {
  const [loaded, setLoaded] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [setupDone, setSetupDone] = useState(false);

  // 静的エクスポートのためサーバー描画時は判定できない。マウント後に判定する
  useEffect(() => {
    setLoggedIn(getTokens() !== null);
    setSetupDone(getWizardStep() === "done");
    setLoaded(true);
  }, []);

  function handleLogin() {
    window.location.href = loginUrl();
  }

  return (
    <main className="container">
      {/* ヒーロー */}
      <section style={{ textAlign: "center", padding: "48px 0 40px" }}>
        <h1 style={{ fontSize: 34, margin: "0 0 16px" }}>
          AIに頼んで、じぶんのサイトを持とう
        </h1>
        <p className="muted" style={{ fontSize: 17, maxWidth: 560, margin: "0 auto 32px" }}>
          むずかしい設定はぜんぶおまかせ。日本語でお願いを書くだけで、
          あなたのWebサイトが作れて、無料で公開できます。
        </p>

        {loaded && loggedIn ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            {setupDone ? (
              <a className="btn btn-primary" href="/dashboard" style={{ fontSize: 17, padding: "14px 32px" }}>
                ダッシュボードを開く
              </a>
            ) : (
              <a className="btn btn-primary" href="/wizard" style={{ fontSize: 17, padding: "14px 32px" }}>
                セットアップの続きから再開する
              </a>
            )}
            <span className="muted">ログイン中です</span>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <button
              className="btn btn-primary"
              onClick={handleLogin}
              style={{ fontSize: 17, padding: "14px 32px" }}
            >
              はじめる（無料）
            </button>
            <a href="/wizard" className="muted">
              はじめての方はこちら — 準備からていねいにご案内します
            </a>
            <p className="muted" style={{ maxWidth: 480, margin: 0 }}>
              ログイン情報はお使いのブラウザの中にだけ保存されます。
              ブラウザを変えたときや消えてしまったときも、もう一度ログインするだけで元どおり使えます。
            </p>
          </div>
        )}
      </section>

      {/* 3つの訴求ポイント */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 48,
        }}
      >
        <div className="card">
          <h3 style={{ marginTop: 0 }}>追加のAI課金ゼロ</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            いまお使いのAIサービス（Claude や ChatGPT）の契約をそのまま使います。
            このサービスのための追加料金はありません。
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>ホスティング無料</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            サイトの公開にかかる費用は無料。公開したサイトはずっとインターネットで見られます。
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>資産は自分のGitHubに残る</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            サイトの中身はあなた自身のGitHubアカウントに保存されます。
            このサービスをやめても、サイトはあなたのものです。
          </p>
        </div>
      </section>

      {/* 使い方の流れ */}
      <section style={{ marginBottom: 48 }}>
        <h2 style={{ textAlign: "center" }}>使い方はかんたん3ステップ</h2>
        <ol style={{ display: "grid", gap: 12, padding: 0, listStyle: "none", maxWidth: 640, margin: "24px auto 0" }}>
          <li className="card" style={{ display: "flex", gap: 16, alignItems: "baseline" }}>
            <strong style={{ color: "var(--primary)", fontSize: 20 }}>1</strong>
            <div>
              <strong>{TERMS.createSite}</strong>
              <div className="muted">お好みのひな形を選んで、名前をつけるだけ。</div>
            </div>
          </li>
          <li className="card" style={{ display: "flex", gap: 16, alignItems: "baseline" }}>
            <strong style={{ color: "var(--primary)", fontSize: 20 }}>2</strong>
            <div>
              <strong>日本語でお願いを書いて、AIに貼る</strong>
              <div className="muted">
                「{TERMS.fixTab}」に依頼を書くと、AIに渡す文面ができあがります。
              </div>
            </div>
          </li>
          <li className="card" style={{ display: "flex", gap: 16, alignItems: "baseline" }}>
            <strong style={{ color: "var(--primary)", fontSize: 20 }}>3</strong>
            <div>
              <strong>{TERMS.proposal}を{TERMS.preview}で見て、{TERMS.merge}</strong>
              <div className="muted">
                気に入ったらボタンひとつで公開。気に入らなければ{TERMS.close}だけです。
              </div>
            </div>
          </li>
        </ol>
      </section>

      {/* 締めのCTA */}
      {loaded && !loggedIn && (
        <section style={{ textAlign: "center", paddingBottom: 48 }}>
          <button
            className="btn btn-primary"
            onClick={handleLogin}
            style={{ fontSize: 17, padding: "14px 32px" }}
          >
            はじめる（無料）
          </button>
        </section>
      )}

      <footer className="muted" style={{ textAlign: "center", padding: "24px 0", borderTop: "1px solid var(--border)" }}>
        じぶんサイト — あなたのAI契約で、あなたのサイトを。
      </footer>
    </main>
  );
}
