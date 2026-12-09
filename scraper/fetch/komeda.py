"""
コメダ珈琲店の新商品・キャンペーン情報を収集する。

公式サイトはVue.js製のSPAで、一覧・詳細ともJavaScriptでレンダリングされるため
Playwright(ヘッドレスブラウザ)で両方取得する。
一覧ページの `cat=2`(新商品・キャンペーン)に加え、`cat=3`(コメダからのお知らせ)も対象にする。
2026-11以降、グラクロ・おぐらあんフェア・スープスパゲッティ等の実際の新商品告知が
cat=3側にも投稿されるようになっており、cat=2のみに絞っていた旧実装ではこれらを
一切取得できていなかった。cat=3は臨時休業・営業時間短縮等の店舗運営系のお知らせが
大半を占めるが、それらはClaude抽出時のis_relevant/has_food_item判定で除外される想定。

cat=3は1店舗ごとの臨時休業・時短告知が1日に何件も投稿されるため件数が多く、本番の
limit(main.pyから渡される既定10)のままでは一覧1ページ目(20件)の途中で新商品の
告知が埋もれて拾えなくなる。そのためcat=3側だけは実質的な下限として
_CAT3_MIN_FETCH(一覧1ページ分=20件)を保証する。
networkidleはバックグラウンド通信が続くページで到達しないことがあるため、
load待ち+短い固定待機を使う。
"""

import time

from playwright.sync_api import sync_playwright

from fetch.common import OG_IMAGE_JS

BASE_URL = "https://www.komeda.co.jp"
NEWS_LIST_URL = f"{BASE_URL}/news/"
# cat=2(新商品・キャンペーン)はhrefに ?cat=2 が付かずデフォルト表示されるページ、
# cat=3(コメダからのお知らせ)はクエリ付きの別ページ遷移が必要(SPAのタブ切り替え)。
NEWS_LIST_URLS = [NEWS_LIST_URL, f"{NEWS_LIST_URL}?cat=3"]
_CAT3_MIN_FETCH = 20

USER_AGENT = "KikanGenteiCalendarBot/0.1 (personal hobby project; low-frequency aggregator)"
REQUEST_INTERVAL_SECONDS = 2.0


def _fetch_links_from(page_url: str) -> list[str]:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(user_agent=USER_AGENT)
        page.goto(page_url, timeout=30_000, wait_until="load")
        page.wait_for_timeout(1500)
        raw_links = page.eval_on_selector_all(
            "a[href*='/news/detail.html']",
            "els => els.map(e => e.href)",
        )
        browser.close()
    return raw_links


def fetch_new_product_links(limit: int = 5) -> list[dict]:
    """新商品・キャンペーン(cat=2)とコメダからのお知らせ(cat=3)、両方のタブを巡る。

    cat=3は臨時休業・営業時間短縮等の店舗運営系のお知らせが大半を占めるため、
    limitを両カテゴリそれぞれに独立して適用する(cat=2の件数が少ないため、共有枠に
    するとcat=2だけでlimitを使い切りcat=3が一切拾われなくなってしまう)。
    """
    seen: set[str] = set()
    items: list[dict] = []

    for page_url in NEWS_LIST_URLS:
        page_limit = max(limit, _CAT3_MIN_FETCH) if "cat=3" in page_url else limit
        count_before = len(items)
        for href in _fetch_links_from(page_url):
            if "cat=2" not in href and "cat=3" not in href:
                continue
            if href in seen:
                continue
            seen.add(href)
            items.append({"url": href, "list_title": None, "url_date": None})
            if len(items) - count_before >= page_limit:
                break

    return items


def fetch_detail(url: str) -> dict:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(user_agent=USER_AGENT)
        page.goto(url, timeout=30_000, wait_until="load")
        page.wait_for_timeout(1500)
        text = page.inner_text("body")
        image_url = page.evaluate(OG_IMAGE_JS)
        browser.close()
    time.sleep(REQUEST_INTERVAL_SECONDS)
    return {"text": text, "image_url": image_url}
