/**
 * Loads a `dynamic()` component through the retry in lib/script-recovery.ts, so a
 * file missing for a few seconds after a deploy doesn't replace the page with an
 * error. Keep the `import()` inline in the call: the bundler looks for it there.
 */
export function retryImport<T>(load: () => Promise<T>): Promise<T> {
  const retry = typeof window === "undefined"
    ? undefined
    : (window as { __tlfRetryImport?: (load: () => Promise<T>) => Promise<T> }).__tlfRetryImport;
  return retry ? retry(load) : load();
}
