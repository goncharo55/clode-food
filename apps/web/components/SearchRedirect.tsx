"use client";

import { useEffect, useState, type ReactNode } from "react";

export type SearchTarget = { slug: string; names: string[] };

/**
 * 検索ページをブラウザ側で動かすための部品(静的サイトのためサーバーで ?q= を読めない)。
 * 候補の名前に完全一致→部分一致の順で探し、見つかれば該当ページへ移動する。
 * 見つからなければ「該当なし」の見出しと、サーバー側で描画済みの一覧(children)を表示する。
 */
export default function SearchRedirect({
  targets,
  basePath,
  notFoundSuffix,
  children,
}: {
  targets: SearchTarget[];
  basePath: string;
  notFoundSuffix: string;
  children: ReactNode;
}) {
  const [query, setQuery] = useState<string | null>(null);

  useEffect(() => {
    const q = (new URLSearchParams(window.location.search).get("q") ?? "").trim();
    if (q) {
      const hit =
        targets.find((t) => t.names.some((n) => n === q)) ??
        targets.find((t) => t.names.some((n) => n.includes(q)));
      if (hit) {
        window.location.replace(`${basePath}/${hit.slug}`);
        return;
      }
    }
    setQuery(q);
  }, [targets, basePath]);

  if (query === null) return null;

  return (
    <>
      <h1 className="text-2xl font-bold">「{query}」{notFoundSuffix}</h1>
      {children}
    </>
  );
}
