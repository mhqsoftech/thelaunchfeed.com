import { convertImageFileToAvifDataUrl } from "@/app/lib/avifConverter";

const LOGO_MAX = 512;
const SVG_SIZE = 256;
/** Below this a logo looks blurry in listings, so a later candidate may beat it. */
const GOOD_LOGO_SIZE = 64;
const SNAPSHOT_TIMEOUT_MS = 75_000;

export type ConvertedImage = { dataUrl: string; sizeKb: number; format: string };

async function fetchRemoteImage(url: string): Promise<Blob> {
  const res = await fetch(`/api/autofill/image?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error(`image ${res.status}`);
  return res.blob();
}

/** Draws a logo centred on a square, so wide ones aren't cropped in the listing. */
async function toSquareLogo(blob: Blob): Promise<ConvertedImage & { sourceSize: number }> {
  const src = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const isSvg = blob.type.includes("svg");
    const width = img.naturalWidth || SVG_SIZE;
    const height = img.naturalHeight || SVG_SIZE;
    const longest = Math.max(width, height);
    const side = isSvg ? SVG_SIZE : Math.min(longest, LOGO_MAX);
    const scale = side / longest;

    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (side - width * scale) / 2, (side - height * scale) / 2, width * scale, height * scale);

    let dataUrl = canvas.toDataURL("image/avif", 0.9);
    if (!dataUrl.startsWith("data:image/avif")) dataUrl = canvas.toDataURL("image/webp", 0.9);
    return {
      dataUrl,
      sizeKb: Math.max(1, Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4 / 1024)),
      format: dataUrl.slice("data:image/".length, dataUrl.indexOf(";")).toUpperCase(),
      sourceSize: isSvg ? SVG_SIZE : longest,
    };
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** The first candidate big enough to look sharp, or else the biggest one that loads. */
export async function loadLogo(candidates: string[]): Promise<ConvertedImage | null> {
  let best: (ConvertedImage & { sourceSize: number }) | null = null;
  for (const url of candidates) {
    try {
      const logo = await toSquareLogo(await fetchRemoteImage(url));
      if (logo.sourceSize >= GOOD_LOGO_SIZE) return logo;
      if (!best || logo.sourceSize > best.sourceSize) best = logo;
    } catch {
      // Missing or unreadable: try the next one.
    }
  }
  return best;
}

/** A picture of the page, ready for the gallery. Throws with a message for the visitor. */
export async function captureHomepage(url: string): Promise<string> {
  const res = await fetch(`/api/screenshot?url=${encodeURIComponent(url)}`, {
    signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || "Failed to capture screenshot");
  }
  return (await convertImageFileToAvifDataUrl(await res.blob(), 1200, 0.88)).dataUrl;
}

/** The site's own share image, for when its homepage can't be captured. */
export async function loadFirstImage(urls: string[]): Promise<string | null> {
  for (const url of urls) {
    try {
      return (await convertImageFileToAvifDataUrl(await fetchRemoteImage(url), 1200, 0.88)).dataUrl;
    } catch {
      // Try the next one.
    }
  }
  return null;
}

/** Puts a new snapshot in the gallery without touching images the visitor added. */
export function placeSnapshot(gallery: string[], snapshot: string, previous: string): string[] {
  if (previous && gallery.includes(previous)) return gallery.map((img) => (img === previous ? snapshot : img));
  return gallery.length === 0 ? [snapshot] : gallery;
}
