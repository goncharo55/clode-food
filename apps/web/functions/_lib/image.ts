import type { Env } from "./db";

const DATA_URL_PATTERN = /^data:(image\/\w+);base64,([\s\S]+)$/;

/**
 * スクレイパーがPDFから抽出した画像はBase64のdata:URLで届く。そのままDBに保存すると
 * 行が肥大化し、ビルド時の読み込み量も増えるため、R2にアップロードして軽量なURL参照に
 * 変換してから保存する。data:URL以外(既に変換済み等)はそのまま返す。
 */
export async function resolveStoredImageUrl(env: Env, imageUrl: string | undefined): Promise<string | undefined> {
  if (!imageUrl) return imageUrl;

  const match = DATA_URL_PATTERN.exec(imageUrl);
  if (!match) return imageUrl;

  const [, contentType, base64Data] = match;
  const extension = contentType.split("/")[1] || "jpg";
  const bytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

  const key = `campaign-images/${crypto.randomUUID()}.${extension}`;
  await env.CAMPAIGN_IMAGES.put(key, bytes, { httpMetadata: { contentType } });

  return `${env.CAMPAIGN_IMAGES_PUBLIC_URL}/${key}`;
}
