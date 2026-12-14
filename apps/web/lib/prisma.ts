import { PrismaClient } from "@prisma/client";
import { publicImageUrl } from "./imageUrl";

function createClient() {
  return new PrismaClient().$extends({
    result: {
      campaign: {
        // 静的ビルドでは Base64 画像をファイルURLに差し替える(lib/imageUrl.ts)
        imageUrl: {
          needs: { id: true, imageUrl: true },
          compute(campaign) {
            return publicImageUrl(campaign.id, campaign.imageUrl);
          },
        },
      },
    },
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
