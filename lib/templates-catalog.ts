// サイトテンプレートのカタログ（F-03-1）。3種の静的サイトテンプレート。
// 実体は TEMPLATE_REPO_OWNER 配下のテンプレートリポジトリ（generate from template で複製）。

import type { SiteTemplate } from "./types";

export const TEMPLATES: SiteTemplate[] = [
  {
    id: "store",
    name: "お店のサイト",
    description:
      "営業時間・メニュー・アクセスを載せられる、飲食店や小売店向けの1ページサイトです。",
    previewImage: "/template-previews/store.svg",
  },
  {
    id: "portfolio",
    name: "ポートフォリオ",
    description:
      "作品やプロフィールを見せるための、クリエイター・個人事業主向けサイトです。",
    previewImage: "/template-previews/portfolio.svg",
  },
  {
    id: "blog",
    name: "ブログ風1ページ",
    description: "お知らせや日記を書き足していける、シンプルな1ページ構成のサイトです。",
    previewImage: "/template-previews/blog.svg",
  },
];

/** テンプレートID → テンプレートリポジトリ名（generate from template の元） */
export const TEMPLATE_REPOS: Record<string, string> = {
  store: "jibun-site-template-store",
  portfolio: "jibun-site-template-portfolio",
  blog: "jibun-site-template-blog",
};

export function getTemplateById(id: string): SiteTemplate | null {
  return TEMPLATES.find((t) => t.id === id) ?? null;
}
