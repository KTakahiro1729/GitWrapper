import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "じぶんサイト",
  description:
    "AIに頼んで、自分のWebサイトを作って公開できるサービス。追加のAI課金ゼロ・ホスティング無料。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
