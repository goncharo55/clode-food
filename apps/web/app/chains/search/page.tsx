import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { resolveChainByNameQuery, getAllChains } from "@/lib/queries";
import { chainEmoji } from "@/lib/chainVisuals";
import ChainSearchForm from "@/components/ChainSearchForm";

export const metadata: Metadata = {
  title: "店名・チェーン名検索",
  robots: { index: false },
};

export default async function ChainSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const q = (await searchParams).q ?? "";
  const chain = await resolveChainByNameQuery(q);

  if (chain) {
    redirect(`/chains/${chain.slug}`);
  }

  const chains = await getAllChains();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">「{q}」に該当するチェーンが見つかりませんでした</h1>
      <p className="mt-2 text-gray-600">
        現在対応しているチェーンのみ検索できます。下記から選ぶか、別のキーワードで検索してください。
      </p>

      <div className="mt-6">
        <ChainSearchForm />
      </div>

      <h2 className="mt-10 text-lg font-bold">対応チェーン一覧</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {chains.map((c) => (
          <Link
            key={c.id}
            href={`/chains/${c.slug}`}
            className="flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-100"
          >
            <span>{chainEmoji(c.slug)}</span>
            {c.name}
          </Link>
        ))}
      </div>
    </div>
  );
}
