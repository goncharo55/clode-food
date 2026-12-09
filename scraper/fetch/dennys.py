"""
デニーズの新着情報一覧(/news/)から、候補となるプレスリリースを収集する。

各リリースの実体はPDFだが、一覧ページ自体に <dt class="newstit"> (日付) /
<dd class="newstit"> (タイトル) / <dd class="newstxt"> (本文要約) が
すでに十分な情報量で載っているため、本文テキストはPDFを解析せず一覧ページの
テキストをそのままClaude抽出の入力として使う。

ただし代表画像は一覧ページには無くPDF内にしか無いため、画像抽出のためだけに
PDF自体はダウンロードする(本文解析とは別物。失敗しても本文取得は継続する)。
"""

import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from fetch.common import extract_pdf_image

BASE_URL = "https://www.dennys.jp"
NEWS_LIST_URL = f"{BASE_URL}/news/"

USER_AGENT = "KikanGenteiCalendarBot/0.1 (personal hobby project; low-frequency aggregator)"
REQUEST_TIMEOUT_SECONDS = 15
REQUEST_INTERVAL_SECONDS = 2.0

_session = requests.Session()
_session.headers.update({"User-Agent": USER_AGENT})


def _get_soup(url: str) -> BeautifulSoup:
    response = _session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
    response.raise_for_status()
    time.sleep(REQUEST_INTERVAL_SECONDS)
    # サーバーがContent-TypeヘッダーにcharsetをつけないためBeautifulSoupに
    # 生バイトを渡し、HTML内のmeta charset(utf-8)から自力で判定させる
    # (response.textのままだとrequestsがISO-8859-1と誤判定し文字化けする)
    return BeautifulSoup(response.content, "html.parser")


def _iter_entries(soup: BeautifulSoup):
    """一覧ページの dt(日付) / dd.newstit(タイトル+リンク) / dd.newstxt(要約) を
    3つ1組として順に返す。"""
    for dt in soup.find_all("dt", class_="newsyear"):
        tit = dt.find_next_sibling("dd", class_="newstit")
        if not tit:
            continue
        txt = tit.find_next_sibling("dd", class_="newstxt")
        a = tit.find("a", href=True)
        if not a:
            continue
        yield {
            "date": dt.get_text(strip=True),
            "url": urljoin(BASE_URL, a["href"]),
            "title": a.get_text(strip=True),
            "summary": txt.get_text(strip=True) if txt else "",
        }


def fetch_new_product_links(limit: int = 5) -> list[dict]:
    soup = _get_soup(NEWS_LIST_URL)

    items: list[dict] = []
    for entry in _iter_entries(soup):
        items.append({"url": entry["url"], "list_title": entry["title"], "url_date": None})
        if len(items) >= limit:
            break

    return items


def _fetch_pdf_image(url: str) -> str | None:
    try:
        response = _session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
        response.raise_for_status()
        time.sleep(REQUEST_INTERVAL_SECONDS)
        return extract_pdf_image(response.content)
    except Exception:
        return None


def fetch_detail(url: str) -> dict:
    """本文テキストは一覧ページから組み立て、代表画像だけPDF自体から抽出する。"""
    soup = _get_soup(NEWS_LIST_URL)

    for entry in _iter_entries(soup):
        if entry["url"] == url:
            text = f"{entry['title']}\n{entry['summary']}"
            return {"text": text, "image_url": _fetch_pdf_image(url)}

    # 一覧から消えていた場合(ページ送り等)は最低限タイトルだけでも返す
    return {"text": "", "image_url": None}
