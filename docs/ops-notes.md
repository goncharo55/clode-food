# 運用メモ・今後の自動化

現状（MVP）はローカルSQLite + 手動実行のスクレイパーで完結している。
本番運用に向けて必要になるステップをここにまとめる。

## 1. 本番DBへの切替（Supabase推奨）

1. https://supabase.com で無料アカウント作成、新規プロジェクト作成
2. プロジェクトの Postgres 接続文字列（`DATABASE_URL`）を取得
3. `apps/web/prisma/schema.prisma` の `datasource db` の `provider` を `sqlite` → `postgresql` に変更
4. `apps/web/.env` の `DATABASE_URL` をSupabaseの接続文字列に差し替え
5. `npx prisma migrate deploy` で本番DBにスキーマを適用
6. `npx prisma db seed` は本番では通常不要（実データはスクレイパー経由で投入）

## 2. Next.jsアプリのデプロイ（Cloudflare Pages、2026-12-15〜）

2026-12-15 に Vercel Hobby の使用量超過でアカウントごと停止したため、本番は Cloudflare Pages(無料)に移した。
**本番は Vercel に置かない。**

- 公開ページは `output: 'export'` の静的サイト。`npm run build:static`(apps/web)がビルド時だけ Supabase を読んで `out/` に書き出す
  - `app/admin` と `app/api` はビルドの間だけ退避される(scripts/build-static.mjs)
  - DB の Base64 画像は `public/campaign-images/` にファイルとして書き出してURL参照(scripts/export-images.ts, lib/imageUrl.ts)
- `/api/reactions/*` と `/api/ingest` は Cloudflare Pages Functions(`apps/web/functions/`)。Pages 側のシークレット:
  `DATABASE_URL` `INGEST_SECRET` `IP_HASH_SECRET` `TURNSTILE_SECRET_KEY`(`wrangler pages secret put`)
- デプロイは GitHub Actions の `deploy.yml`。スクレイピング後・main への push・管理画面での承認時に走る
  (Secrets: `DATABASE_URL` `CLOUDFLARE_API_TOKEN` `CLOUDFLARE_ACCOUNT_ID`)
- 管理画面はローカルだけ: `cd apps/web && npm run dev` → http://localhost:3000/admin 。承認・却下すると `gh workflow run deploy.yml` で本番が作り直される
- IPハッシュの削除(旧 Vercel Cron)は `anonymize-ip.yml` で毎日実行
- 手元から直接デプロイする場合: `npm run build:static` → `npx wrangler pages deploy out --project-name manpuku-calendar --branch main`

## 3. スクレイパーの自動定期実行（GitHub Actions推奨）

現状 `scraper/main.py` はGitHub Actionsで12時間ごとに自動実行されている。対応チェーンは
ミスタードーナツ・マクドナルド・スターバックス・吉野家・CoCo壱番屋・すき家・スシロー・
ケンタッキー・コメダ珈琲店・かっぱ寿司の10チェーン（`scraper/main.py`の`CHAINS`辞書）。
残り14チェーンは2026年7月末の初期投入データのままなので、次に追加するなら検索ボリュームの
大きいチェーン（松屋・大戸屋・ロイヤルホスト・サイゼリヤ等）を優先するとよい
（サイゼリヤは「新商品のみ」の一覧ページが見当たらず、調査に時間がかかる点に注意）。
チェーンを追加する場合の手順:

1. `scraper/requirements.txt` の依存を使い、GitHub Actionsのランナー上でPythonを実行
   （マクドナルドの取得にPlaywright(ヘッドレスブラウザ)を使うため、
   `playwright install --with-deps chromium` の実行も必要。ワークフローには反映済み）
2. リポジトリのSecretsに以下を登録
   - `ANTHROPIC_API_KEY`: スクレイパー用に単体で発行するAnthropic APIキー
     （Claude Code利用とは別契約。https://console.anthropic.com で発行、利用量に応じ課金される）
   - `INGEST_SECRET`: `apps/web/.env` の `INGEST_SECRET` と同じ値
   - `INGEST_API_URL`: `https://manpuku-calendar.pages.dev/api/ingest`（Pages Functions）
   - （`DATABASE_URL`は不要。スクレイパーはDBに直接繋がず、常に`/api/ingest`経由で書き込む）
3. `.github/workflows/scrape.yml` の雛形（本リポジトリに配置済み、`schedule:` はコメントアウト状態）
   のコメントを外して有効化
4. 実行頻度は6〜12時間に1回程度を推奨（対象サイトへの負荷を抑えるため）

## 4. スクレイピング対象を増やす際の注意

- 一度に多数のチェーンを追加せず、1チェーンずつ動作確認しながら追加する
- 各チェーンの `robots.txt` を確認し、許可されている範囲でのみ取得する
- リクエスト間隔を空け、エラー時はリトライを控えて自動的にバックオフする
- 画像は可能な範囲で公式サイトへのリンク・出典明記を優先し、大量の一括複製は避ける
- 一覧ページがJavaScript描画のSPAの場合（マクドナルド等）はPlaywrightで、
  静的HTMLの場合（ミスタードーナツ等）はrequests+BeautifulSoupで取得する。
  スターバックスのように安定した一覧ページが見つからない場合、
  「特定のURLへのアクセスで現在の目玉商品にリダイレクトされる」ような
  サイト固有の挙動を探して代用する手もある（`scraper/fetch/starbucks.py`参照）

## 5. AdSense申請のタイミング

- プレースホルダーではない実データ（スクレイパー経由で継続的に更新されている状態）が
  数週間分蓄積し、ある程度のオーガニックトラフィックが出てから申請するのが望ましい
- `ads.txt` はコードとして用意済み（`apps/web/app/ads.txt/route.ts`）。
  AdSenceアカウント発行後、そこに記載のpublisher IDを環境変数等で反映する

## 6. 地図機能について（一度試して撤回した経緯）

`/areas/[slug]` に、OpenStreetMapの無料API（Nominatim + Overpass API）で周辺の実店舗を
その場で検索し、Leafletの地図上にピン表示する機能を一度実装したが、体感速度が重い
（地図ライブラリの読み込み＋外部APIへの都度アクセスで表示が遅い、Overpass APIの
公開インスタンスが時々タイムアウトする）という理由で撤回した。

代わりに、各チェーンの見出し横に「📍 近くの店舗をGoogleマップで探す」という
軽量なリンク（`lib/googleMaps.ts` の `googleMapsSearchUrl`）を設置している。
自前で地図やAPI呼び出しを持たないため表示が軽く、店舗検索の精度もGoogle側に任せられる。
`Area.lat`/`lng` カラムはスキーマ上残っているが（`docs/data-model.md`参照）、
現在のUIでは使用していない（将来、地図機能を再検討する場合の下地として残置）。

## 7. 将来機能（未着手）

- お気に入り登録（好きなチェーンのみ表示）
- 通知（新商品開始・終了3日前）
- AIおすすめ・デートモード
