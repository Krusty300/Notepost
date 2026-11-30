/* eslint-disable @next/next/no-img-element -- ImageResponse requires a raw img element. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Notepost — a calm place for your thoughts";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const logo = await readFile(join(process.cwd(), "public", "notes-logo.png"));
const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #f0fdfa 0%, #ffffff 52%, #ecfdf5 100%)",
          color: "#0f172a",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -120,
            top: -140,
            width: 430,
            height: 430,
            borderRadius: 999,
            background: "rgba(20,184,166,0.14)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: -110,
            bottom: -170,
            width: 390,
            height: 390,
            borderRadius: 999,
            background: "rgba(16,185,129,0.12)",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 56,
            padding: "0 90px",
          }}
        >
          <img
            src={logoSrc}
            width={150}
            height={150}
            alt=""
            style={{ objectFit: "contain" }}
          />

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 92, fontWeight: 700, letterSpacing: -4 }}>
              Notepost<span style={{ color: "#0d9488" }}>.</span>
            </div>
            <div
              style={{
                marginTop: 18,
                fontSize: 34,
                color: "#475569",
                letterSpacing: -0.5,
              }}
            >
              Write, pin, find — on one surface.
            </div>
            <div
              style={{
                marginTop: 34,
                display: "flex",
                gap: 12,
                fontSize: 22,
                color: "#0f766e",
              }}
            >
              <div
                style={{
                  padding: "10px 20px",
                  borderRadius: 999,
                  background: "rgba(13,148,136,0.12)",
                }}
              >
                Free to run
              </div>
              <div
                style={{
                  padding: "10px 20px",
                  borderRadius: 999,
                  background: "rgba(13,148,136,0.12)",
                }}
              >
                Private by default
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
