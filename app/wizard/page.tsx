"use client";

// 初回セットアップウィザード（F-02）
// 5ステップ・進捗バー付き。GET /api/me で現在ステップから再開し、
// 各ステップ遷移時に POST /api/wizard/step で進捗を保存する（F-02-3）。

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User, WizardStep } from "@/lib/types";
import ProgressBar, { STEP_ORDER } from "./ProgressBar";
import StepGithubAccount from "./StepGithubAccount";
import StepServiceLink from "./StepServiceLink";
import StepCloudflare from "./StepCloudflare";
import StepAiSelect from "./StepAiSelect";
import StepFirstSite from "./StepFirstSite";
import { saveWizardStep } from "./api";

export default function WizardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [step, setStep] = useState<WizardStep | null>(null);

  // 初回表示: ログイン状態と保存済みステップを確認して再開（F-02-3）
  useEffect(() => {
    let cancelled = false;
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user: User | null }) => {
        if (cancelled) return;
        setUser(data.user);
        if (data.user === null) {
          setStep("github-account");
        } else if (data.user.wizardStep === "done") {
          router.replace("/dashboard");
        } else {
          setStep(data.user.wizardStep);
        }
      })
      .catch(() => {
        if (!cancelled) setStep("github-account");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  function goTo(next: WizardStep) {
    setStep(next);
    saveWizardStep(next); // 進捗保存（未ログイン時は失敗しても続行）
    window.scrollTo({ top: 0 });
  }

  function goNext(current: WizardStep) {
    const index = STEP_ORDER.indexOf(current);
    if (index < STEP_ORDER.length - 1) goTo(STEP_ORDER[index + 1]);
  }

  function goBack(current: WizardStep) {
    const index = STEP_ORDER.indexOf(current);
    if (index > 0) goTo(STEP_ORDER[index - 1]);
  }

  if (step === null) {
    return (
      <main className="container" style={{ maxWidth: 640 }}>
        <p className="muted" style={{ textAlign: "center", padding: "64px 0" }}>
          読み込んでいます…
        </p>
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 640 }}>
      <header style={{ textAlign: "center", marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>はじめての準備</h1>
        <p className="muted" style={{ margin: 0 }}>
          あと少しで、あなたのサイトが公開できます。途中でやめても、続きから再開できます。
        </p>
      </header>

      <ProgressBar current={step} />

      {step === "github-account" && (
        <StepGithubAccount onNext={() => goNext("github-account")} />
      )}
      {step === "service-link" && (
        <StepServiceLink
          user={user}
          onNext={() => goNext("service-link")}
          onBack={() => goBack("service-link")}
        />
      )}
      {step === "cloudflare-link" && (
        <StepCloudflare
          user={user}
          onNext={() => goNext("cloudflare-link")}
          onBack={() => goBack("cloudflare-link")}
        />
      )}
      {step === "ai-select" && (
        <StepAiSelect
          user={user}
          onNext={() => goNext("ai-select")}
          onBack={() => goBack("ai-select")}
        />
      )}
      {step === "first-site" && (
        <StepFirstSite
          onBack={() => goBack("first-site")}
          onDone={() => saveWizardStep("done")}
        />
      )}
    </main>
  );
}
