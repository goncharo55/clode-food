// 本番用の静的サイトを out/ に書き出す(Cloudflare Pages 用)。
// 管理画面(app/admin)とサーバーAPI(app/api)は静的書き出しできないので、ビルドの間だけ app/ の外に退避する。
// 本番の /api/* は functions/ の Pages Functions が受け持つ。
import { execSync } from "child_process";
import { existsSync, renameSync, mkdirSync, rmSync, readFileSync } from "fs";

// 型チェックの対象(プロジェクト内の **/*.ts)に入らないよう、退避先は apps/ 直下にする
// ビルドは数百ページを並列で作るため、普段の接続設定(connection_limit=1)だとプールの待ちで失敗する。
// ビルドのときだけ接続数と待ち時間を広げる。
function buildDatabaseUrl() {
  let raw = process.env.DATABASE_URL;
  if (!raw && existsSync(".env")) {
    const line = readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
    raw = line?.slice("DATABASE_URL=".length).replace(/^"|"$/g, "");
  }
  if (!raw) throw new Error("DATABASE_URL is not set");
  const url = new URL(raw);
  url.searchParams.set("connection_limit", "3");
  url.searchParams.set("pool_timeout", "120");
  return url.toString();
}

const HIDDEN = "../.static-build-hidden";
const targets = ["app/admin", "app/api"];

mkdirSync(HIDDEN, { recursive: true });
// 前回の next dev / build が作った型定義(admin・api を参照している)を消してから作る
rmSync(".next", { recursive: true, force: true });
rmSync("out", { recursive: true, force: true });
const moved = [];
try {
  for (const t of targets) {
    if (!existsSync(t)) continue;
    const dest = `${HIDDEN}/${t.replace("/", "__")}`;
    renameSync(t, dest);
    moved.push([t, dest]);
  }
  const env = { ...process.env, STATIC_EXPORT: "1", DATABASE_URL: buildDatabaseUrl() };
  execSync("npx tsx scripts/export-images.ts", { stdio: "inherit", env });
  execSync("npx next build", { stdio: "inherit", env });
} finally {
  for (const [orig, dest] of moved) renameSync(dest, orig);
}
