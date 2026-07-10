import type { NextConfig } from "next";

// v0.2: DBレス・サーバーレス方針のため静的エクスポート。
// ホスティング（Cloudflare Pages想定)のCSPは public/_headers で配布する。
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
