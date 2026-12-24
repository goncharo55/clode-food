// /api/ingest — スクレイパー(GitHub Actions)からの取り込み口(旧 app/api/ingest と同じ挙動)
import { connect, json, newId, type Env } from "../_lib/db";
import { resolveStoredImageUrl } from "../_lib/image";

type IngestPayload = {
  chainSlug: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string | null;
  targetProducts: { name: string; price?: number }[];
  imageUrl?: string;
  sourceUrl: string;
  extractionMetadata?: Record<string, unknown>;
};

// 抽出結果のconfidenceがこの値以上なら人手レビューを経ずに即公開する
const AUTO_PUBLISH_CONFIDENCE_THRESHOLD = 0.7;

function authorized(request: Request, env: Env): boolean {
  const secret = request.headers.get("x-ingest-secret");
  return Boolean(env.INGEST_SECRET) && secret === env.INGEST_SECRET;
}

/** 指定したsourceUrlが取り込み済みかを返す(スクレイパーが課金処理の前に確認する) */
export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
  const sourceUrl = new URL(request.url).searchParams.get("sourceUrl");
  if (!sourceUrl) return json({ error: "sourceUrl is required" }, 400);

  const sql = connect(env);
  try {
    const rows = await sql<{ id: string; status: string }[]>`
      select "id", "status" from "Campaign" where "sourceUrl" = ${sourceUrl} limit 1
    `;
    return json({ exists: rows.length > 0, id: rows[0]?.id, status: rows[0]?.status });
  } finally {
    waitUntil(sql.end());
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);

  let payload: IngestPayload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  if (!payload.chainSlug || !payload.title || !payload.startDate || !payload.sourceUrl) {
    return json({ error: "chainSlug, title, startDate, sourceUrl are required" }, 400);
  }

  const startDate = new Date(payload.startDate);
  if (Number.isNaN(startDate.getTime())) return json({ error: `invalid startDate: ${payload.startDate}` }, 400);
  const endDate = payload.endDate ? new Date(payload.endDate) : null;
  if (endDate && Number.isNaN(endDate.getTime())) return json({ error: `invalid endDate: ${payload.endDate}` }, 400);

  const confidence = payload.extractionMetadata?.confidence;
  const status =
    typeof confidence === "number" && confidence >= AUTO_PUBLISH_CONFIDENCE_THRESHOLD ? "published" : "pending_review";

  const sql = connect(env);
  try {
    const chains = await sql<{ id: string }[]>`select "id" from "Chain" where "slug" = ${payload.chainSlug}`;
    if (chains.length === 0) return json({ error: `unknown chainSlug: ${payload.chainSlug}` }, 404);

    const existing = await sql<{ id: string; status: string }[]>`
      select "id", "status" from "Campaign" where "sourceUrl" = ${payload.sourceUrl} limit 1
    `;
    if (existing.length > 0) return json({ id: existing[0].id, created: false, status: existing[0].status });

    const id = newId();
    const imageUrl = await resolveStoredImageUrl(env, payload.imageUrl);
    try {
      await sql`
        insert into "Campaign" (
          "id", "chainId", "title", "description", "startDate", "endDate", "targetProducts",
          "imageUrl", "sourceUrl", "status", "extractionMetadata", "createdAt", "updatedAt"
        ) values (
          ${id}, ${chains[0].id}, ${payload.title}, ${payload.description ?? null}, ${startDate}, ${endDate},
          ${sql.json((payload.targetProducts ?? []) as never)}, ${imageUrl ?? null}, ${payload.sourceUrl},
          ${status}::"CampaignStatus",
          ${payload.extractionMetadata ? sql.json(payload.extractionMetadata as never) : null},
          now(), now()
        )
      `;
    } catch (e) {
      console.error("ingest: failed to create campaign", e);
      return json({ error: "failed to create campaign" }, 500);
    }
    return json({ id, created: true, status });
  } finally {
    waitUntil(sql.end());
  }
};
