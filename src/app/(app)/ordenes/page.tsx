import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { puedeVerEquipo, vendedoresAsignables } from "@/lib/comercial";
import { ESTADOS_ORDEN, codigoOrden, fecha, pesos, terminoBusqueda } from "@/lib/formato";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Boton, Encabezado, Entrada, Etiqueta, Selector, Tabla, Td, Th, Vacio, cx } from "@/components/ui";

export const metadata: Metadata = { title: "Órdenes de venta" };

type Fila = {
  id: string;
  numero: number;
  estado: string;
  total: number;
  creado_en: string;
  clientes: { nombre: string } | null;
  perfiles: { nombre_completo: string } | null;
  orden_items: { cantidad: number }[];
};

export default async function Ordenes({ searchParams }: PageProps<"/ordenes">) {
  const sesion = await exigirPermiso("ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas");
  const equipo = puedeVerEquipo(sesion, "ordenes");
  const sp = await searchParams;
  const estado = typeof sp.estado === "string" ? sp.estado : "todas";
  const vendedor = typeof sp.vendedor === "string" ? sp.vendedor : "";
  const q = terminoBusqueda(typeof sp.q === "string" ? sp.q : "");

  const pagina = leerPagina(sp.pagina);

  const supabase = await crearClienteServidor();
  const numero = Number(q.replace(/\D/g, ""));
  const porCliente = q !== "" && !numero;
  // Misma búsqueda para la lista y para los conteos de las pestañas.
  const buscar = (columnas: string, soloContar = false) => {
    let c = supabase.from("ordenes").select(columnas, { count: "exact", head: soloContar });
    if (vendedor) c = c.eq("vendedor_id", vendedor);
    if (q && numero) c = c.eq("numero", numero);
    if (porCliente) c = c.ilike("clientes.nombre", `%${q}%`);
    return c;
  };
  const clientes = porCliente ? "clientes!inner(nombre)" : "clientes(nombre)";
  let lista = buscar(`id, numero, estado, total, creado_en, ${clientes}, perfiles!ordenes_vendedor_id_fkey(nombre_completo), orden_items(cantidad)`);
  if (estado !== "todas") lista = lista.eq("estado", estado);

  const estados = Object.keys(ESTADOS_ORDEN);
  const [{ data }, vendedores, ...conteos] = await Promise.all([
    lista.order("creado_en", { ascending: false }).order("numero", { ascending: false }).range(...tramo(pagina)),
    equipo ? vendedoresAsignables(sesion) : Promise.resolve([]),
    ...estados.map((e) => buscar(porCliente ? "id, clientes!inner(nombre)" : "id", true).eq("estado", e)),
  ]);
  const enlace = (e: string, n = 1) =>
    `/ordenes?${new URLSearchParams({ estado: e, ...(vendedor ? { vendedor } : {}), ...(q ? { q } : {}), ...(n > 1 ? { pagina: String(n) } : {}) })}`;
  if (pagina > 1 && !data?.length) redirect(enlace(estado));
  const filas = (data ?? []) as unknown as Fila[];
  const cuantas = new Map(estados.map((e, i) => [e, conteos[i].count ?? 0]));
  const pendientes = cuantas.get("pendiente_aprobacion") ?? 0;

  const pestanas = [
    { k: "todas", t: "Todas", n: [...cuantas.values()].reduce((s, n) => s + n, 0) },
    ...Object.entries(ESTADOS_ORDEN).map(([k, v]) => ({ k, t: v.texto, n: cuantas.get(k) ?? 0 })),
  ];

  return (
    <>
      <Encabezado
        titulo="Órdenes de venta"
        descripcion={equipo ? "Órdenes de tu equipo." : "Tus órdenes de venta."}
        acciones={
          tiene(sesion, "ordenes.crear") && (
            <Link href="/ordenes/nueva">
              <Boton>
                <Plus className="h-4 w-4" /> Nueva orden
              </Boton>
            </Link>
          )
        }
      />

      {pendientes > 0 && tiene(sesion, "ordenes.aprobar_descuento") && estado !== "pendiente_aprobacion" && (
        <Link
          href={enlace("pendiente_aprobacion")}
          className="mb-4 block rounded-lg border border-alerta/30 bg-alerta/10 px-4 py-2.5 text-sm text-alerta hover:bg-alerta/15"
        >
          {pendientes} orden(es) esperan tu aprobación de descuento →
        </Link>
      )}

      <div className="mb-4 flex flex-wrap gap-1.5">
        {pestanas
          .filter((p) => p.k === "todas" || p.n > 0 || p.k === estado)
          .map((p) => (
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
          <Entrada name="q" defaultValue={q} placeholder="Número de orden o nombre del cliente" className="pl-9" />
        </div>
        {equipo ? (
          <Selector name="vendedor" defaultValue={vendedor}>
            <option value="">Todos los vendedores</option>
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
            <Th>Orden</Th>
            <Th>Cliente</Th>
            {equipo && <Th>Vendedor</Th>}
            <Th>Fecha</Th>
            <Th className="text-right">Unid.</Th>
            <Th className="text-right">Total</Th>
            <Th>Estado</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((o) => (
            <tr key={o.id} className="hover:bg-superficie-2/60">
              <Td>
                <Link href={`/ordenes/${o.id}`} className="whitespace-nowrap font-mono text-primario-claro hover:underline">
                  {codigoOrden(o.numero)}
                </Link>
              </Td>
              <Td>{o.clientes?.nombre ?? "—"}</Td>
              {equipo && <Td className="text-texto-suave">{o.perfiles?.nombre_completo ?? "—"}</Td>}
              <Td className="whitespace-nowrap text-texto-suave">{fecha(o.creado_en)}</Td>
              <Td className="text-right tabular-nums">{o.orden_items.reduce((s, i) => s + i.cantidad, 0)}</Td>
              <Td className="text-right font-medium tabular-nums">{pesos(o.total)}</Td>
              <Td>
                <Etiqueta tono={ESTADOS_ORDEN[o.estado]?.tono}>{ESTADOS_ORDEN[o.estado]?.texto}</Etiqueta>
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>No hay órdenes en esta vista.</Vacio>}
      <Paginacion pagina={pagina} total={pestanas.find((p) => p.k === estado)?.n ?? 0} enlace={(n) => enlace(estado, n)} />
    </>
  );
}
