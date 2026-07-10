"use client";

// ステップ4: AIサービス選択（F-02-4）
// lib/ai-services.ts の説明文を使ったカード選択 → v0.2では localStorage（lib/storage）に保存する。

import { useEffect, useState } from "react";
import type { AiService } from "@/lib/types";
import { AI_SERVICES } from "@/lib/ai-services";
import { getAiService, setAiService } from "@/lib/storage";

export default function StepAiSelect({
  onNext,
  onBack,
}: {
  onNext: () => void;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<AiService | null>(null);

  // 保存済みの選択があれば復元（静的エクスポートのためマウント後に読む）
  useEffect(() => {
    setSelected(getAiService());
  }, []);

  function handleConfirm() {
    if (!selected) return;
    setAiService(selected); // 選択を保存（以後のプロンプト文面切り替えに使う）
    onNext();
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

      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <button className="btn btn-secondary" onClick={onBack}>
          戻る
        </button>
        <button className="btn btn-primary" onClick={handleConfirm} disabled={!selected}>
          このサービスを使う — 次へ進む
        </button>
      </div>
    </div>
  );
}
