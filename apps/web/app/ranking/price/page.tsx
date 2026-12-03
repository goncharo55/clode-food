import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SITE_NAME } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "期間限定メニュー 価格ランキング",
  description: `${SITE_NAME}に掲載した期間限定メニュー・商品の価格を、高い順・安い順にランキング化。`,
};

type PriceEntry = {
  campaignId: string;
  chainName: string;
  productName: string;
  price: number;
};

async function getPriceExtremes(limit: number): Promise<{ highest: PriceEntry[]; lowest: PriceEntry[] }> {
  const campaigns = await prisma.campaign.findMany({
    where: { status: { in: ["published", "archived"] } },
    select: { id: true, targetProducts: true, chain: { select: { name: true } } },
  });

  const entries: PriceEntry[] = [];
  for (const c of campaigns) {
    const products = Array.isArray(c.targetProducts) ? (c.targetProducts as { name?: string; price?: number }[]) : [];
    for (const p of products) {
      if (typeof p.price === "number" && p.price > 0 && p.name) {
        entries.push({ campaignId: c.id, chainName: c.chain.name, productName: p.name, price: p.price });
      }
    }
  }

  const highest = [...entries].sort((a, b) => b.price - a.price).slice(0, limit);
  const lowest = [...entries].sort((a, b) => a.price - b.price).slice(0, limit);
  return { highest, lowest };
}

function PriceList({ entries }: { entries: PriceEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-gray-500">集計できるデータがまだありません。</p>;
  }
  return (
    <ol className="space-y-3">
      {entries.map((entry, i) => (
        <li key={`${entry.campaignId}-${entry.productName}`}>
          <Link
            href={`/campaigns/${entry.campaignId}`}
            className="flex items-center justify-between gap-3 rounded-lg border border-orange-100 px-4 py-3 hover:bg-orange-50"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="w-7 shrink-0 text-right text-base font-bold text-orange-500">{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-gray-900">{entry.productName}</span>
                <span className="block text-xs text-gray-400">{entry.chainName}</span>
              </span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-orange-600">
              {entry.price.toLocaleString()}円
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export default async function PriceRankingPage() {
  const { highest, lowest } = await getPriceExtremes(15);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900">期間限定メニュー 価格ランキング</h1>
      <p className="mt-2 text-sm text-gray-500">
        {SITE_NAME}に掲載した期間限定メニュー・商品の価格を、高い順・安い順に並べました。
      </p>

      <section className="mt-8">
        <h2 className="text-lg font-bold">💰 いちばん高いランキング</h2>
        <div className="mt-3">
          <PriceList entries={highest} />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold">🪙 いちばん安いランキング</h2>
        <div className="mt-3">
          <PriceList entries={lowest} />
        </div>
      </section>
    </div>
  );
}
