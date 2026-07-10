// 用語の翻訳方針（要件 §6）— UI表記はすべてここから参照する。
// Git/GitHub用語をUIに直接書かないこと。

export const TERMS = {
  site: "サイト",
  createSite: "サイトを新しく作る",
  proposal: "届いた変更",
  proposalAlt: "変更の提案",
  merge: "反映して公開する",
  close: "取り下げる",
  revert: "前のバージョンに戻す",
  preview: "お試しページ",
  production: "公開中のサイト",
  fixTab: "直してもらう",
  proposalsTab: "届いた変更",
  statusTab: "公開状況",
  deployStatus: {
    published: "公開中",
    updating: "更新中",
    error: "エラー",
    unknown: "確認中",
  },
} as const;
