"""
ジョナサンのブランドトップページから、候補となる「お知らせ」のURLを収集する。

従来は固定URL(/jonathan/campaign/)のキャンペーンページを対象にしていたが、2026-12頃に
このページ自体が廃止(404)されていたことが判明した。現在はブランドトップページ
(/jonathan/)に直接「お知らせ」セクション(ul.js-information-list)が掲載されており、
各項目が個別のURLを持つため、以前のような「JSON-LDのpriceValidUntilから識別子を
合成してURLのクエリを変える」仕組みは不要になった。
"""

import time

import requests

from fetch.common import extract_detail, parse_skylark_brand_news

BASE_URL = "https://www.skylark.co.jp"
TOP_URL = f"{BASE_URL}/jonathan/"

USER_AGENT = "KikanGenteiCalendarBot/0.1 (personal hobby project; low-frequency aggregator)"
REQUEST_TIMEOUT_SECONDS = 15
REQUEST_INTERVAL_SECONDS = 2.0

_session = requests.Session()
_session.headers.update({"User-Agent": USER_AGENT})


def _get(url: str) -> str:
    response = _session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
    response.raise_for_status()
    time.sleep(REQUEST_INTERVAL_SECONDS)
    return response.text


def fetch_new_product_links(limit: int = 5) -> list[dict]:
    html = _get(TOP_URL)
    return parse_skylark_brand_news(html, TOP_URL, limit)


def fetch_detail(url: str) -> dict:
    html = _get(url)
    return extract_detail(html, url)
