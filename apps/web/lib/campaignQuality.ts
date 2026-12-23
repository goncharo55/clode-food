// コンビニ各社の「今週の新商品まとめ」のように、個別商品名を抽出できず
// 毎週ほぼ同じ文面の説明文だけが量産されるキャンペーンは、Googleの品質審査で
// 「有用性の低いコンテンツ」と判定されやすい。検索エンジンの評価対象からは
// 外しつつ、サイト上では引き続き表示する(ユーザーにとっては有用なため削除はしない)。
const THIN_STUB_TITLE_PATTERN = /今週の新商品|新商品一覧/;

export function isThinStubCampaign(campaign: { title: string; targetProducts: unknown }): boolean {
  const products = Array.isArray(campaign.targetProducts) ? campaign.targetProducts : [];
  return products.length === 0 && THIN_STUB_TITLE_PATTERN.test(campaign.title);
}
