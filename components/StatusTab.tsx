"use client";

// 「公開状況」タブ（F-06）— URL・状態・履歴・巻き戻し。

import { useEffect, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import ErrorNotice from "./ErrorNotice";
import StatusBadge from "./StatusBadge";
import { apiFetch, ApiCallError } from "./api";
import { formatDateTime } from "./format";
import { TERMS } from "@/lib/terms";
import type { HistoryEntry, Site } from "@/lib/types";

interface Props {
  site: Site;
  onChanged: () => void;
}

export default function StatusTab({ site, onChanged }: Props) {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [revertTarget, setRevertTarget] = useState<HistoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiCallError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ history: HistoryEntry[] }>(`/api/sites/${site.id}/history`)
      .then(({ history }) => {
        if (!cancelled) setHistory(history);
      })
      .catch((e: ApiCallError) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [site.id, reloadKey]);

  async function handleRevert() {
    if (!revertTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/sites/${site.id}/revert`, {
        method: "POST",
        body: JSON.stringify({ sha: revertTarget.sha }),
      });
      setRevertTarget(null);
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (e) {
      setError(e as ApiCallError);
      setRevertTarget(null);
    } finally {
      setBusy(false);
    }
  }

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
          <ErrorNotice message="更新に失敗しました。もう一度お試しください。それでも直らないときは、「直してもらう」タブからAIに相談してください。" />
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
