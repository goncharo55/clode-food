// POST /api/reactions/toggle — リアクションの付け外し(旧 app/api/reactions/toggle と同じ挙動)
import { createHmac } from "node:crypto";
import { connect, getCounts, json, newId, type Env, type ReactionType } from "../../_lib/db";

const VALID_TYPES: ReactionType[] = ["want_to_eat", "have_eaten"];
const IP_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

async function verifyTurnstile(env: Env, token: string | undefined, ip: string): Promise<boolean> {
  // 秘密鍵が未設定ならボット判定は行わない(サイト側のキーも未設定でウィジェットが出ない構成)
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) {
    console.error("[reactions] Turnstile token is empty");
    return false;
  }
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip }),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[]; hostname?: string };
    if (data.success !== true) {
      console.error("[reactions] Turnstile rejected", JSON.stringify(data["error-codes"]), data.hostname);
    }
    return data.success === true;
  } catch (e) {
    console.error("[reactions] Turnstile request failed", e);
    return false;
  }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  let body: {
    campaignId?: string;
    reactionType?: string;
    clientToken?: string;
    turnstileToken?: string;
    turnstileError?: string;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const { campaignId, reactionType, clientToken, turnstileToken } = body;
  if (
    !campaignId ||
    !reactionType ||
    !VALID_TYPES.includes(reactionType as ReactionType) ||
    !clientToken ||
    typeof clientToken !== "string" ||
    clientToken.length > 200
  ) {
    return json({ error: "invalid request" }, 400);
  }
  const type = reactionType as ReactionType;

  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (body.turnstileError) console.error("[reactions] client-side Turnstile error:", String(body.turnstileError).slice(0, 100));
  if (!(await verifyTurnstile(env, turnstileToken, ip))) {
    return json({ error: "bot verification failed" }, 403);
  }
  if (!env.IP_HASH_SECRET) return json({ error: "server misconfigured" }, 500);
  const ipHash = createHmac("sha256", env.IP_HASH_SECRET).update(ip).digest("hex");

  const sql = connect(env);
  try {
    const existing = await sql<{ id: string }[]>`
      select "id" from "CampaignReactionVote"
      where "campaignId" = ${campaignId} and "reactionType" = ${type}::"ReactionType" and "clientToken" = ${clientToken}
    `;

    if (existing.length > 0) {
      // 取り消し: 同じ人による再押下なのでIPレート制限の対象外
      await sql.begin(async (tx) => {
        await tx`delete from "CampaignReactionVote" where "id" = ${existing[0].id}`;
        await tx`
          insert into "CampaignReactionCount" ("campaignId", "reactionType", "count", "updatedAt")
          values (${campaignId}, ${type}::"ReactionType", 0, now())
          on conflict ("campaignId", "reactionType")
          do update set "count" = "CampaignReactionCount"."count" - 1, "updatedAt" = now()
        `;
      });
      return json({ active: false, counts: await getCounts(sql, campaignId) });
    }

    // 新規投票: 同じIPから別のclientTokenで直近にこのメニューへ投票済みなら拒否
    const since = new Date(Date.now() - IP_RATE_LIMIT_WINDOW_MS);
    const recent = await sql`
      select 1 from "CampaignReactionVote"
      where "campaignId" = ${campaignId} and "reactionType" = ${type}::"ReactionType"
        and "ipHash" = ${ipHash} and "clientToken" <> ${clientToken} and "createdAt" >= ${since}
      limit 1
    `;
    if (recent.length > 0) return json({ error: "rate_limited" }, 429);

    try {
      await sql.begin(async (tx) => {
        await tx`
          insert into "CampaignReactionVote" ("id", "campaignId", "reactionType", "clientToken", "ipHash", "createdAt")
          values (${newId()}, ${campaignId}, ${type}::"ReactionType", ${clientToken}, ${ipHash}, now())
        `;
        await tx`
          insert into "CampaignReactionCount" ("campaignId", "reactionType", "count", "updatedAt")
          values (${campaignId}, ${type}::"ReactionType", 1, now())
          on conflict ("campaignId", "reactionType")
          do update set "count" = "CampaignReactionCount"."count" + 1, "updatedAt" = now()
        `;
      });
    } catch (e) {
      // ユニーク制約違反(同時押しによる競合) = 既に存在する扱いとして無視。それ以外の失敗はログに残す
      console.error("[reactions] vote insert failed", e);
    }
    return json({ active: true, counts: await getCounts(sql, campaignId) });
  } finally {
    waitUntil(sql.end());
  }
};
