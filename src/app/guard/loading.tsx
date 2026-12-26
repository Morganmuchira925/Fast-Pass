export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="aspect-square animate-pulse rounded-3xl bg-slate-300" />
      <div className="h-16 animate-pulse rounded-2xl bg-slate-300" />
    </div>
  );
}
