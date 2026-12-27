import type * as Workers from "@cloudflare/workers-types";

/** Only the Cloudflare types this app uses: loading the whole package would replace the browser's own types. */
declare global {
  type ExecutionContext = Workers.ExecutionContext;
  type ScheduledController = Workers.ScheduledController;
  type Fetcher = Workers.Fetcher;
  interface KVNamespace {
    get(key: string, type: "stream"): Promise<ReadableStream | null>;
    put(key: string, value: ArrayBufferView, options: { expirationTtl: number }): Promise<void>;
  }
  /** Takes the browser-typed streams the rest of the app uses. */
  interface ImagesBinding {
    info(stream: ReadableStream): ReturnType<Workers.ImagesBinding["info"]>;
    input(stream: ReadableStream): ReturnType<Workers.ImagesBinding["input"]>;
  }
  type ImageTransform = Workers.ImageTransform;
  type ImageOutputOptions = Workers.ImageOutputOptions;
  class FixedLengthStream extends TransformStream<Uint8Array, Uint8Array> {
    constructor(length: number);
  }
}
