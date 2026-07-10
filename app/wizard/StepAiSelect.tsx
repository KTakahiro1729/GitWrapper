"use client";

// ステップ4: AIサービス選択（F-02-4）
// lib/ai-services.ts の説明文を使ったカード選択 → POST /api/wizard/ai-service

import { useState } from "react";
import type { AiService, User } from "@/lib/types";
import { AI_SERVICES } from "@/lib/ai-services";
import { postJson } from "./api";

export default function StepAiSelect({
  user,
  onNext,
  onBack,
}: {
  user: User | null;
  onNext: () => void;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<AiService | null>(
    user?.aiService ?? null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      await postJson("/api/wizard/ai-service", { aiService: selected });
      onNext();
    } catch (e) {
      setError(e instanceof Error ? e.message : "うまくいきませんでした。もう一度お試しください。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>お使いのAIサービスを選んでください</h2>
      <p className="muted">
        サイトの修正はこのAIサービスにお願いします。すでに契約しているもの、
        またはこれから契約するものを選んでください（あとから変更もできます）。
      </p>

      <div
        role="radiogroup"
        aria-label="AIサービスの選択"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
          margin: "24px 0",
        }}
      >
        {Object.values(AI_SERVICES).map((service) => {
          const isSelected = selected === service.id;
          return (
            <button
              key={service.id}
              role="radio"
              aria-checked={isSelected}
              onClick={() => setSelected(service.id)}
              className="card"
              style={{
                cursor: "pointer",
                textAlign: "left",
                fontFamily: "inherit",
                fontSize: 15,
                borderColor: isSelected ? "var(--primary)" : "var(--border)",
                borderWidth: 2,
                background: isSelected ? "#eff6ff" : "var(--surface)",
              }}
            >
              <strong style={{ display: "block", marginBottom: 8 }}>
                {service.label}
                {isSelected && (
                  <span style={{ color: "var(--primary)", marginLeft: 8 }}>✓ 選択中</span>
                )}
              </strong>
              <span className="muted">{service.description}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <button className="btn btn-secondary" onClick={onBack} disabled={submitting}>
          戻る
        </button>
        <button
          className="btn btn-primary"
          onClick={handleConfirm}
          disabled={!selected || submitting}
        >
          {submitting ? "保存しています…" : "このサービスを使う — 次へ進む"}
        </button>
      </div>
    </div>
  );
}
