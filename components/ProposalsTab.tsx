"use client";

// 「届いた変更」タブ（F-05）— お試しページで確認して、反映するか取り下げる。

import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import ErrorNotice from "./ErrorNotice";
import { apiFetch, ApiCallError } from "./api";
import { formatDateTime } from "./format";
import { TERMS } from "@/lib/terms";
import type { ChangeProposal } from "@/lib/types";

interface Props {
  siteId: string;
  proposals: ChangeProposal[] | null;
  onChanged: () => void;
  onGoToFix: () => void;
  onMerged: () => void;
}

type PendingAction = { type: "merge" | "close"; proposal: ChangeProposal };

export default function ProposalsTab({
  siteId,
  proposals,
  onChanged,
  onGoToFix,
  onMerged,
}: Props) {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiCallError | null>(null);
  const [closedNotice, setClosedNotice] = useState(false);
  const [diffs, setDiffs] = useState<Record<number, string | "loading">>({});

  async function runAction(action: PendingAction) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/sites/${siteId}/proposals/${action.proposal.number}/${action.type}`,
        { method: "POST" }
      );
      setPending(null);
      onChanged();
      if (action.type === "merge") {
        onMerged();
      } else {
        setClosedNotice(true);
      }
    } catch (e) {
      setError(e as ApiCallError);
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  async function toggleDiff(proposal: ChangeProposal) {
    const current = diffs[proposal.number];
    if (current !== undefined && current !== "loading") {
      setDiffs((d) => {
        const next = { ...d };
        delete next[proposal.number];
        return next;
      });
      return;
    }
    setDiffs((d) => ({ ...d, [proposal.number]: "loading" }));
    try {
      const { diff } = await apiFetch<{ diff: string }>(
        `/api/sites/${siteId}/proposals/${proposal.number}/diff`
      );
      setDiffs((d) => ({ ...d, [proposal.number]: diff }));
    } catch (e) {
      setError(e as ApiCallError);
      setDiffs((d) => {
        const next = { ...d };
        delete next[proposal.number];
        return next;
      });
    }
  }

  return (
    <div>
      {error && (
        <ErrorNotice
          message={error.message}
          recoveryPrompt={error.recoveryPrompt}
        />
      )}

      {closedNotice && (
        <div className="card" style={{ marginBottom: 20 }}>
          <p style={{ marginTop: 0 }}>
            変更を{TERMS.close}ました。「{TERMS.fixTab}
            」タブから、改めて依頼し直せます。
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setClosedNotice(false);
              onGoToFix();
            }}
          >
            {TERMS.fixTab}に進む
          </button>
        </div>
      )}

      {proposals === null && <p className="muted">読み込み中…</p>}

      {proposals !== null && proposals.length === 0 && (
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <p style={{ marginTop: 0 }}>いま届いている変更はありません。</p>
          <p className="muted">
            AIに依頼を送ると、数分後にここに届きます。このページは自動で更新されます。
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onGoToFix}
          >
            {TERMS.fixTab}に進む
          </button>
        </div>
      )}

      {proposals !== null &&
        proposals.map((p) => {
          const diff = diffs[p.number];
          return (
            <div key={p.number} className="card" style={{ marginBottom: 16 }}>
              <p style={{ marginTop: 0, fontSize: 16, fontWeight: 600 }}>
                {p.summary}
              </p>
              <p className="muted" style={{ margin: "4px 0 12px" }}>
                届いた日時: {formatDateTime(p.createdAt)}
              </p>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {p.previewUrl ? (
                  <a
                    href={p.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    {TERMS.preview}で見てみる
                  </a>
                ) : (
                  <span className="muted">
                    {TERMS.preview}を準備中です。少し待つと見られます。
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setPending({ type: "merge", proposal: p })}
                >
                  {TERMS.merge}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setPending({ type: "close", proposal: p })}
                >
                  {TERMS.close}
                </button>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => toggleDiff(p)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--primary)",
                    cursor: "pointer",
                    padding: 0,
                    font: "inherit",
                    fontSize: 14,
                  }}
                >
                  {diff !== undefined && diff !== "loading"
                    ? "詳しい変更内容を閉じる"
                    : "詳しい変更内容を見る（上級者向け）"}
                </button>
                {diff === "loading" && (
                  <p className="muted" style={{ marginBottom: 0 }}>
                    読み込み中…
                  </p>
                )}
                {diff !== undefined && diff !== "loading" && (
                  <pre
                    style={{
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius)",
                      padding: 12,
                      fontSize: 12,
                      overflow: "auto",
                      maxHeight: 320,
                      marginBottom: 0,
                    }}
                  >
                    {diff}
                  </pre>
                )}
              </div>
            </div>
          );
        })}

      <ConfirmDialog
        open={pending?.type === "merge"}
        title={TERMS.merge}
        message={`この変更をあなたの${TERMS.production}に反映します。反映後、数分でサイトが新しくなります。\nあとから「${TERMS.revert}」で戻すこともできます。`}
        confirmLabel={TERMS.merge}
        busy={busy}
        onConfirm={() => pending && runAction(pending)}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={pending?.type === "close"}
        title={TERMS.close}
        message={`この変更を${TERMS.close}ます。公開中のサイトは変わりません。\n取り下げたあと、「${TERMS.fixTab}」タブから依頼し直せます。`}
        confirmLabel={TERMS.close}
        danger
        busy={busy}
        onConfirm={() => pending && runAction(pending)}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
