// lib/prompt.ts のテスト（node --test --experimental-strip-types tests/ で実行）

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPrompt,
  buildRecoveryPrompt,
  REQUEST_TEMPLATES,
  REQUIRED_CONSTRAINTS,
} from "../lib/prompt.ts";

const REPO = "taro/my-shop-site-ab12";

test("buildPrompt: 必須制約4点を必ず含む（F-04-2）", () => {
  const prompt = buildPrompt({
    repoFullName: REPO,
    request: "トップページの営業時間を19時までに変えてください",
  });
  // ① 対象リポジトリの指定
  assert.ok(prompt.includes(REPO), "対象リポジトリが含まれること");
  // ② PR作成・main直接push禁止 ③ 静的サイト維持・新規依存禁止 ④ PR説明に日本語要約
  for (const constraint of REQUIRED_CONSTRAINTS) {
    assert.ok(prompt.includes(constraint), `制約が含まれること: ${constraint}`);
  }
  assert.ok(prompt.includes("mainブランチへ直接pushしてはいけません"));
  assert.ok(prompt.includes("新しい依存パッケージやビルドツールを導入しない"));
  assert.ok(prompt.includes("平易な日本語"));
});

test("buildPrompt: ユーザーの依頼文がそのまま含まれる（F-04-1）", () => {
  const request = "背景をやさしいベージュ系にしてほしい";
  const prompt = buildPrompt({ repoFullName: REPO, request });
  assert.ok(prompt.includes(request));
});

test("buildPrompt: repoInstruction 指定時はそれが使われる", () => {
  const instruction = `対象リポジトリ: ${REPO}（GitHub連携でこのリポジトリを選択してください）`;
  const prompt = buildPrompt({
    repoFullName: REPO,
    request: "見出しを直して",
    repoInstruction: instruction,
  });
  assert.ok(prompt.includes(instruction));
});

test("REQUEST_TEMPLATES: よくある依頼4種が定義されている（F-04-4）", () => {
  for (const key of ["text-edit", "image-replace", "color-change", "add-page"]) {
    assert.ok(REQUEST_TEMPLATES[key], `テンプレート ${key} が存在すること`);
    assert.ok(REQUEST_TEMPLATES[key].label.length > 0);
    assert.ok(REQUEST_TEMPLATES[key].body.length > 0);
  }
});

test("buildPrompt: templateKey 指定でテンプレートのラベルが添えられる", () => {
  const prompt = buildPrompt({
    repoFullName: REPO,
    request: "ロゴ画像を新しいものに",
    templateKey: "image-replace",
  });
  assert.ok(prompt.includes(REQUEST_TEMPLATES["image-replace"].label));
});

test("buildPrompt: 不明な templateKey は無視される", () => {
  const prompt = buildPrompt({
    repoFullName: REPO,
    request: "文言修正",
    templateKey: "unknown-key",
  });
  assert.ok(prompt.includes("文言修正"));
  assert.ok(!prompt.includes("依頼の種類: undefined"));
});

test("buildRecoveryPrompt: 復旧プロンプトにも制約とリポジトリが含まれる（F-06-4）", () => {
  const context = "公開処理が失敗しました（デプロイエラー）";
  const prompt = buildRecoveryPrompt({ repoFullName: REPO, context });
  assert.ok(prompt.includes(REPO));
  assert.ok(prompt.includes(context));
  for (const constraint of REQUIRED_CONSTRAINTS) {
    assert.ok(prompt.includes(constraint));
  }
  assert.ok(prompt.includes("最小限"));
});
