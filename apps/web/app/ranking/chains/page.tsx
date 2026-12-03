import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SITE_NAME } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "チェーン別 期間限定メニュー掲載数ランキング",
  description: `${SITE_NAME}に掲載している期間限定メニュー・キャンペーンの件数を、チェーンごとにランキング化。`,
};

type ChainEntry = {
  slug: string;
  name: string;
  count: number;
};

async function getChainCounts(): Promise<ChainEntry[]> {
  const chains = await prisma.chain.findMany({
    select: {
      slug: true,
      name: true,
      _count: { select: { campaigns: { where: { status: { in: ["published", "archived"] } } } } },
    },
  });

  return chains
    .map((c) => ({ slug: c.slug, name: c.name, count: c._count.campaigns }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

export default async function ChainRankingPage() {
  const entries = await getChainCounts();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900">チェーン別 期間限定メニュー掲載数ランキング</h1>
      <p className="mt-2 text-sm text-gray-500">
        {SITE_NAME}に掲載している期間限定メニュー・キャンペーンの件数を、チェーンごとに集計しました。
      </p>

      {entries.length === 0 ? (
        <p className="mt-8 text-sm text-gray-500">集計できるデータがまだありません。</p>
      ) : (
        <ol className="mt-8 space-y-3">
          {entries.map((entry, i) => (
            <li key={entry.slug}>
              <Link
                href={`/chains/${entry.slug}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-orange-100 px-4 py-3 hover:bg-orange-50"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-7 shrink-0 text-right text-base font-bold text-orange-500">{i + 1}</span>
                  <span className="truncate font-medium text-gray-900">{entry.name}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-orange-600">{entry.count}件</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
