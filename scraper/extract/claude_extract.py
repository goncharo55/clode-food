"""Claude (Anthropic API) を使って、ページ本文から期間限定情報を構造化抽出する。

注意: これはClaude Codeのセッション利用とは別に、Anthropic Consoleで発行した
単体のAPIキー(ANTHROPIC_API_KEY)を使用する。利用量に応じて課金される。
"""

import os
from datetime import date

from anthropic import Anthropic

MODEL = "claude-sonnet-5"

_client: Anthropic | None = None


def _get_client() -> Anthropic:
    global _client
    if _client is None:
        api_key = os.environ.get("ANTHROPIC_API_KEY")
        if not api_key:
            raise RuntimeError("ANTHROPIC_API_KEY is not set")
        _client = Anthropic(api_key=api_key)
    return _client


EXTRACTION_TOOL = {
    "name": "record_campaign",
    "description": "抽出した期間限定キャンペーン・新商品情報を構造化して記録する",
    "input_schema": {
        "type": "object",
        "properties": {
            "is_relevant": {
                "type": "boolean",
                "description": (
                    "本文が「期間限定メニュー・新商品・販促キャンペーン」であればtrue。"
                    "新店舗オープン情報、人事・採用、決算・IR、おわび・システム障害、"
                    "会社沿革等、食品の期間限定情報ではない内容ならfalse。"
                    "falseの場合、他のフィールドは分かる範囲で構わない（空でもよい）。"
                ),
            },
            "has_food_item": {
                "type": "boolean",
                "description": (
                    "target_productsに実際に食べ物・飲み物の商品が1つ以上含まれていればtrue。"
                    "ぬいぐるみ・タンブラー・バッグ・文具・缶バッジ等のグッズのみで食品・飲料が"
                    "一つも無い場合はfalse。クーポン券・ポイント施策・プリカチャージ・アプリ機能"
                    "リリース・ギフトカード単体など、そもそも具体的な食品メニューが存在しない"
                    "販促の場合もfalse。"
                ),
            },
            "title": {"type": "string", "description": "キャンペーン・商品名"},
            "description": {"type": "string", "description": "1〜2文程度の説明"},
            "start_date": {
                "type": "string",
                "description": "YYYY-MM-DD形式の販売開始日。本文に明記がなければurl_dateを使う",
            },
            "end_date": {
                "type": ["string", "null"],
                "description": "YYYY-MM-DD形式の終了日。明記がなければnull",
            },
            "target_products": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "price": {"type": "number"},
                    },
                    "required": ["name"],
                },
            },
            "image_url": {"type": ["string", "null"]},
            "confidence": {"type": "number", "description": "抽出結果の確信度 0.0〜1.0"},
            "notes": {
                "type": "string",
                "description": "終了日が「なくなり次第終了」等で曖昧、店舗限定の可能性がある等、レビュー時に人が確認すべき注意点",
            },
        },
        "required": ["is_relevant", "has_food_item", "title", "start_date", "target_products", "confidence"],
    },
}


def extract_campaign_fields(
    raw_text: str,
    source_url: str,
    list_title: str | None,
    url_date: str | None,
) -> dict:
    client = _get_client()

    prompt = f"""以下は飲食チェーンの新着情報一覧から取得した1ページの本文テキストです。
このページから期間限定メニュー・キャンペーン情報を抽出し、record_campaignツールで記録してください。

このページは新店舗オープン情報や人事・決算・システム障害のお詫びなど、
期間限定メニューと無関係なニュースである可能性があります。その場合は
is_relevantをfalseにしてください（他のフィールドは無理に埋めなくて構いません）。

また、クーポン・ポイント施策・プリカチャージ・アプリ機能リリース・ぬいぐるみやタンブラー等の
グッズ単体販売など、具体的な食品・飲料メニューを伴わない販促の場合はhas_food_itemをfalseに
してください（コラボキャンペーンでもドリンク・フード等の実食できる商品が対象に含まれていれば
has_food_itemはtrueで構いません）。

- 本日の日付: {date.today().isoformat()}
- 一覧ページでのタイトル候補: {list_title or "(不明)"}
- URLから推定される公開日: {url_date or "(不明)"}
- 出典URL: {source_url}

本文:
---
{raw_text[:8000]}
---

本文中の日付表記（例:「9月3日～9月24日」）に年が書かれていない場合、原則として「本日の日付」と同じ年、
または本日以降の直近の該当月として解釈してください（過去の年を推測で使わないこと）。
開始日が本文中に明記されていなければ、URLから推定される公開日を開始日として使ってください。
終了日が「なくなり次第終了」「順次終了」など曖昧な場合はend_dateをnullにし、notesにその旨を書いてください。
複数商品が掲載されている場合はtarget_productsに全て列挙してください。
"""

    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        tools=[EXTRACTION_TOOL],
        tool_choice={"type": "tool", "name": "record_campaign"},
        messages=[{"role": "user", "content": prompt}],
    )

    for block in response.content:
        if block.type == "tool_use" and block.name == "record_campaign":
            return block.input

    raise RuntimeError("Claude did not return the expected tool_use block")
