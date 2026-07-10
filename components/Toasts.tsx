"use client";

// 画面内通知（F-07-1）— ポーリング検知した出来事（新しい「届いた変更」の到着、
// 公開完了/失敗）をトーストで知らせる。メール等のプッシュ型通知は持たない（v0.2）。

export type NoticeKind = "info" | "success" | "error";

export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}

const KIND_STYLES: Record<NoticeKind, { background: string; border: string }> =
  {
    info: { background: "#eff6ff", border: "#bfdbfe" },
    success: { background: "#dcfce7", border: "#bbf7d0" },
    error: { background: "#fee2e2", border: "#fecaca" },
  };

interface Props {
  notices: Notice[];
  onDismiss: (id: number) => void;
}

export default function Toasts({ notices, onDismiss }: Props) {
  if (notices.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{
        position: "fixed",
        top: 16,
        right: 16,
        zIndex: 200,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        maxWidth: 360,
        width: "calc(100% - 32px)",
      }}
    >
      {notices.map((n) => {
        const style = KIND_STYLES[n.kind];
        return (
          <div
            key={n.id}
            role="status"
            style={{
              background: style.background,
              border: `1px solid ${style.border}`,
              borderRadius: "var(--radius)",
              padding: "12px 14px",
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 12,
              boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <p style={{ margin: 0, fontSize: 14 }}>{n.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(n.id)}
              aria-label="通知を閉じる"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                font: "inherit",
                fontSize: 16,
                lineHeight: 1,
                padding: 2,
                color: "var(--text-muted)",
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
