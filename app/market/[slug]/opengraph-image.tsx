import { ImageResponse } from "next/og";
import { getMarketDossier } from "@/lib/db/market-queries";
import { OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "Prediction Daily — Market Dossier";

const BG = "#0a0b0e";
const FG = "#e7e9ee";
const MUTED = "#9aa1ad";
const LINE = "#262a33";
const BULL = "#19e09a";

function pct(p: number): string {
  if (!Number.isFinite(p)) return "—";
  const v = p * 100;
  return v > 0 && v < 1 ? "<1%" : `${Math.round(v)}%`;
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let dossier = null;
  try {
    dossier = await getMarketDossier(slug);
  } catch {
    /* render fallback card */
  }

  const latest = dossier?.appearances[dossier.appearances.length - 1];
  const title = (dossier?.title || slug.replace(/[-_]/g, " ")).slice(0, 86);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: BG,
          color: FG,
          padding: "52px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 4 }}>
            PREDICTION<span style={{ color: BULL, padding: "0 6px" }}>·</span>DAILY
          </div>
          <div style={{ display: "flex", fontSize: 20, color: MUTED }}>
            {dossier ? `Tracked ${dossier.appearances.length}x · ${dossier.lastSeen}` : "Market Signal"}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, lineHeight: 1.25 }}>
            {title}
          </div>
          {latest && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 20 }}>
              <div style={{ display: "flex", fontSize: 72, fontWeight: 800, color: BULL }}>
                {pct(latest.leadProb)}
              </div>
              <div style={{ display: "flex", fontSize: 28, color: MUTED }}>
                {latest.leadOption.slice(0, 36)}
              </div>
            </div>
          )}
          {dossier && (
            <div style={{ display: "flex", height: 10, background: "#1b1e25", borderRadius: 5 }}>
              <div
                style={{
                  display: "flex",
                  width: `${Math.max((latest?.leadProb ?? 0) * 100, 3)}%`,
                  background: BULL,
                  borderRadius: 5,
                }}
              />
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: `2px solid ${LINE}`,
            paddingTop: 18,
            fontSize: 18,
            color: MUTED,
          }}
        >
          <div style={{ display: "flex" }}>
            {dossier
              ? `Range ${pct(dossier.minProb)} - ${pct(dossier.maxProb)}`
              : "Polymarket Longitudinal Dossier"}
          </div>
          <div style={{ display: "flex" }}>pre-daily.com/market/{slug.slice(0, 28)}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE }
  );
}
