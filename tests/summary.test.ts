// lib/summary-client.ts の extractJapaneseSummary のテスト
// （node --test --experimental-strip-types tests/ で実行）

import { test } from "node:test";
import assert from "node:assert/strict";
import { extractJapaneseSummary } from "../lib/summary-client.ts";

test("日本語を含む最初の段落を返す（F-08-2）", () => {
  const body = [
    "## Summary",
    "",
    "トップページの営業時間を19時までに変更しました。",
    "",
    "Some technical details here.",
  ].join("\n");
  assert.equal(
    extractJapaneseSummary(body),
    "トップページの営業時間を19時までに変更しました。"
  );
});

test("null・空文字・日本語なしは null", () => {
  assert.equal(extractJapaneseSummary(null), null);
  assert.equal(extractJapaneseSummary(undefined), null);
  assert.equal(extractJapaneseSummary(""), null);
  assert.equal(extractJapaneseSummary("Only English text.\n\nNo Japanese."), null);
});

test("コードブロック内の日本語は無視される", () => {
  const body = [
    "```html",
    "<p>コード内の日本語</p>",
    "```",
    "",
    "背景色をベージュに変更しました。",
  ].join("\n");
  assert.equal(extractJapaneseSummary(body), "背景色をベージュに変更しました。");
});

test("見出し・箇条書き記号は除去され、段落内の行はスペースで結合される", () => {
  const body = [
    "# 変更内容",
    "- メニューを追加",
    "- 写真を差し替え",
  ].join("\n");
  assert.equal(extractJapaneseSummary(body), "変更内容 メニューを追加 写真を差し替え");
});

test("URLで始まる段落はスキップして次の日本語段落を採用", () => {
  const body = [
    "https://example.pages.dev の確認用リンク",
    "",
    "お問い合わせページを追加しました。",
  ].join("\n");
  assert.equal(extractJapaneseSummary(body), "お問い合わせページを追加しました。");
});

test("200字を超える段落は200字で切り詰めて…を付ける", () => {
  const long = "あ".repeat(250);
  const result = extractJapaneseSummary(long);
  assert.ok(result);
  assert.equal(result.length, 201);
  assert.equal(result, `${"あ".repeat(200)}…`);
  assert.ok(result.endsWith("…"));
});

test("200字ちょうどは切り詰めない", () => {
  const exact = "い".repeat(200);
  assert.equal(extractJapaneseSummary(exact), exact);
});

test("空白のみの段落・空行は無視される", () => {
  const body = "\n\n   \n\nカタカナノミデモヒットスル";
  assert.equal(extractJapaneseSummary(body), "カタカナノミデモヒットスル");
});
