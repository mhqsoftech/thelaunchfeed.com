import { config } from "dotenv";

// Same precedence as Next.js: .env.local overrides .env (both optional).
config({ path: [".env.local", ".env"], quiet: true });
import path from "node:path";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: path.join(__dirname, "prisma", "schema.prisma"),
  datasource: {
    // Not env(): `prisma generate` runs on Cloudflare's build machine, which has no database address.
    url: process.env.DATABASE_URL ?? "",
  },
  migrations: {
    seed: "npx tsx prisma/seed.ts",
  },
});
