import { ImageResponse } from "next/og";

export const alt = "S2C Telecalling CRM";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg,#312e81,#4f46e5 55%,#0891b2)",
          color: "#fff",
        }}
      >
        <div style={{ fontSize: 34, opacity: 0.85, marginBottom: 20 }}>S2C Telecalling CRM</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.08 }}>
          Call. Log. Record. Close more leads.
        </div>
        <div style={{ fontSize: 32, marginTop: 28, opacity: 0.9 }}>
          Lead management with an Android calling app
        </div>
      </div>
    ),
    { ...size }
  );
}
