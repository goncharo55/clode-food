// 古い投票記録のIPハッシュを消す(旧 Vercel Cron /api/cron/anonymize-ip の置き換え)。
// GitHub Actions(.github/workflows/anonymize-ip.yml)から毎日実行する。
import { anonymizeOldIpHashes } from "../lib/reactions";
import { prisma } from "../lib/prisma";

anonymizeOldIpHashes()
  .then((count) => console.log(`anonymized: ${count}`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
