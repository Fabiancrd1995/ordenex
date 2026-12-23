import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirSesion } from "@/lib/auth";
import { COLUMNAS_NOTIFICACION, DIAS_GUARDADAS, aNotificacion } from "@/lib/notificaciones";
import { leerPagina, tramo } from "@/lib/paginas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Paginacion } from "@/components/paginacion";
import { Encabezado, Vacio, cx } from "@/components/ui";
import { ListaNotificaciones } from "./lista";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function Notificaciones({ searchParams }: PageProps<"/notificaciones">) {
  await exigirSesion();
  const sp = await searchParams;
  const sinLeer = sp.ver === "sin-leer";
  const pagina = leerPagina(sp.pagina);
  const enlace = (soloSinLeer: boolean, n = 1) => {
    const p = new URLSearchParams({ ...(soloSinLeer ? { ver: "sin-leer" } : {}), ...(n > 1 ? { pagina: String(n) } : {}) }).toString();
    return p ? `/notificaciones?${p}` : "/notificaciones";
  };

  const supabase = await crearClienteServidor();
  let consulta = supabase.from("notificaciones").select(COLUMNAS_NOTIFICACION, { count: "exact" });
  if (sinLeer) consulta = consulta.is("leida_en", null);
  const { data, count } = await consulta
    .order("creado_en", { ascending: false })
    .order("id", { ascending: false })
    .range(...tramo(pagina));
  if (pagina > 1 && !data?.length) redirect(enlace(sinLeer));
  const filas = (data ?? []).map(aNotificacion);

  return (
    <div className="max-w-3xl">
      <Encabezado titulo="Notificaciones" descripcion={`Tus avisos de los últimos ${DIAS_GUARDADAS} días.`} />
      <div className="mb-4 flex gap-1.5">
        {[
          { t: "Todas", s: false },
          { t: "Sin leer", s: true },
        ].map((p) => (
          <Link
            key={p.t}
            href={enlace(p.s)}
            aria-current={p.s === sinLeer ? "page" : undefined}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-sm transition",
              p.s === sinLeer ? "border-primario/50 bg-primario/15 text-texto" : "border-borde text-texto-suave hover:border-borde-fuerte",
            )}
          >
            {p.t}
          </Link>
        ))}
      </div>
      {filas.length ? <ListaNotificaciones filas={filas} /> : <Vacio>{sinLeer ? "No tienes notificaciones sin leer." : "No tienes notificaciones."}</Vacio>}
      <Paginacion pagina={pagina} total={count ?? 0} enlace={(n) => enlace(sinLeer, n)} />
    </div>
  );
}
