/**
 * Base64のdata URL画像(PDFから抽出した画像)を、静的ビルド時に書き出したファイルのURLに置き換える。
 * ページやRSCペイロードに画像本体を埋め込むと転送量が膨らむため、公開サイトでは必ずファイル参照にする。
 * ファイルの書き出しは scripts/export-images.ts がビルド前に行う。
 */
export const CAMPAIGN_IMAGE_DIR = "campaign-images";

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function parseDataUrl(dataUrl: string): { ext: string; base64: string } | null {
  const m = /^data:([\w/+.-]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!m) return null;
  return { ext: MIME_EXT[m[1].toLowerCase()] ?? "bin", base64: m[2] };
}

export function campaignImagePath(id: string, dataUrl: string): string | null {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  return `/${CAMPAIGN_IMAGE_DIR}/${id}.${parsed.ext}`;
}

/** 静的ビルド時だけ data URL をファイルURLに置き換える(ローカルの管理画面では元の値のまま扱う) */
export function publicImageUrl(id: string, imageUrl: string | null): string | null {
  if (!imageUrl || !imageUrl.startsWith("data:")) return imageUrl;
  if (process.env.STATIC_EXPORT !== "1") return imageUrl;
  return campaignImagePath(id, imageUrl);
}
