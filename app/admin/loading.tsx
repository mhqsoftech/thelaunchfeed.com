/** The console's frame, shown while the server checks who is signed in. */
export default function Loading() {
  return (
    <div role="status" className="h-dvh bg-surface flex flex-col overflow-hidden">
      <span className="sr-only">Loading admin console</span>
      <div className="h-14 shrink-0 border-b border-hairline" />
      <div className="flex flex-1 min-h-0">
        <div className="hidden md:block w-60 shrink-0 border-r border-hairline" />
        <div className="flex-1 bg-void p-4 sm:p-6 lg:px-8 space-y-5 motion-safe:animate-pulse">
          <div className="h-12 w-64 rounded-2xl bg-raised" />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((n) => <div key={n} className="h-32 rounded-2xl bg-raised" />)}
          </div>
          <div className="h-64 rounded-2xl bg-raised" />
        </div>
      </div>
    </div>
  );
}
