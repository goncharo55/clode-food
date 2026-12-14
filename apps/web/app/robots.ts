import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// 静的サイト(output: export)としてビルド時に書き出す
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/areas/search"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
