"use client";

// 「直してもらう」タブ（F-04）— 依頼を書いてプロンプトを作り、AIに貼るだけ。
// v0.2: サーバー呼び出しを廃止し、lib/prompt.ts の buildPrompt をクライアントで直接実行する。

import { useState } from "react";
import CopyButton from "./CopyButton";
import { AI_SERVICES } from "@/lib/ai-services";
import { buildPrompt, REQUEST_TEMPLATES } from "@/lib/prompt";
import * as storage from "@/lib/storage";
import { TERMS } from "@/lib/terms";

interface Props {
  /** owner/repo 形式（プロンプトの対象リポジトリ指定に使う） */
  repoFullName: string;
  /** 未反映の「届いた変更」の件数（§9.3 コンフリクト回避の警告用） */
  pendingProposalCount: number;
  onGoToProposals: () => void;
  /** 依頼文をコピーした直後に呼ぶ（F-07-2: ポーリング短縮の合図） */
  onPromptCopied: () => void;
}

export default function FixTab({
  repoFullName,
  pendingProposalCount,
  onGoToProposals,
  onPromptCopied,
}: Props) {
  const [request, setRequest] = useState("");
  const [templateKey, setTemplateKey] = useState<string | undefined>();
  const [result, setResult] = useState<{
    prompt: string;
    openUrl: string;
  } | null>(null);

  function applyTemplate(key: string, starter: string) {
    setTemplateKey(key);
    setRequest((prev) => (prev.trim() ? prev : starter));
  }

  function handleGenerate() {
    if (!request.trim()) return;
    const service = AI_SERVICES[storage.getAiService() ?? "claude-code"];
    const prompt = buildPrompt({
      repoFullName,
      request: request.trim(),
      templateKey,
      repoInstruction: service.repoInstruction(repoFullName),
    });
    setResult({ prompt, openUrl: service.newSessionUrl });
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
          {Object.values(REQUEST_TEMPLATES).map((t) => (
            <button
              key={t.key}
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 14px", fontSize: 14 }}
              onClick={() => applyTemplate(t.key, t.body)}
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
            disabled={!request.trim()}
          >
            AIへの依頼文を作る
          </button>
        </div>
      </div>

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
            <CopyButton
              text={result.prompt}
              label="依頼文をコピーする"
              primary
              onCopied={onPromptCopied}
            />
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
