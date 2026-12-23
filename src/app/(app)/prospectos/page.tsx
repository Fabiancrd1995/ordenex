import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { filtroProspectos } from "@/lib/busqueda";
import { crearClienteServidor } from "@/lib/supabase/server";
import { vendedoresAsignables, puedeVerEquipo } from "@/lib/comercial";
import { ESTADOS_PROSPECTO, ORIGENES, fecha, terminoBusqueda } from "@/lib/formato";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Boton, Encabezado, Entrada, Etiqueta, Selector, Tabla, Td, Th, Vacio, cx } from "@/components/ui";

export const metadata: Metadata = { title: "Prospectos" };

type Fila = {
  id: string;
  nombre: string;
  telefono: string | null;
  ciudad: string | null;
  origen: string;
  estado: string;
  creado_en: string;
  vendedor_id: string | null;
  productos: { nombre: string } | null;
  perfiles: { nombre_completo: string } | null;
};

const ABIERTOS = ["nuevo", "contactado", "en_negociacion"];

export default async function Prospectos({ searchParams }: PageProps<"/prospectos">) {
  const sesion = await exigirPermiso("prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos");
  const equipo = puedeVerEquipo(sesion, "prospectos");
  const sp = await searchParams;
  const q = terminoBusqueda(typeof sp.q === "string" ? sp.q : "");
  const estado = typeof sp.estado === "string" ? sp.estado : "abiertos";
  const vendedor = typeof sp.vendedor === "string" ? sp.vendedor : "";
  const pagina = leerPagina(sp.pagina);

  const supabase = await crearClienteServidor();
  // Misma búsqueda para la lista y para los conteos de las pestañas.
  const buscar = (columnas: string, soloContar = false) => {
    let c = supabase.from("prospectos").select(columnas, { count: "exact", head: soloContar });
    if (q) c = c.or(filtroProspectos(q));
    if (vendedor === "sin") c = c.is("vendedor_id", null);
    else if (vendedor) c = c.eq("vendedor_id", vendedor);
    return c;
  };
  let lista = buscar("id, nombre, telefono, ciudad, origen, estado, creado_en, vendedor_id, productos(nombre), perfiles!prospectos_vendedor_id_fkey(nombre_completo)");
  if (estado === "abiertos") lista = lista.in("estado", ABIERTOS);
  else if (estado !== "todos") lista = lista.eq("estado", estado);

  const estados = Object.keys(ESTADOS_PROSPECTO);
  const [{ data }, vendedores, ...conteos] = await Promise.all([
    lista.order("creado_en", { ascending: false }).order("id").range(...tramo(pagina)),
    equipo ? vendedoresAsignables(sesion) : Promise.resolve([]),
    ...estados.map((e) => buscar("id", true).eq("estado", e)),
  ]);
  const enlace = (e: string, n = 1) =>
    `/prospectos?${new URLSearchParams({ ...(q ? { q } : {}), ...(vendedor ? { vendedor } : {}), estado: e, ...(n > 1 ? { pagina: String(n) } : {}) })}`;
  if (pagina > 1 && !data?.length) redirect(enlace(estado));
  const filas = (data ?? []) as unknown as Fila[];
  const cuantos = new Map(estados.map((e, i) => [e, conteos[i].count ?? 0]));
  const sumar = (xs: string[]) => xs.reduce((s, e) => s + (cuantos.get(e) ?? 0), 0);

  const pestanas = [
    { k: "abiertos", t: "Abiertos", n: sumar(ABIERTOS) },
    ...Object.entries(ESTADOS_PROSPECTO).map(([k, v]) => ({ k, t: v.texto, n: cuantos.get(k) ?? 0 })),
    { k: "todos", t: "Todos", n: sumar(estados) },
  ];

  return (
    <>
      <Encabezado
        titulo="Prospectos"
        descripcion={equipo ? "Interesados de tu equipo y su seguimiento." : "Tus interesados y su seguimiento."}
        acciones={
          tiene(sesion, "prospectos.crear") && (
            <Link href="/prospectos/nuevo">
              <Boton>
                <Plus className="h-4 w-4" /> Nuevo prospecto
              </Boton>
            </Link>
          )
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {pestanas.map((p) => (
          <Link
            key={p.k}
            href={enlace(p.k)}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-sm transition",
              estado === p.k ? "border-primario/50 bg-primario/15 text-texto" : "border-borde text-texto-suave hover:border-borde-fuerte",
            )}
          >
            {p.t} <span className="ml-1 tabular-nums text-texto-tenue">{p.n}</span>
          </Link>
        ))}
      </div>

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px_auto]">
        <input type="hidden" name="estado" value={estado} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-texto-tenue" />
          <Entrada name="q" defaultValue={q} placeholder="Buscar por nombre, teléfono o correo" className="pl-9" />
        </div>
        {equipo ? (
          <Selector name="vendedor" defaultValue={vendedor}>
            <option value="">Todos los vendedores</option>
            <option value="sin">Sin asignar</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Selector>
        ) : (
          <span />
        )}
        <Boton variante="secundario" type="submit">
          Buscar
        </Boton>
      </form>

      <Tabla>
        <thead>
          <tr>
            <Th>Prospecto</Th>
            <Th>Interés</Th>
            <Th>Origen</Th>
            <Th>Estado</Th>
            {equipo && <Th>Vendedor</Th>}
            <Th>Registrado</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => (
            <tr key={p.id} className="hover:bg-superficie-2/60">
              <Td>
                <Link href={`/prospectos/${p.id}`} className="font-medium hover:text-primario-claro">
                  {p.nombre}
                </Link>
                <span className="block text-xs text-texto-tenue">
                  {[p.telefono, p.ciudad].filter(Boolean).join(" · ") || "—"}
                </span>
              </Td>
              <Td className="text-texto-suave">{p.productos?.nombre ?? "—"}</Td>
              <Td className="text-texto-suave">{ORIGENES[p.origen] ?? p.origen}</Td>
              <Td>
                <Etiqueta tono={ESTADOS_PROSPECTO[p.estado]?.tono}>{ESTADOS_PROSPECTO[p.estado]?.texto ?? p.estado}</Etiqueta>
              </Td>
              {equipo && (
                <Td className="text-texto-suave">{p.perfiles?.nombre_completo ?? <Etiqueta tono="alerta">Sin asignar</Etiqueta>}</Td>
              )}
              <Td className="whitespace-nowrap text-texto-suave">{fecha(p.creado_en, false)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>No hay prospectos en esta vista.</Vacio>}
      <Paginacion pagina={pagina} total={pestanas.find((p) => p.k === estado)?.n ?? 0} enlace={(n) => enlace(estado, n)} />
    </>
  );
}
