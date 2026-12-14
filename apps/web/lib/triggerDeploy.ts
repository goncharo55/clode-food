import { execFile } from "child_process";

/**
 * 管理画面(ローカル専用)で承認・却下したあと、本番の静的サイトを作り直すために
 * GitHub Actions の deploy ワークフローを起動する。gh CLI のログインが前提。
 * 失敗しても承認自体は成功扱いにし、ログだけ残す(次回の定期ビルドで反映される)。
 */
export function triggerDeploy(): void {
  execFile("gh", ["workflow", "run", "deploy.yml", "--repo", "goncharo55/clode-food"], (err, _stdout, stderr) => {
    if (err) console.error("[triggerDeploy] 再ビルドの起動に失敗:", stderr || err.message);
    else console.log("[triggerDeploy] 本番の再ビルドを起動しました");
  });
}
