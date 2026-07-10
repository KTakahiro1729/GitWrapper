"use client";

// ウィザードの進捗バー（F-02-1）

import type { WizardStep } from "@/lib/types";

export const STEP_ORDER: WizardStep[] = [
  "github-account",
  "service-link",
  "cloudflare-link",
  "ai-select",
  "first-site",
];

export const STEP_LABELS: Record<WizardStep, string> = {
  "github-account": "GitHubアカウント",
  "service-link": "サービス連携",
  "cloudflare-link": "Cloudflare連携",
  "ai-select": "AIサービス選択",
  "first-site": "サイト作成",
};

export default function ProgressBar({ current }: { current: WizardStep }) {
  const index = STEP_ORDER.indexOf(current);
  const percent = ((index + 1) / STEP_ORDER.length) * 100;

  return (
    <div style={{ marginBottom: 32 }}>
      <div
        className="muted"
        style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}
      >
        <span>
          ステップ {index + 1} / {STEP_ORDER.length}：{STEP_LABELS[current]}
        </span>
        <span>{Math.round(percent)}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={STEP_ORDER.length}
        aria-valuenow={index + 1}
        aria-label="セットアップの進みぐあい"
        style={{
          height: 8,
          borderRadius: 999,
          background: "var(--border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: "100%",
            background: "var(--primary)",
            transition: "width 0.3s",
          }}
        />
      </div>
    </div>
  );
}
