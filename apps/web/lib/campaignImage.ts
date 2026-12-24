import { put } from "@vercel/blob";
import { randomUUID } from "crypto";

const DATA_URL_PATTERN = /^data:(image\/\w+);base64,(.+)$/;

/**
 * スクレイパーはPDFから抽出した画像をBase64のdata:URLとして送ってくる。
 * そのままDBに保存するとページのHTML自体が肥大化し、Vercelの転送量
 * (Fast Origin Transfer)を直接押し上げてしまうため、Vercel Blobにアップロードして
 * 軽量なURL参照に変換してから保存する。data:URL以外(既存の外部URL等)はそのまま返す。
 */
export async function resolveStoredImageUrl(imageUrl: string | undefined): Promise<string | undefined> {
  if (!imageUrl) return imageUrl;

  const match = DATA_URL_PATTERN.exec(imageUrl);
  if (!match) return imageUrl;

  const [, mimeType, base64Data] = match;
  const extension = mimeType.split("/")[1] || "jpg";
  const buffer = Buffer.from(base64Data, "base64");

  const blob = await put(`campaign-images/${randomUUID()}.${extension}`, buffer, {
    access: "public",
    contentType: mimeType,
  });

  return blob.url;
}
