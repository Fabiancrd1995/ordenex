// Gráficas ligeras en HTML/CSS (sin librerías). Una sola serie por gráfica, un solo color
// (el de la marca, ajustado al tema); los valores van en tinta de texto y cada barra
// muestra su dato al pasar el mouse.

const COLOR = "var(--color-primario-claro)";

type Dato = { etiqueta: string; valor: number; n?: number };

/** Columnas verticales (serie de tiempo). */
export function Columnas({
  datos,
  formato,
  etiquetaX,
  resumen,
}: {
  datos: Dato[];
  formato: (v: number) => string;
  etiquetaX: (e: string) => string;
  resumen: string; // descripción accesible
}) {
  const max = Math.max(...datos.map((d) => d.valor), 0);
  if (max === 0) return <p className="py-10 text-center text-sm text-texto-tenue">Sin ventas en el periodo.</p>;
  const iMax = datos.findIndex((d) => d.valor === max);
  const paso = Math.ceil(datos.length / 8); // etiquetas del eje X selectivas
  return (
    <figure role="img" aria-label={resumen}>
      <div className="flex items-baseline justify-between text-xs text-texto-tenue">
        <span>{formato(max)}</span>
      </div>
      <div className="relative mt-1 h-44 border-b border-borde-fuerte">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-borde" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-borde" />
        <div className="relative flex h-full items-end gap-[2px]">
          {datos.map((d, i) => (
            <div key={d.etiqueta} className="group relative flex h-full flex-1 items-end justify-center">
              <div
                className="w-full max-w-8 rounded-t transition-opacity group-hover:opacity-80"
                style={{ height: `${(d.valor / max) * 100}%`, minHeight: d.valor > 0 ? 2 : 0, background: COLOR }}
              />
              {i === iMax && datos.length <= 31 && (
                <span className="absolute -top-0 -translate-y-full pb-0.5 text-[10px] tabular-nums text-texto-suave">{formato(d.valor)}</span>
              )}
              <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border border-borde-fuerte bg-superficie-3 px-2 py-1 text-xs text-texto shadow-lg group-hover:block">
                <div className="text-texto-suave">{etiquetaX(d.etiqueta)}</div>
                <div className="font-semibold tabular-nums">{formato(d.valor)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-texto-tenue">
        {datos.map((d, i) => (
          <span key={d.etiqueta} className="flex-1 truncate text-center">
            {i % paso === 0 ? etiquetaX(d.etiqueta) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Barras horizontales para rankings. */
export function Barras({
  datos,
  formato,
  detalle,
  vacio = "Sin datos en el periodo.",
}: {
  datos: Dato[];
  formato: (v: number) => string;
  detalle?: (d: Dato) => string;
  vacio?: string;
}) {
  const max = Math.max(...datos.map((d) => d.valor), 0);
  if (max === 0) return <p className="py-6 text-center text-sm text-texto-tenue">{vacio}</p>;
  return (
    <ul className="space-y-2.5">
      {datos.map((d) => (
        <li key={d.etiqueta} className="group" title={`${d.etiqueta}: ${formato(d.valor)}${detalle ? ` · ${detalle(d)}` : ""}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-texto">{d.etiqueta}</span>
            <span className="shrink-0 tabular-nums text-texto-suave">
              {formato(d.valor)}
              {detalle && <span className="ml-1.5 text-xs text-texto-tenue">{detalle(d)}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-superficie-3">
            <div
              className="h-2 rounded-full transition-opacity group-hover:opacity-80"
              style={{ width: `${Math.max((d.valor / max) * 100, 1)}%`, background: COLOR }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Avance frente a una meta. */
export function Meta({ nombre, vendido, meta, formato }: { nombre: string; vendido: number; meta: number; formato: (v: number) => string }) {
  const pct = meta > 0 ? (vendido / meta) * 100 : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-texto">{nombre}</span>
        <span className="tabular-nums text-texto-suave">
          {formato(vendido)} <span className="text-texto-tenue">de {meta > 0 ? formato(meta) : "sin meta"}</span>
        </span>
      </div>
      <div className="h-2.5 rounded-full bg-superficie-3" title={`${pct.toFixed(1)}% de la meta`}>
        <div className="h-2.5 rounded-full" style={{ width: `${Math.min(pct, 100)}%`, background: COLOR }} />
      </div>
      <div className="mt-1 text-xs text-texto-tenue">{meta > 0 ? `${pct.toFixed(1)}% de la meta mensual` : "El administrador no ha definido meta"}</div>
    </div>
  );
}
