"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "./api";

export default function Header() {
  const router = useRouter();

  async function handleLogout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ログアウト失敗時もトップへ戻す
    }
    router.push("/");
  }

  return (
    <header
      style={{
        background: "var(--surface)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div
        className="container"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 14,
          paddingBottom: 14,
        }}
      >
        <Link
          href="/dashboard"
          style={{
            fontWeight: 700,
            fontSize: 18,
            color: "var(--text)",
            textDecoration: "none",
          }}
        >
          じぶんサイト
        </Link>
        <nav style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Link
            href="/dashboard"
            style={{ color: "var(--text)", textDecoration: "none", fontSize: 15 }}
          >
            サイト一覧
          </Link>
          <Link
            href="/settings"
            style={{ color: "var(--text)", textDecoration: "none", fontSize: 15 }}
          >
            設定
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 14px", fontSize: 14 }}
            onClick={handleLogout}
          >
            ログアウト
          </button>
        </nav>
      </div>
    </header>
  );
}
