export function Skeleton({ list }: { list?: boolean }) {
  return (
    <div aria-busy="true" aria-label="読み込み中" className="space-y-3">
      <p className="text-sm text-muted">読み込み中…</p>
      {(list ? [0, 1, 2] : [0, 1]).map((i) => (
        <div key={i} className={`animate-pulse rounded-2xl bg-line/60 ${list ? "h-16" : "h-36"}`} />
      ))}
    </div>
  );
}
