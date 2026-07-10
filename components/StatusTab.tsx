"use client";

// 「公開状況」タブ（F-06）— URL・状態・履歴・巻き戻し。
// v0.2: githubClient を直接呼ぶ。デプロイ失敗時は復旧プロンプトを添える（F-06-4）。

import { useEffect, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import ErrorNotice from "./ErrorNotice";
import StatusBadge from "./StatusBadge";
import { toAppError } from "./errors";
import { formatDateTime } from "./format";
import { AI_SERVICES } from "@/lib/ai-services";
import * as githubClient from "@/lib/github-client";
import { buildRecoveryPrompt } from "@/lib/prompt";
import * as storage from "@/lib/storage";
import { TERMS } from "@/lib/terms";
import type { AppError, HistoryEntry, Site } from "@/lib/types";

interface Props {
  site: Site;
  onChanged: () => void;
}

export default function StatusTab({ site, onChanged }: Props) {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [revertTarget, setRevertTarget] = useState<HistoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    githubClient
      .listHistory(site.repoName)
      .then((history) => {
        if (!cancelled) setHistory(history);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(toAppError(e));
      });
    return () => {
      cancelled = true;
    };
  }, [site.repoName, reloadKey]);

  async function handleRevert() {
    if (!revertTarget) return;
    setBusy(true);
    setError(null);
    try {
      await githubClient.revertTo(site.repoName, revertTarget.sha);
      setRevertTarget(null);
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (e) {
      setError(toAppError(e));
      setRevertTarget(null);
    } finally {
      setBusy(false);
    }
  }

  // F-06-4: デプロイ失敗時にAIへ貼って相談するための復旧プロンプト
  const service = AI_SERVICES[storage.getAiService() ?? "claude-code"];
  const deployErrorRecoveryPrompt = buildRecoveryPrompt({
    repoFullName: site.repoFullName,
    context:
      "サイトの公開（Cloudflare Pages のデプロイ）がエラーになりました。最新の変更内容を確認し、公開が失敗する原因を修正してください。",
    repoInstruction: service.repoInstruction(site.repoFullName),
  });

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 8,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>{TERMS.production}</h2>
          <StatusBadge status={site.deployStatus} />
        </div>
        {site.publishedUrl ? (
          <p style={{ margin: "8px 0" }}>
            <a
              href={site.publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {site.publishedUrl}
            </a>
          </p>
        ) : (
          <p className="muted" style={{ margin: "8px 0" }}>
            公開の準備をしています。準備ができると、ここにサイトのURLが表示されます。
          </p>
        )}
        <p className="muted" style={{ margin: 0 }}>
          最終更新: {formatDateTime(site.lastPublishedAt)}
        </p>
        {site.deployStatus === "error" && (
          <ErrorNotice
            message="更新に失敗しました。もう一度お試しください。それでも直らないときは、下のボタンでメッセージをコピーしてAIに相談してください。"
            recoveryPrompt={deployErrorRecoveryPrompt}
          />
        )}
      </div>

      {error && (
        <ErrorNotice
          message={error.message}
          recoveryPrompt={error.recoveryPrompt}
        />
      )}

      <h2 style={{ fontSize: 18 }}>これまでの更新</h2>
      {history === null && !error && <p className="muted">読み込み中…</p>}
      {history !== null && history.length === 0 && (
        <p className="muted">まだ更新の記録はありません。</p>
      )}
      {history !== null &&
        history.map((h) => (
          <div
            key={h.sha}
            className="card"
            style={{
              marginBottom: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              padding: 16,
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>
                {h.summary}
                {h.isRevert && (
                  <span
                    className="badge badge-unknown"
                    style={{ marginLeft: 8 }}
                  >
                    巻き戻し
                  </span>
                )}
              </div>
              <div className="muted">{formatDateTime(h.publishedAt)}</div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flexShrink: 0 }}
              onClick={() => setRevertTarget(h)}
            >
              {TERMS.revert}
            </button>
          </div>
        ))}

      <ConfirmDialog
        open={revertTarget !== null}
        title={TERMS.revert}
        message={`「${revertTarget?.summary ?? ""}」の更新を取り消して、その前の状態に戻します。これ以降に反映した更新もすべて取り消されます。\n数分でサイトに反映されます。`}
        confirmLabel="前の状態に戻す"
        danger
        busy={busy}
        onConfirm={handleRevert}
        onCancel={() => setRevertTarget(null)}
      />
    </div>
  );
}
