"use client";

/**
 * 忍者AdMaxの広告枠。tagIdは管理画面(https://admax.shinobi.jp/app/tags)で発行した
 * <script src="https://adm.shinobi.jp/s/{tagId}"></script> のIDを渡す。
 * AdMaxのタグはdocument.writeで広告を描画する古い形式で、ページ本体に動的挿入すると
 * 「It isn't possible to write into a document from an asynchronously-loaded
 * external script」で失敗する。iframeのsrcDoc内で静的な<script>として読み込ませることで、
 * そのiframe自身のdocumentがまだパース中の状態でdocument.writeを実行できるようにする。
 */
export default function AdMaxSlot({
  tagId,
  width = 300,
  height = 250,
}: {
  tagId: string;
  width?: number;
  height?: number;
}) {
  const html = `<!DOCTYPE html><html><head><style>body{margin:0;padding:0;overflow:hidden;}</style></head><body><script src="https://adm.shinobi.jp/s/${tagId}"></script></body></html>`;

  return (
    <div className="my-6 flex justify-center">
      <iframe
        srcDoc={html}
        style={{ width, height, border: "none" }}
        scrolling="no"
        title="広告"
      />
    </div>
  );
}
