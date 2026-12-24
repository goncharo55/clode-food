import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveStoredImageUrl } from "@/lib/campaignImage";

/**
 * 一度限りの移行用エンドポイント。既にDBにBase64 data:URLとして保存済みの
 * imageUrlをVercel Blobにアップロードし直し、軽量なURL参照に置き換える。
 * 移行完了後はこのルート自体を削除する。
 */
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-migration-secret");
  if (!process.env.MIGRATION_SECRET || secret !== process.env.MIGRATION_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const targets = await prisma.campaign.findMany({
    where: { imageUrl: { startsWith: "data:" } },
    select: { id: true, imageUrl: true },
  });

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const campaign of targets) {
    try {
      const newUrl = await resolveStoredImageUrl(campaign.imageUrl ?? undefined);
      await prisma.campaign.update({ where: { id: campaign.id }, data: { imageUrl: newUrl } });
      results.push({ id: campaign.id, ok: true });
    } catch (e) {
      results.push({ id: campaign.id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }

  return NextResponse.json({ total: targets.length, results });
}
