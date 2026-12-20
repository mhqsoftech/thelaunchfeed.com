export default function Loading() {
  return (
    <div role="status" className="w-full max-w-4xl mx-auto min-h-[65vh] space-y-5 py-2 motion-safe:animate-pulse">
      <span className="sr-only">Loading page</span>
      <div className="h-3 w-24 rounded-full bg-signal/20" />
      <div className="h-8 w-2/3 rounded-lg bg-raised" />
      <div className="h-4 w-4/5 rounded-lg bg-raised" />
      <div className="divide-y divide-hairline rounded-2xl bg-card border border-hairline">
        {[1, 2, 3, 4, 5].map(row => (
          <div key={row} className="flex items-center gap-4 p-5">
            <div className="size-12 rounded-xl bg-raised" />
            <div className="flex-1 space-y-3">
              <div className="h-4 w-1/3 rounded-md bg-raised" />
              <div className="h-3 w-3/4 rounded-md bg-raised" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
