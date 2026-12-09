"""
カレーハウスCoCo壱番屋の「お知らせ」一覧ページから、候補となる詳細ページのURLを収集する。

一覧の各項目には "商品情報" "キャンペーン" "お知らせ" "採用情報（新卒）" のいずれかの
ラベルが付く。新卒採用情報は明確に無関係なため除外するが、それ以外(お知らせを含む)は
期間限定メニューのコラボ告知等が混在するため絞り込みすぎず候補に含める。新商品以外の
内容が混ざっても、Claude抽出時のconfidenceが低くなりpending_reviewに残るため、
人の目でのフィルタリングに委ねられる。

2026-12頃からプレスリリースの多くがPDF(/comp/whatsnew/docs/*.pdf)化されており、
HTML詳細ページ(/whatsnew/YYYY/MM/*.html)だけに絞り込んでいた旧実装では新商品情報の
大半を取りこぼしていた。本実装はHTML・PDFどちらのリンクも区別せず候補にし、
fetch_detail側で拡張子によって処理を振り分ける。
robots.txt (https://www.ichibanya.co.jp/robots.txt) はDisallowなし。
"""

import re
import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from fetch.common import extract_detail, extract_pdf_detail

BASE_URL = "https://www.ichibanya.co.jp"
NEWS_LIST_URL = f"{BASE_URL}/whatsnew/"

USER_AGENT = "KikanGenteiCalendarBot/0.1 (personal hobby project; low-frequency aggregator)"
REQUEST_TIMEOUT_SECONDS = 15
REQUEST_INTERVAL_SECONDS = 2.0

# このラベルが付いた項目だけは明確に無関係(新卒採用)なので除外する
_EXCLUDED_LABELS = {"採用情報（新卒）"}

_DATE_PREFIX_PATTERN = re.compile(r"^(\d{4})\.(\d{2})\.(\d{2})")

_session = requests.Session()
_session.headers.update({"User-Agent": USER_AGENT})


def _get(url: str) -> bytes:
    response = _session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
    response.raise_for_status()
    time.sleep(REQUEST_INTERVAL_SECONDS)
    return response.content


def fetch_new_product_links(limit: int = 5) -> list[dict]:
    """お知らせ一覧から、新卒採用情報を除く全項目(HTML・PDFとも)を候補として抽出する。

    戻り値の各要素: {"url": str, "list_title": str | None, "url_date": "YYYY-MM-DD" | None}
    """
    html = _get(NEWS_LIST_URL).decode("utf-8", errors="replace")
    soup = BeautifulSoup(html, "html.parser")

    seen: set[str] = set()
    items: list[dict] = []

    for a in soup.find_all("a", class_="_gaTrigger", href=True):
        label_tag = a.find("span", class_="lbl")
        label = label_tag.get_text(strip=True) if label_tag else None
        if label in _EXCLUDED_LABELS:
            continue

        href = a["href"]
        full_url = urljoin(BASE_URL, href)
        # 相対パスの "../../whatsnew/..." がそのまま残ってURLに混ざることがあるため正規化
        full_url = full_url.replace("/whatsnew/../../whatsnew/", "/whatsnew/")
        if full_url in seen:
            continue
        seen.add(full_url)

        full_text = a.get_text(strip=True)
        date_match = _DATE_PREFIX_PATTERN.match(full_text)
        url_date = (
            f"{date_match.group(1)}-{date_match.group(2)}-{date_match.group(3)}"
            if date_match
            else None
        )
        # 日付とラベルを取り除いた残りをタイトル候補にする
        title_text = _DATE_PREFIX_PATTERN.sub("", full_text)
        if label:
            title_text = title_text.replace(label, "", 1)
        list_title = title_text.strip() or None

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
