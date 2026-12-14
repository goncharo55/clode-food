// GET /api/reactions/:campaignId — 「食べたい」「食べたよ」の件数を返す
import { connect, getCounts, json, type Env } from "../../_lib/db";

export const onRequestGet: PagesFunction<Env> = async ({ params, env, waitUntil }) => {
  const campaignId = String(params.campaignId);
  if (campaignId === "toggle" || campaignId === "ranking") return json({ error: "not found" }, 404);
  const sql = connect(env);
  try {
    return json(await getCounts(sql, campaignId));
  } finally {
    waitUntil(sql.end());
  }
};
