import path from "node:path";
import type { Plugin } from "vite";

/**
 * Prisma's Node entry compiles WebAssembly at run time, which Workers forbid.
 * The server build uses its edge entry, whose WebAssembly is compiled at deploy time.
 */
export function prismaOnWorkers(): Plugin {
  return {
    name: "prisma-on-workers",
    enforce: "pre",
    resolveId(source) {
      if (source === "@prisma/client" && this.environment.name !== "client") {
        return path.resolve("node_modules/.prisma/client/edge.js");
      }
    },
  };
}
