import { fecha, type Tono } from "@/lib/formato";
import { cx } from "@/components/ui";

const puntos: Record<Tono, string> = {
  neutro: "bg-texto-tenue",
  primario: "bg-primario-claro",
  violeta: "bg-violeta-claro",
  exito: "bg-exito",
  alerta: "bg-alerta",
  peligro: "bg-peligro",
  info: "bg-info",
};

export type Evento = { id: string; titulo: string; texto?: string | null; fecha: string; autor?: string | null; tono?: Tono };

export function LineaTiempo({ eventos }: { eventos: Evento[] }) {
  if (eventos.length === 0) return <p className="text-sm text-texto-tenue">Sin registros todavía.</p>;
  return (
    <ol className="relative space-y-5 border-l border-borde pl-5">
      {eventos.map((e) => (
        <li key={e.id} className="relative">
          <span className={cx("absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-superficie", puntos[e.tono ?? "primario"])} />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium">{e.titulo}</p>
            <p className="text-xs text-texto-tenue">
              {fecha(e.fecha)}
              {e.autor ? ` · ${e.autor}` : ""}
            </p>
          </div>
          {e.texto && <p className="mt-0.5 whitespace-pre-line text-sm text-texto-suave">{e.texto}</p>}
        </li>
      ))}
    </ol>
  );
}
