/**
 * Per-request storage. Cloudflare Workers forbid using a socket opened by one
 * request in another, so database clients live here instead of in a global.
 * vinext publishes the current request's execution context under this symbol.
 */
const context = Symbol.for("__cloudflare-context__");
const scopes = new WeakMap<object, Map<string, unknown>>();
/** Outside a request (scripts, tests, plain Node) values are shared by the process. */
const processScope = new Map<string, unknown>();

function scope(): Map<string, unknown> {
  const ctx = (globalThis as { [context]?: { ctx?: object } })[context]?.ctx;
  if (!ctx) return processScope;
  let values = scopes.get(ctx);
  if (!values) scopes.set(ctx, (values = new Map()));
  return values;
}

/** One value per request. */
export function perRequest<T>(name: string, create: () => T): T {
  const values = scope();
  if (!values.has(name)) values.set(name, create());
  return values.get(name) as T;
}

export function resetPerRequest(name: string): void {
  scope().delete(name);
}

const finished = new Set<string>();

/**
 * Runs `task` until it has succeeded once. Visitors arriving meanwhile run it
 * themselves: on Cloudflare one request can't wait for another's work.
 */
export function untilDone(name: string, task: () => Promise<unknown>): Promise<void> {
  if (finished.has(name)) return Promise.resolve();
  return perRequest(`until-done:${name}`, () =>
    task().then(
      () => void finished.add(name),
      (err) => {
        resetPerRequest(`until-done:${name}`); // retry on the next call
        throw err;
      }
    )
  );
}
