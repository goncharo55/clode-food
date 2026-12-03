import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDateJa } from "@/lib/dates";
import { SITE_NAME } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "販売期間が長い期間限定メニュー ランキング",
  description: `${SITE_NAME}に掲載した期間限定メニューを、販売期間が長い順にランキング化。もはや定番メニューと言えそうな「期間限定」も。`,
};

type Entry = {
  id: string;
  title: string;
  chainName: string;
  startDate: Date;
  endDate: Date;
  days: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// クーポン・ポイント施策・会員アプリ企画など「商品・メニュー」ではないキャンペーンはランキングの趣旨と合わないため除外する
const NON_MENU_KEYWORDS = [
  "クーポン",
  "ポイント",
  "プリカ",
  "チャージ",
  "ギフトカード",
  "アプリ",
  "リニューアル",
  "リワード",
  "フォロー",
  "リポスト",
  "ごっこランド",
  "ファンブック",
];

function isMenuLikeCampaign(title: string): boolean {
  return !NON_MENU_KEYWORDS.some((kw) => title.includes(kw));
}

async function getLongestCampaigns(limit: number): Promise<Entry[]> {
  const campaigns = await prisma.campaign.findMany({
    where: { status: { in: ["published", "archived"] }, endDate: { not: null } },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      chain: { select: { name: true } },
    },
  });

  return campaigns
    .filter((c) => isMenuLikeCampaign(c.title))
    .map((c) => ({
      id: c.id,
      title: c.title,
      chainName: c.chain.name,
      startDate: c.startDate,
      endDate: c.endDate as Date,
      days: Math.round((c.endDate!.getTime() - c.startDate.getTime()) / DAY_MS),
    }))
    .filter((c) => c.days > 0)
    .sort((a, b) => b.days - a.days)
    .slice(0, limit);
}

export default async function LongestCampaignsPage() {
  const entries = await getLongestCampaigns(30);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900">販売期間が長い期間限定メニュー ランキング</h1>
      <p className="mt-2 text-sm text-gray-500">
        {SITE_NAME}に掲載した期間限定メニューを、販売期間が長い順に並べました。「期間限定」と言いつつ、もはや定番メニューに近いものもあります。
      </p>

      {entries.length === 0 ? (
        <p className="mt-8 text-sm text-gray-500">集計できるデータがまだありません。</p>
      ) : (
        <ol className="mt-8 space-y-3">
          {entries.map((entry, i) => (
            <li key={entry.id}>
              <Link
                href={`/campaigns/${entry.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-orange-100 px-4 py-3 hover:bg-orange-50"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-7 shrink-0 text-right text-base font-bold text-orange-500">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{entry.title}</span>
                    <span className="block text-xs text-gray-400">
                      {entry.chainName}・{formatDateJa(entry.startDate)} 〜 {formatDateJa(entry.endDate)}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-orange-600">{entry.days}日間</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
