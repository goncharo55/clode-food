import Link from "next/link";
import type { Metadata } from "next";
import { getAllAreas } from "@/lib/queries";
import { prisma } from "@/lib/prisma";
import StationSearchForm from "@/components/StationSearchForm";
import SearchRedirect from "@/components/SearchRedirect";

export const metadata: Metadata = {
  title: "駅名・エリア検索",
  robots: { index: false },
};

export default async function AreaSearchPage() {
  const [areas, aliases] = await Promise.all([
    getAllAreas(),
    prisma.stationAlias.findMany({ select: { stationName: true, areaId: true } }),
  ]);

  // 検索順は従来どおり「駅名の完全一致 → エリア名の完全一致 → 駅名の部分一致 → エリア名の部分一致」
  const slugById = new Map(areas.map((a) => [a.id, a.slug]));
  const targets = [
    ...aliases.map((s) => ({ slug: slugById.get(s.areaId) ?? "", names: [s.stationName] })),
    ...areas.map((a) => ({ slug: a.slug, names: [a.name] })),
  ].filter((t) => t.slug);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <SearchRedirect
        targets={targets}
        basePath="/areas"
        notFoundSuffix="に該当するエリアが見つかりませんでした"
      >
        <p className="mt-2 text-gray-600">
          現在対応しているのは主要駅・エリアのみです。下記から選ぶか、別のキーワードで検索してください。
        </p>

        <div className="mt-6">
          <StationSearchForm />
        </div>

        <h2 className="mt-10 text-lg font-bold">対応エリア一覧</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {areas.map((a) => (
            <Link
              key={a.id}
              href={`/areas/${a.slug}`}
              className="rounded-full bg-orange-50 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-100"
            >
              {a.name}
            </Link>
          ))}
        </div>
      </SearchRedirect>
    </div>
  );
}
