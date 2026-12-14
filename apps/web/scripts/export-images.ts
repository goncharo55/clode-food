/**
 * 静的ビルドの前に、DBに Base64 で入っている画像を public/campaign-images/ にファイルとして書き出す。
 * ページ側は lib/imageUrl.ts の publicImageUrl() で同じパスを参照する。
 */
import { mkdirSync, writeFileSync, rmSync } from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { CAMPAIGN_IMAGE_DIR, parseDataUrl } from "../lib/imageUrl";

async function main() {
  const prisma = new PrismaClient();
  const dir = path.join(__dirname, "..", "public", CAMPAIGN_IMAGE_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const rows = await prisma.campaign.findMany({
    where: { imageUrl: { startsWith: "data:" }, status: { in: ["published", "archived"] } },
    select: { id: true, imageUrl: true },
  });

  let bytes = 0;
  for (const row of rows) {
    const parsed = parseDataUrl(row.imageUrl!);
    if (!parsed) continue;
    const buf = Buffer.from(parsed.base64, "base64");
    bytes += buf.length;
    writeFileSync(path.join(dir, `${row.id}.${parsed.ext}`), buf);
  }
  console.log(`export-images: ${rows.length} files, ${(bytes / 1024).toFixed(0)} KiB`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
