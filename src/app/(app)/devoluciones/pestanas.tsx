import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/server";
import { CAMBIOS_ABIERTOS } from "@/lib/cambios";
import { ESTADOS_ABIERTOS } from "@/lib/devoluciones";
import { cx } from "@/components/ui";

export const VISTAS = [
  { k: "abiertas", t: "Abiertas" },
  { k: "solicitada", t: "Por aprobar" },
  { k: "aprobada", t: "Por recibir" },
  { k: "en_revision", t: "En reacondicionamiento" },
  { k: "regreso", t: "Por regresar al cliente" },
  { k: "cerradas", t: "Cerradas" },
] as const;
export type Vista = (typeof VISTAS)[number]["k"];

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Misma condición para la lista y para el número de cada pestaña. */
export function devolucionesDe(supabase: Cliente, vista: Vista, columnas: string, soloContar = false) {
  const q = supabase.from("devoluciones").select(columnas, { count: "exact", head: soloContar });
  if (vista === "abiertas") return q.or(`estado.in.(${ESTADOS_ABIERTOS.join(",")}),regreso.eq.pendiente`);
  if (vista === "regreso") return q.eq("regreso", "pendiente");
  if (vista === "cerradas") return q.in("estado", ["aceptada", "no_aceptada", "retirada", "negada", "anulada"]);
  if (vista === "solicitada") return q.eq("estado", vista).is("cambio_id", null); // las de un cambio se aprueban en el cambio
  return q.eq("estado", vista);
}

export async function Pestanas({ actual }: { actual: Vista | "ko" | "cambios" }) {
  const supabase = await crearClienteServidor();
  const [cambios, ko, ...conteos] = await Promise.all([
    supabase.from("cambios").select("id", { count: "exact", head: true }).in("estado", CAMBIOS_ABIERTOS),
    supabase.from("productos_ko").select("id", { count: "exact", head: true }).eq("estado", "pendiente"),
    ...VISTAS.map((v) => devolucionesDe(supabase, v.k, "id", true)),
  ]);
  const todas = [
    ...VISTAS.map((v, i) => ({ ...v, href: `/devoluciones?ver=${v.k}`, n: conteos[i].count ?? 0 })),
    { k: "cambios", t: "Cambios", href: "/devoluciones/cambios", n: cambios.count ?? 0 },
    { k: "ko", t: "KO por resolver", href: "/devoluciones/ko", n: ko.count ?? 0 },
  ];
  return (
    <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Vistas de devoluciones">
      {todas
        .filter((p) => ["abiertas", "cerradas", "cambios", "ko", actual].includes(p.k) || p.n > 0)
        .map((p) => (
          <Link
            key={p.k}
            href={p.href}
            aria-current={p.k === actual ? "page" : undefined}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-sm transition",
              actual === p.k ? "border-primario/50 bg-primario/15 text-texto" : "border-borde text-texto-suave hover:border-borde-fuerte",
            )}
          >
            {p.t} <span className="ml-1 tabular-nums text-texto-tenue">{p.n}</span>
          </Link>
        ))}
    </nav>
  );
}
