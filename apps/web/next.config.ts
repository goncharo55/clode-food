import type { NextConfig } from "next";

// 本番は静的サイト(output: 'export')として Cloudflare Pages に置く。
// STATIC_EXPORT=1 のときだけ静的書き出しにし、ローカルの next dev(管理画面用)は通常モードのまま動かす。
// /index → / のリダイレクトは本番では public/_redirects で行う。
const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = isStaticExport
  ? {
      output: "export",
      // DB(Supabase の接続プーラー)への同時接続が多すぎるとビルドが失敗するので並列数を絞る
      experimental: { cpus: 4 },
    }
  : {
      async redirects() {
        return [{ source: "/index", destination: "/", permanent: true }];
      },
    };

export default nextConfig;
