import { convertImage, stillFormat } from "@/lib/images";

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
    const source = new Uint8Array(await file.arrayBuffer());
    if (!stillFormat(source)) throw new Error();
    const size = position ? 1920 : 800;
    const image = await convertImage(
      source,
      { width: size, height: size, fit: "scale-down", ...(position ? { background: "#fff" } : {}) },
      position ? { format: "image/jpeg", quality: 90 } : { format: "image/png" },
      20_000_000
    );
    files.push({ position, image });
  }
  return { data: JSON.parse(String(form.get("order"))), files };
}
