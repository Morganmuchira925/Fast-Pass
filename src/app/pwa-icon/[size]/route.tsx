import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

const SIZES = new Set([180, 192, 512]);
const ICON_PATH = path.join(process.cwd(), "public", "fastpass_app_icon.jpeg");

let cachedDataUri: Promise<string> | null = null;

function getIconDataUri(): Promise<string> {
  if (!cachedDataUri) {
    cachedDataUri = readFile(ICON_PATH).then((buf) => {
      const isPng = buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const mime = isPng ? "image/png" : "image/jpeg";
      return `data:${mime};base64,${buf.toString("base64")}`;
    });
  }
  return cachedDataUri;
}

/** Generates the PWA icon from /public/fastpass_app_icon.jpeg. `?maskable=1` keeps full safe-zone padding. */
export async function GET(req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: raw } = await ctx.params;
  const n = SIZES.has(Number(raw)) ? Number(raw) : 192;
  const maskable = new URL(req.url).searchParams.has("maskable");
  const apple = n === 180;
  const iconSize = maskable ? n : Math.round(n * (apple ? 1.12 : 1.24));
  const src = await getIconDataUri();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          background: "#f3f9f7",
          borderRadius: maskable || apple ? 0 : Math.round(n * 0.22),
        }}
      >
        <img src={src} alt="Fast Pass" width={iconSize} height={iconSize} style={{ objectFit: "cover" }} />
      </div>
    ),
    { width: n, height: n },
  );
}
