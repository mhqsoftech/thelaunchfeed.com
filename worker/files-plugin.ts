import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/**
 * `import file from "./installer.dmg?bin"` bundles any file with the Worker as
 * an ArrayBuffer. Workers have no disk to read from, and unlike files in
 * public/, a bundled file has no URL.
 */
export function workerFiles(): Plugin {
  return {
    name: "worker-files",
    enforce: "pre",
    load(id) {
      if (!id.endsWith("?bin")) return;
      const source = id.slice(0, -"?bin".length);
      const dir = path.resolve(".vinext/worker-files");
      mkdirSync(dir, { recursive: true });
      const copy = path.join(dir, `${path.basename(source)}.bin`);
      copyFileSync(source, copy);
      this.addWatchFile(source);
      return `export { default } from ${JSON.stringify(copy)};`;
    },
  };
}
