import type { LineaPorDevolver } from "@/lib/devolucion-orden";
import { pesos } from "@/lib/formato";
import { Entrada } from "@/components/ui";

/** Lista de productos de la orden con la cantidad que devuelve de cada uno. */
export function LineasPorDevolver({
  lineas,
  cantidades,
  onCambiar,
}: {
  lineas: LineaPorDevolver[];
  cantidades: Record<number, number>;
  onCambiar: (id: number, cantidad: number) => void;
}) {
  return (
    <ul className="divide-y divide-borde rounded-lg border border-borde">
      {lineas.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm">{l.descripcion}</p>
            <p className="text-xs text-texto-tenue">
              {l.sku && <span className="font-mono">{l.sku} · </span>}
              pagó {pesos(l.base.pagado / l.base.vendidas)} c/u
              {l.base.desde > 1 && ` con descuento desde ${l.base.desde} unidades`}
            </p>
          </div>
          {l.disponible === 0 ? (
            <span className="text-sm text-texto-tenue">{l.espera ? "Espera a que se cierre la otra devolución" : "Ya está en otra devolución"}</span>
          ) : (
            <label className="flex items-center gap-2 whitespace-nowrap text-sm text-texto-suave">
              Devuelve
              <span className="w-20 shrink-0">
                <Entrada
                  type="number"
                  min={0}
                  max={l.disponible}
                  value={cantidades[l.id] ?? 0}
                  onChange={(e) => onCambiar(l.id, Math.max(0, Math.min(l.disponible, Math.trunc(Number(e.target.value)) || 0)))}
                  aria-label={`Cantidad que devuelve de ${l.descripcion}`}
                  className="text-right tabular-nums"
                />
              </span>
              <span className="w-10">de {l.disponible}</span>
            </label>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AvisoDescuento({ pierde }: { pierde: { descripcion: string; conserva: number }[] }) {
  if (pierde.length === 0) return null;
  return (
    <div className="rounded-lg border border-alerta/30 bg-alerta/10 px-3 py-2 text-sm text-alerta">
      {pierde.map((p) => (
        <p key={p.descripcion}>
          {p.descripcion}: se queda con {p.conserva} y pierde el descuento por cantidad.
        </p>
      ))}
      <p className="mt-1 text-xs">Si logística encuentra que llegó mal de fábrica o del transporte, no lo pierde.</p>
    </div>
  );
}
