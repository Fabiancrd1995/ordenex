/** Silueta de la página mientras llegan los datos. */
export default function Cargando() {
  return (
    <div role="status" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Cargando…</span>
      <div className="mb-6 space-y-2.5">
        <div className="h-7 w-56 rounded-lg bg-superficie-3" />
        <div className="h-4 w-80 max-w-full rounded bg-superficie-2" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-borde bg-superficie" />
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-borde bg-superficie">
        <div className="h-11 border-b border-borde bg-superficie-2" />
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="flex items-center gap-6 border-b border-borde/60 px-4 py-4 last:border-0">
            <div className="h-4 w-24 rounded bg-superficie-3" />
            <div className="h-4 flex-1 rounded bg-superficie-2" />
            <div className="hidden h-4 w-28 rounded bg-superficie-2 sm:block" />
            <div className="h-4 w-20 rounded bg-superficie-3" />
          </div>
        ))}
      </div>
    </div>
  );
}
