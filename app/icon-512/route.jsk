import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg,#4f46e5,#06b6d4)",
          color: "#fff",
          fontSize: 230,
          fontWeight: 800,
        }}
      >
        S2C
      </div>
    ),
    { width: 512, height: 512 }
  );
}
