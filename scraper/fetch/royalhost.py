"""
ロイヤルホストの「ニュース」一覧ページから、候補ページのURLを収集する。

一覧には店舗閉店のお知らせ等キャンペーンでない項目も混在するが、カテゴリ分類が
一覧上に存在しないため絞り込まず、Claude抽出時のconfidence低下やis_relevant判定に
フィルタを委ねる(docstringの方針は変更なし)。

2026-12頃から主要な商品発表の多くがPDF(/news/images/*.pdf)化されており、
HTML詳細ページ(/news/YYYY/*.html)だけに絞り込んでいた旧実装では新商品情報の大半を
取りこぼしていた。本実装は一覧の各項目(div.news-list-box)をそのまま候補にし、
fetch_detail側でURLの拡張子によってHTML/PDFの処理を振り分ける。
"""

import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from fetch.common import extract_detail, extract_pdf_detail

BASE_URL = "https://www.royalhost.jp"
NEWS_LIST_URL = f"{BASE_URL}/news/"

USER_AGENT = "KikanGenteiCalendarBot/0.1 (personal hobby project; low-frequency aggregator)"
REQUEST_TIMEOUT_SECONDS = 15
REQUEST_INTERVAL_SECONDS = 2.0

_session = requests.Session()
_session.headers.update({"User-Agent": USER_AGENT})


def _get(url: str) -> bytes:
    response = _session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
    response.raise_for_status()
    time.sleep(REQUEST_INTERVAL_SECONDS)
    return response.content


def fetch_new_product_links(limit: int = 5) -> list[dict]:
    html = _get(NEWS_LIST_URL).decode("utf-8", errors="replace")
    soup = BeautifulSoup(html, "html.parser")

    seen: set[str] = set()
    items: list[dict] = []

    for box in soup.find_all("div", class_="news-list-box"):
        a = box.find("a", href=True)
        if not a:
            continue
        full_url = urljoin(BASE_URL, a["href"])
        if full_url in seen:
            continue
        seen.add(full_url)

        date_tag = box.find("p", class_="date")
        url_date = date_tag.get("datetime") if date_tag else None

        title_tag = box.find("h2")
        list_title = title_tag.get_text(strip=True) if title_tag else None

        items.append({"url": full_url, "list_title": list_title, "url_date": url_date})
        if len(items) >= limit:
            break

    return items


def fetch_detail(url: str) -> dict:
    """お知らせ詳細ページから本文テキストと代表画像URLを取得する（Claude抽出の入力用）。

    PDFのプレスリリースは代表画像を取得できないため image_url は常に None になる。
    """
    content = _get(url)
    if url.lower().endswith(".pdf"):
        return extract_pdf_detail(content)
    return extract_detail(content.decode("utf-8", errors="replace"), url)
