import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDateJa } from "@/lib/dates";
import { SITE_NAME } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "コラボ企画 掲載数ランキング",
  description: `${SITE_NAME}に掲載したアニメ・キャラクターなどとのコラボキャンペーンの件数を、チェーンごとにランキング化。`,
};

// タイトルに「×」や「コラボ」を含むものをコラボ企画とみなす（全角/半角の×どちらも対象）
const COLLAB_PATTERN = /×|コラボ/;

type ChainEntry = { name: string; count: number };
type CollabCampaign = { id: string; title: string; chainName: string; startDate: Date };

async function getCollabData(): Promise<{ byChain: ChainEntry[]; recent: CollabCampaign[] }> {
  const campaigns = await prisma.campaign.findMany({
    where: { status: { in: ["published", "archived"] } },
    select: { id: true, title: true, startDate: true, chain: { select: { name: true } } },
  });

  const collabCampaigns = campaigns.filter((c) => COLLAB_PATTERN.test(c.title));

  const countByChain = new Map<string, number>();
  for (const c of collabCampaigns) {
    countByChain.set(c.chain.name, (countByChain.get(c.chain.name) ?? 0) + 1);
  }
  const byChain = Array.from(countByChain.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const recent = collabCampaigns
    .sort((a, b) => b.startDate.getTime() - a.startDate.getTime())
    .slice(0, 15)
    .map((c) => ({ id: c.id, title: c.title, chainName: c.chain.name, startDate: c.startDate }));

  return { byChain, recent };
}

export default async function CollabRankingPage() {
  const { byChain, recent } = await getCollabData();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900">コラボ企画 掲載数ランキング</h1>
      <p className="mt-2 text-sm text-gray-500">
        {SITE_NAME}に掲載したアニメ・キャラクターなどとのコラボキャンペーンの件数を、チェーンごとに集計しました。
      </p>

      <section className="mt-8">
        <h2 className="text-lg font-bold">🤝 チェーン別コラボ件数</h2>
        {byChain.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">集計できるデータがまだありません。</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {byChain.map((entry, i) => (
              <li
                key={entry.name}
                className="flex items-center justify-between gap-3 rounded-lg border border-orange-100 px-4 py-2.5"
              >
                <span className="flex items-center gap-3">
                  <span className="w-6 shrink-0 text-right text-sm font-bold text-orange-500">{i + 1}</span>
                  <span className="font-medium text-gray-900">{entry.name}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-orange-600">{entry.count}件</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold">🆕 最近のコラボ企画</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">まだありません。</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {recent.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/campaigns/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-orange-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">{c.title}</span>
                    <span className="block text-xs text-gray-400">{c.chainName}</span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-400">{formatDateJa(c.startDate)}〜</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
