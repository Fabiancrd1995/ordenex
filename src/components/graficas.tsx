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

/** Ventas acumuladas del mes (línea continua) frente al mes anterior (línea punteada). */
export function AcumuladoMes({
  actual,
  anterior,
  dias,
  nombres,
  formato,
}: {
  actual: number[]; // acumulado por día, hasta hoy
  anterior: number[]; // acumulado por día, mes completo
  dias: number; // días del mes en curso
  nombres: { actual: string; anterior: string };
  formato: (v: number) => string;
}) {
  const n = Math.max(dias, anterior.length);
  const max = Math.max(...actual, ...anterior, 0);
  if (max === 0) return <p className="py-10 text-center text-sm text-texto-tenue">Aún no hay ventas este mes ni el anterior.</p>;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const puntos = (serie: number[]) => serie.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const hoy = actual.length - 1;
  return (
    <figure
      role="img"
      aria-label={`Ventas acumuladas. ${nombres.actual}: ${formato(actual[hoy] ?? 0)} al día ${actual.length}. ${nombres.anterior}: ${formato(anterior.at(-1) ?? 0)} en todo el mes.`}
    >
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-texto-suave">
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2" style={{ borderColor: COLOR }} /> {nombres.actual}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-texto-tenue" /> {nombres.anterior}
          {!anterior.some((v) => v > 0) && " (sin ventas)"}
        </span>
      </div>
      <div className="flex gap-2">
        <div className="flex h-52 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-texto-tenue">
          <span className="-translate-y-1/2">{formato(max)}</span>
          <span>{formato(max / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52 border-b border-borde-fuerte">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-borde" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-borde" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              <polyline
                points={puntos(anterior)}
                fill="none"
                stroke="var(--color-texto-tenue)"
                strokeWidth={2}
                strokeDasharray="5 4"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={puntos(actual)}
                fill="none"
                stroke={COLOR}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {hoy >= 0 && (
              <span
                className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-superficie"
                style={{ left: `${x(hoy)}%`, top: `${y(actual[hoy])}%`, background: COLOR }}
              />
            )}
            <div className="absolute inset-0 flex">
              {Array.from({ length: n }, (_, i) => (
                <div key={i} className="group relative flex-1">
                  <div className="absolute inset-y-0 left-1/2 hidden border-l border-borde-fuerte group-hover:block" />
                  <div
                    className={`pointer-events-none absolute top-2 z-10 hidden whitespace-nowrap rounded-md border border-borde-fuerte bg-superficie-3 px-2.5 py-1.5 text-xs text-texto shadow-lg group-hover:block ${i < n / 2 ? "left-full ml-1" : "right-full mr-1"}`}
                  >
                    <div className="mb-0.5 text-texto-suave">Hasta el día {i + 1}</div>
                    {i <= hoy && (
                      <div className="tabular-nums">
                        {nombres.actual}: <span className="font-semibold">{formato(actual[i])}</span>
                      </div>
                    )}
                    {i < anterior.length && (
                      <div className="tabular-nums">
                        {nombres.anterior}: <span className="font-semibold">{formato(anterior[i])}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex text-[10px] tabular-nums text-texto-tenue">
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className="w-0 flex-1 text-center">
                {i === 0 || ((i + 1) % 5 === 0 && i + 1 <= 30) ? i + 1 : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
