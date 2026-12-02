import { ImageResponse } from "next/og";

export const dynamic = "force-static";

const VARIANTS = {
  "192": { dim: 192, maskable: false },
  "512": { dim: 512, maskable: false },
  "512-maskable": { dim: 512, maskable: true },
} as const;

type VariantKey = keyof typeof VARIANTS;

export function generateStaticParams(): { size: VariantKey }[] {
  return [{ size: "192" }, { size: "512" }, { size: "512-maskable" }];
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ size: string }> }
) {
  const { size } = await context.params;
  const spec = VARIANTS[size as VariantKey] ?? VARIANTS["192"];
  const { dim, maskable } = spec;
  const radius = maskable ? 0 : Math.round(dim * 0.22);
  const fontSize = Math.round(dim * (maskable ? 0.42 : 0.48));
  const dotSize = Math.round(dim * 0.11);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#111318",
          borderRadius: radius,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            fontFamily: "monospace",
            fontWeight: 700,
            fontSize,
            color: "#ffffff",
            letterSpacing: -Math.round(dim * 0.02),
          }}
        >
          <span>P</span>
          <span
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize,
              background: "#10b981",
              marginLeft: Math.round(dim * 0.03),
              display: "flex",
            }}
          />
        </div>
      </div>
    ),
    {
      width: dim,
      height: dim,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    }
  );
}
