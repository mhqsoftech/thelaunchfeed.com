declare module "cloudflare:workers" {
  /** This Worker's own exports, callable without a network request. */
  export const exports: { default: Fetcher };
  /** The bindings and secrets declared in cloudflare.config.ts. */
  export const env: unknown;
}
