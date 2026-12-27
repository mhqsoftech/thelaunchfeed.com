import { env } from "cloudflare:workers";
import { crc32, deflateSync } from "node:zlib";
import decodeAvif, { init as initAvif } from "@jsquash/avif/decode.js";
import avifDecoder from "@jsquash/avif/codec/dec/avif_dec.wasm";

/** Image work through Cloudflare Images. It can't read AVIF, so that is decoded here first. */
const { IMAGES } = env as unknown as { IMAGES: ImagesBinding };

export type ImageFormat = "png" | "jpeg" | "webp" | "avif";
type Bytes = Uint8Array<ArrayBuffer>;

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

/** The format of a still image, or null for anything else, animations included. */
export function stillFormat(bytes: Uint8Array): ImageFormat | null {
  if (ascii(bytes, 1, 4) === "PNG") return ascii(bytes, 8, 256).includes("acTL") ? null : "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    return ascii(bytes, 12, 16) === "VP8X" && bytes[20] & 0x02 ? null : "webp";
  }
  return isAvif(bytes) ? "avif" : null;
}

const isAvif = (bytes: Uint8Array) => ascii(bytes, 4, 12) === "ftypavif";

let avifReady: Promise<void> | undefined;
async function avifToPng(bytes: Bytes): Promise<Bytes> {
  // The decoder returns an ImageData, which Workers don't have.
  (globalThis as { ImageData?: unknown }).ImageData ??= class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  };
  await (avifReady ??= initAvif(avifDecoder));
  const { data, width, height } = (await decodeAvif(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)))!;
  const stride = width * 4;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const chunk = (type: string, body: Buffer) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, "latin1");
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8); // 8 bits per channel, RGBA
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows, { level: 1 })),
      chunk("IEND", Buffer.alloc(0)),
    ])
  );
}

const stream = (bytes: Bytes) => new Blob([bytes]).stream();

/** Resize and re-encode an image. Throws when it can't be read or has more than `maxPixels`. */
export async function convertImage(
  input: Bytes,
  transform: ImageTransform,
  output: ImageOutputOptions,
  maxPixels = 25_000_000
): Promise<Bytes> {
  const bytes = isAvif(input) ? await avifToPng(input) : input;
  const info = await IMAGES.info(stream(bytes));
  if (!("width" in info) || info.width * info.height > maxPixels) throw new Error("Unsupported image");
  const result = await IMAGES.input(stream(bytes)).transform(transform).output(output);
  return new Uint8Array(await result.response().arrayBuffer());
}
