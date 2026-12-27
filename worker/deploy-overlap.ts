/**
 * Keeps pages loading while a deploy spreads across Cloudflare.
 *
 * vinext hands each cacheable page to a second entrypoint of this Worker. For a
 * few seconds of a deploy that call can land on the other version, which refuses
 * it, and the visitor gets a 503. When that happens this version renders the page
 * itself: the response isn't cached, which is fine for those few seconds.
 */

const BUILD_ID = "x-vinext-build-id";

interface Stage {
  fetch(request: Request): Promise<Response>;
  purge?(options: unknown): unknown;
  invalidate?(options: unknown): unknown;
}
type StageProps = { expectedResponseStageBuildIdentity?: unknown };
type StageBinding = (options: { props: StageProps }) => Stage;
type StageClass = new (ctx: object, env: object) => Stage;

/** What vinext reads from the context (withWorkerHostRuntime in its CDN adapter). */
interface StageContext {
  exports?: Record<string, unknown>;
  cache?: unknown;
  props?: unknown;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export function renderHereWhenVersionsClash<T extends object>(ctx: T, env: object, LocalStage: StageClass): T {
  const source = ctx as unknown as StageContext;
  const binding = source.exports?.VinextCachedResponse as StageBinding | undefined;
  if (typeof binding !== "function") return ctx;

  const base = {
    cache: source.cache,
    props: source.props,
    waitUntil: (promise: Promise<unknown>) => source.waitUntil(promise),
    passThroughOnException: () => source.passThroughOnException(),
  };

  const cachedStage: StageBinding = (options) => {
    const stage = binding(options);
    const expected = options.props.expectedResponseStageBuildIdentity;
    return {
      async fetch(request) {
        const response = await stage.fetch(request);
        if (typeof expected !== "string" || response.headers.get(BUILD_ID) === expected) return response;
        response.body?.cancel().catch(() => {});
        console.warn(`[deploy] ${new URL(request.url).pathname}: other version answered, rendering here`);
        return new LocalStage({ ...base, exports: source.exports, props: options.props }, env).fetch(request);
      },
      // Tag updates must still reach the real entrypoint's cache.
      purge: (value) => stage.purge?.(value),
      invalidate: (value) => stage.invalidate?.(value),
    };
  };

  return { ...base, exports: { ...source.exports, VinextCachedResponse: cachedStage } } as unknown as T;
}
