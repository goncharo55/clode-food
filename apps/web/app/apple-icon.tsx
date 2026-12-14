import { ImageResponse } from "next/og";

// 静的サイト(output: export)としてビルド時に書き出す
export const dynamic = "force-static";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f97316",
          fontSize: 110,
        }}
      >
        🗓️
      </div>
    ),
    { ...size },
  );
}
