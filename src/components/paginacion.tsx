import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { POR_PAGINA } from "@/lib/paginas";
import { cx } from "@/components/ui";

const estilo = "inline-flex items-center gap-1 rounded-lg border px-3 py-1.5";

/** Pie de las listas largas. No aparece si todo cabe en una página. */
export function Paginacion({
  pagina,
  total,
  enlace,
  porPagina = POR_PAGINA,
}: {
  pagina: number;
  total: number;
  enlace: (pagina: number) => string;
  porPagina?: number;
}) {
  const paginas = Math.ceil(total / porPagina);
  if (paginas <= 1) return null;
  const boton = (destino: number, activo: boolean, contenido: React.ReactNode) =>
    activo ? (
      <Link href={enlace(destino)} className={cx(estilo, "border-borde text-texto-suave hover:border-borde-fuerte hover:text-texto")}>
        {contenido}
      </Link>
    ) : (
      <span aria-disabled="true" className={cx(estilo, "border-borde text-texto-tenue opacity-50")}>
        {contenido}
      </span>
    );
  return (
    <nav aria-label="Páginas" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="tabular-nums text-texto-tenue">
        {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total}
      </span>
      <div className="flex items-center gap-2">
        {boton(pagina - 1, pagina > 1, <><ChevronLeft className="h-4 w-4" /> Anterior</>)}
        <span className="px-1 tabular-nums text-texto-suave">
          {pagina} / {paginas}
        </span>
        {boton(pagina + 1, pagina < paginas, <>Siguiente <ChevronRight className="h-4 w-4" /></>)}
      </div>
    </nav>
  );
}
