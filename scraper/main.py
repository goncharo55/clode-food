"""
スクレイパーのエントリポイント（複数チェーン対応）。

流れ: 新商品情報一覧を取得 → 候補ページを絞り込み → 各詳細ページを取得
      → Claudeで構造化抽出 → pending_reviewとして取り込みAPIへ送信

実行方法:
    cd scraper
    pip install -r requirements.txt
    playwright install chromium   # マクドナルド等JS描画サイトの取得に必要
    cp .env.example .env  # ANTHROPIC_API_KEY等を設定
    python main.py [取得件数(デフォルト3)] [チェーンslug(省略時は全チェーン)]

事前にapps/web側でアプリを起動し、INGEST_SECRETを一致させておくこと。
"""

import re
import sys

# Windows既定のコンソールエンコーディング(cp932)では日本語のprintでエラーになるため矯正する
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv

load_dotenv()

from extract.claude_extract import extract_campaign_fields
from fetch import (
    cocoichi,
    dennys,
    doutor,
    familymart,
    gusto,
    ichiran,
    jonathans,
    kappasushi,
    kfc,
    komeda,
    lawson,
    lotteria,
    marugame_seimen,
    matsuya,
    mcdonalds,
    ministop,
    misterdonut,
    ootoya,
    royalhost,
    seveneleven,
    starbucks,
    sukiya,
    sushiro,
    tenya,
    tullys,
    yayoiken,
    yoshinoya,
)
from load.ingest import check_exists, submit_pending_campaign

# 対応チェーン一覧。fetchモジュールは fetch_new_product_links / fetch_detail を実装すること
CHAINS = {
    "mister-donut": misterdonut,
    "mcdonalds": mcdonalds,
    "starbucks-japan": starbucks,
    "yoshinoya": yoshinoya,
    "cocoichi": cocoichi,
    "sukiya": sukiya,
    "sushiro": sushiro,
    "kfc-japan": kfc,
    "komeda": komeda,
    "kappa-sushi": kappasushi,
    "lotteria": lotteria,
    "royal-host": royalhost,
    "doutor": doutor,
    "tullys": tullys,
    "ootoya": ootoya,
    "yayoiken": yayoiken,
    "seven-eleven": seveneleven,
    "familymart": familymart,
    "lawson": lawson,
    "matsuya": matsuya,
    "dennys": dennys,
    "tenya": tenya,
    "ichiran": ichiran,
    "marugame-seimen": marugame_seimen,
    "ministop": ministop,
    "gusto": gusto,
    "jonathans": jonathans,
}

# コンビニの「週替わり新商品まとめ」はコード側(fetch_detail)で機械的に商品一覧を
# 組み立てた確定情報で、Claudeが判断しているのは「本当にキャンペーン情報か」という
# 曖昧さではなく単なる整形のみ。そのためこの3チェーンに限り、Claudeの confidence が
# null/低くても常に高信頼として扱い、毎週の手動レビューを不要にする
# (他チェーンの単一記事抽出とは性質が異なるための意図的な特例)
ALWAYS_TRUSTED_CHAINS = {"seven-eleven", "familymart", "lawson"}

# Claudeが日付を特定できない際に "<UNKNOWN>" 等のプレースホルダーを返すことがあるため、
# YYYY-MM-DD形式かどうかを検証してから送信する
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def valid_date_or_none(value: str | None) -> str | None:
    return value if value and DATE_RE.match(value) else None


def run_for_chain(chain_slug: str, module, limit: int) -> None:
    print(f"[fetch] {chain_slug} の新商品情報一覧を取得中...")
    try:
        items = module.fetch_new_product_links(limit=limit)
    except Exception as e:  # noqa: BLE001 - 1チェーンの失敗で全体を止めない
        print(f"  一覧取得失敗、スキップ: {e}")
        return
    print(f"[fetch] {len(items)}件の候補ページを検出")

    for item in items:
        url = item["url"]
        print(f"\n[check] 既存データ確認: {url}")
        try:
            if check_exists(url):
                print("  既に取り込み済みのためスキップ(Claude抽出は呼び出さない)")
                continue
        except Exception as e:  # noqa: BLE001 - 確認に失敗しても通常どおり処理を続ける
            print(f"  既存確認に失敗、通常どおり処理を続行: {e}")

        print(f"[fetch] 詳細ページ取得: {url}")
        try:
            detail = module.fetch_detail(url)
        except Exception as e:  # noqa: BLE001
            print(f"  取得失敗、スキップ: {e}")
            continue
        raw_text = detail["text"]
        fetched_image_url = detail.get("image_url")

        print("[extract] Claudeで構造化抽出中...")
        try:
            extracted = extract_campaign_fields(
                raw_text=raw_text,
                source_url=url,
                list_title=item.get("list_title"),
                url_date=item.get("url_date"),
            )
        except Exception as e:  # noqa: BLE001
            print(f"  抽出失敗、スキップ: {e}")
            continue

        if not extracted.get("is_relevant", True):
            print("  期間限定メニュー・キャンペーンではないと判定されたためスキップ")
            continue

        if not extracted.get("has_food_item", True):
            print("  グッズ単体・クーポン等で食品・飲料メニューが無いと判定されたためスキップ")
            continue

        start_date = valid_date_or_none(extracted.get("start_date")) or valid_date_or_none(
            item.get("url_date")
        )
        end_date = valid_date_or_none(extracted.get("end_date"))

        confidence = extracted.get("confidence")
        if chain_slug in ALWAYS_TRUSTED_CHAINS:
            confidence = 1.0

        payload = {
            "chainSlug": chain_slug,
            "title": extracted.get("title"),
            "description": extracted.get("description"),
            "startDate": start_date,
            "endDate": end_date,
            "targetProducts": extracted.get("target_products", []),
            # HTMLから直接抽出したog:image等を優先する(Claudeはプレーンテキストしか見ておらず
            # 実在する画像URLを知りようがないため、Claude側の推測はフォールバックに留める)
            "imageUrl": fetched_image_url or extracted.get("image_url"),
            "sourceUrl": url,
            "extractionMetadata": {
                "extractedBy": "claude",
                "confidence": confidence,
                "notes": extracted.get("notes"),
                "listTitle": item.get("list_title"),
            },
        }

        if not payload["startDate"]:
            print("  開始日を特定できずスキップ")
            continue

        print("[load] 取り込みAPIへ送信中...")
        try:
            result = submit_pending_campaign(payload)
        except Exception as e:  # noqa: BLE001
            print(f"  送信失敗: {e}")
            continue

        if result.get("created"):
            print(f"  -> 新規登録({result.get('status', '?')}): id={result.get('id')}")
        else:
            print(f"  -> 既存データ({result.get('status', '?')})のためスキップ: id={result.get('id')}")


def run(limit: int = 3, only_chain: str | None = None) -> None:
    targets = {only_chain: CHAINS[only_chain]} if only_chain else CHAINS
    for chain_slug, module in targets.items():
        run_for_chain(chain_slug, module, limit)
        print()


if __name__ == "__main__":
    limit_arg = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    chain_arg = sys.argv[2] if len(sys.argv) > 2 else None
    if chain_arg and chain_arg not in CHAINS:
        print(f"未対応のチェーンです: {chain_arg} (対応: {', '.join(CHAINS)})")
        sys.exit(1)
    run(limit=limit_arg, only_chain=chain_arg)
