import sharp from "sharp";

export async function readOrder(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return { data: await request.json(), files: [] };
  }
  const form = await request.formData();
  const logo = form.getAll("logo");
  const screenshots = form.getAll("screenshots");
  if (logo.length > 1 || screenshots.length > 5) throw new Error();
  const files: { position: number; image: Uint8Array<ArrayBuffer> }[] = [];
  for (const [i, file] of [...logo, ...screenshots].entries()) {
    if (!(file instanceof File) || !file.size || file.size > 4_000_000) throw new Error();
    const position = i + 1 - logo.length;
    const source = sharp(new Uint8Array(await file.arrayBuffer()), { limitInputPixels: 20000000 });
    const meta = await source.metadata();
    if (!["png", "jpeg", "webp", "heif"].includes(meta.format) || (meta.pages ?? 1) !== 1) throw new Error();
    const size = position ? 1920 : 800;
    const resized = source.rotate().resize(size, size, { fit: "inside", withoutEnlargement: true });
    const result = await (position ? resized.flatten({ background: "#fff" }).jpeg({ quality: 90 }) : resized.png()).toBuffer();
    files.push({ position, image: new Uint8Array(result) });
  }
  return { data: JSON.parse(String(form.get("order"))), files };
}
