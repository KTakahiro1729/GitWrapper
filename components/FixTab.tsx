"use client";

// 「直してもらう」タブ（F-04）— 依頼を書いてプロンプトを作り、AIに貼るだけ。

import { useState } from "react";
import CopyButton from "./CopyButton";
import ErrorNotice from "./ErrorNotice";
import { apiFetch, ApiCallError } from "./api";
import { TERMS } from "@/lib/terms";

// よくある依頼テンプレート（F-04-4）。templateKey はサーバー契約に渡す値。
const REQUEST_TEMPLATES: {
  key: string;
  label: string;
  starter: string;
}[] = [
  {
    key: "text-edit",
    label: "文言を直す",
    starter: "「◯◯」という文章を「△△」に変えてください。",
  },
  {
    key: "image-replace",
    label: "画像を差し替える",
    starter:
      "トップの画像を差し替えたいです。どんな画像が良いか提案して、仮の画像に差し替えてください。",
  },
  {
    key: "color-change",
    label: "色を変える",
    starter: "サイト全体の色合いを◯◯系に変えてください。",
  },
  {
    key: "add-page",
    label: "ページを増やす",
    starter: "「◯◯」のページを新しく追加してください。内容は△△です。",
  },
];

interface Props {
  siteId: string;
  /** 未反映の「届いた変更」の件数（§9.3 コンフリクト回避の警告用） */
  pendingProposalCount: number;
  onGoToProposals: () => void;
}

export default function FixTab({
  siteId,
  pendingProposalCount,
  onGoToProposals,
}: Props) {
  const [request, setRequest] = useState("");
  const [templateKey, setTemplateKey] = useState<string | undefined>();
  const [result, setResult] = useState<{
    prompt: string;
    openUrl: string;
  } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<ApiCallError | null>(null);

  function applyTemplate(key: string, starter: string) {
    setTemplateKey(key);
    setRequest((prev) => (prev.trim() ? prev : starter));
  }

  async function handleGenerate() {
    if (!request.trim() || generating) return;
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiFetch<{ prompt: string; openUrl: string }>(
        `/api/sites/${siteId}/prompt`,
        {
          method: "POST",
          body: JSON.stringify({ request: request.trim(), templateKey }),
        }
      );
      setResult(res);
    } catch (e) {
      setError(e as ApiCallError);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div>
      {pendingProposalCount > 0 && (
        <div
          style={{
            background: "#fef3c7",
            border: "1px solid #fde68a",
            borderRadius: "var(--radius)",
            padding: 16,
            marginBottom: 20,
          }}
        >
          <p style={{ margin: 0 }}>
            まだ確認していない「{TERMS.proposal}」が {pendingProposalCount}{" "}
            件あります。新しい依頼を出す前に、先に「{TERMS.merge}」か「
            {TERMS.close}」を済ませることをおすすめします。
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: 10 }}
            onClick={onGoToProposals}
          >
            {TERMS.proposalsTab}を確認する
          </button>
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>直したいことを書く</h2>
        <p className="muted">
          日本語でそのまま書いてください。ボタンを押すと書き出しの例が入ります。
        </p>
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}
        >
          {REQUEST_TEMPLATES.map((t) => (
            <button
              key={t.key}
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 14px", fontSize: 14 }}
              onClick={() => applyTemplate(t.key, t.starter)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <textarea
          className="textarea"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder="例: トップページのお店の紹介文を、もっと親しみやすい言い方に変えてください。"
        />
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleGenerate}
            disabled={!request.trim() || generating}
          >
            {generating ? "作成中…" : "AIへの依頼文を作る"}
          </button>
        </div>
      </div>

      {error && (
        <ErrorNotice
          message={error.message}
          recoveryPrompt={error.recoveryPrompt}
        />
      )}

      {result && (
        <div className="card" style={{ marginTop: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>
            できあがった依頼文をAIに貼る
          </h2>
          <p className="muted">
            ①下の文をコピー → ②AIのページを開く → ③貼り付けて送信、の3ステップです。
          </p>
          <pre
            style={{
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              padding: 16,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              fontSize: 14,
              maxHeight: 320,
              overflow: "auto",
            }}
          >
            {result.prompt}
          </pre>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <CopyButton text={result.prompt} label="依頼文をコピーする" primary />
            <a
              href={result.openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
            >
              AIのページを開く
            </a>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            送信してしばらくすると、「{TERMS.proposalsTab}
            」タブに変更が届きます。
          </p>
        </div>
      )}
    </div>
  );
}
