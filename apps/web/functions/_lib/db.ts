// Cloudflare Pages Functions(本番の /api/*)から Supabase(Postgres)に繋ぐための共通部品。
// Workers では接続を使い回せないので、リクエストごとに接続して最後に閉じる。
import postgres from "postgres";

export type Env = {
  DATABASE_URL: string;
  INGEST_SECRET?: string;
  IP_HASH_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  CAMPAIGN_IMAGES: R2Bucket;
  CAMPAIGN_IMAGES_PUBLIC_URL: string;
};

export function connect(env: Env) {
  // Supabase の接続プーラー(transaction モード)ではプリペアドステートメントが使えない
  // Prisma 用の指定(pgbouncer / connection_limit)はサーバーに送られるとエラーになるので外す
  const url = new URL(env.DATABASE_URL);
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("connection_limit");
  return postgres(url.toString(), { prepare: false, max: 1, fetch_types: false });
}

export type Sql = ReturnType<typeof connect>;

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** Prisma の cuid と同じく推測されにくい文字列ID */
export function newId(): string {
  return "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
}

export type ReactionType = "want_to_eat" | "have_eaten";
export type ReactionCounts = { want_to_eat: number; have_eaten: number };

export async function getCounts(sql: Sql, campaignId: string): Promise<ReactionCounts> {
  const rows = await sql<{ reactionType: ReactionType; count: number }[]>`
    select "reactionType", "count" from "CampaignReactionCount" where "campaignId" = ${campaignId}
  `;
  const counts: ReactionCounts = { want_to_eat: 0, have_eaten: 0 };
  for (const r of rows) counts[r.reactionType] = Number(r.count);
  return counts;
}
