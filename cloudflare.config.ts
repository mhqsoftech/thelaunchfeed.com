import { bindings, defineConfig, defineWorker, triggers } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

/** Pages with a revalidate time are served from Cloudflare's edge cache. */
const cache = await createWorkersCacheConfig();

/** Encrypted values, uploaded with `cf deploy --secrets-file`. A deploy fails if one is missing. */
const secrets = Object.fromEntries(
  [
    "DATABASE_URL",
    "APP_SECRET",
    "TOKEN_ENCRYPTION_KEY",
    "ADMIN_EMAIL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GITHUB_CLIENT_ID",
    "GITHUB_CLIENT_SECRET",
    "CRON_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "DODO_PAYMENTS_API_KEY",
    "DODO_PAYMENTS_ENV",
    "DODO_PAYMENTS_WEBHOOK_SECRET",
    "DODO_PRODUCT_ID_5",
    "DODO_PRODUCT_ID_10",
    "DODO_PRODUCT_ID_RAIL",
    "DODO_DIRECTORY_PRODUCT_ID_50",
    "DODO_DIRECTORY_PRODUCT_ID_110",
    "AWS_ENDPOINT_URL_S3",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_REGION",
    "AWS_S3_BUCKET_NAME",
    "WEB_INDEXING_API_KEY",
    "INDEXNOW_KEY",
    "OPENAI_API_KEY",
  ].map((name) => [name, bindings.secret()])
);

export default defineConfig({
  worker: defineWorker({
    ...cache,
    name: "thelaunchfeed",
    entrypoint: "./worker/index.ts",
    /** Next to the database: most pages query it several times. */
    placement: { region: "aws:us-east-2" },
    workersDev: false,
    compatibilityDate: "2026-12-26",
    observability: { enabled: true, redactQueryString: true },
    /** CLOUDFLARE_CRONS=off builds without the schedule, for test links that share live data. */
    triggers: [
      triggers.fetch({ pattern: "thelaunchfeed.com/*", zone: "thelaunchfeed.com" }),
      triggers.fetch({ pattern: "www.thelaunchfeed.com/*", zone: "thelaunchfeed.com" }),
      /** Dashboards (lib/dashboard-urls.ts). Each needs a proxied DNS record. */
      triggers.fetch({ pattern: "admin.thelaunchfeed.com/*", zone: "thelaunchfeed.com" }),
      triggers.fetch({ pattern: "user.thelaunchfeed.com/*", zone: "thelaunchfeed.com" }),
      ...(process.env.CLOUDFLARE_CRONS === "off" ? [] : [triggers.scheduled({ schedule: "* * * * *" })]),
    ],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      ...secrets,
    },
  }),
});
