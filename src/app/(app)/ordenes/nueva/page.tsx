import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, UserPlus } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Boton, Encabezado, Selector, Tarjeta } from "@/components/ui";
import { EditorOrden, type ProductoVenta } from "./editor";

export const metadata: Metadata = { title: "Nueva orden" };

export default async function NuevaOrden({ searchParams }: PageProps<"/ordenes/nueva">) {
  const sesion = await exigirPermiso("ordenes.crear");
  const sp = await searchParams;
  const clienteId = typeof sp.cliente === "string" ? sp.cliente : "";
  const prospectoId = typeof sp.prospecto === "string" ? sp.prospecto : null;
  const supabase = await crearClienteServidor();

  const volver = (
    <Link href="/ordenes" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
      <ArrowLeft className="h-4 w-4" /> Órdenes
    </Link>
  );

  const cliente = clienteId
    ? (await supabase.from("clientes").select("id, nombre, tipo_documento, documento, telefono, direccion, ciudad").eq("id", clienteId).maybeSingle()).data
    : null;

  if (!cliente) {
    const { data: clientes } = await supabase.from("clientes").select("id, nombre, documento").order("nombre").limit(500);
    return (
      <>
        {volver}
        <Encabezado titulo="Nueva orden de venta" descripcion="Primero elige el cliente." />
        <Tarjeta className="max-w-xl">
          <form className="space-y-4">
            <Selector name="cliente" required defaultValue="">
              <option value="" disabled>
                Selecciona un cliente…
              </option>
              {(clientes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {c.documento ? ` — ${c.documento}` : ""}
                </option>
              ))}
            </Selector>
            <div className="flex flex-wrap gap-2">
              <Boton type="submit">Continuar</Boton>
              <Link href="/clientes/nuevo">
                <Boton type="button" variante="secundario">
                  <UserPlus className="h-4 w-4" /> Cliente nuevo
                </Boton>
              </Link>
            </div>
          </form>
        </Tarjeta>
      </>
    );
  }

  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  const [{ data: productos }, { data: tope }, prospecto, { data: campanas }] = await Promise.all([
    supabase.from("productos").select("id, sku, nombre, tipo, precio, stock, categoria_id, categorias(nombre)").eq("activo", true).order("nombre"),
    supabase.rpc("mi_tope_descuento"),
    prospectoId
      ? supabase.from("prospectos").select("id, producto_interes_id").eq("id", prospectoId).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("campanas")
      .select("nombre, descuento_pct, desde_unidades, grupo_id, producto_id, categoria_id")
      .eq("activa", true)
      .lte("inicia", hoy)
      .gte("termina", hoy),
  ]);
  // Campañas vigentes que aplican al grupo del vendedor (la base de datos vuelve a validarlo al guardar)
  const vigentes = (campanas ?? []).filter((c) => !c.grupo_id || c.grupo_id === sesion.grupoId);
  const campanasDe = (p: { id: string; categoria_id: string | null }) =>
    vigentes
      .filter((c) => (!c.producto_id || c.producto_id === p.id) && (!c.categoria_id || c.categoria_id === p.categoria_id))
      .sort((a, b) => Number(b.descuento_pct) - Number(a.descuento_pct))
      .map((c) => ({ nombre: c.nombre, pct: Number(c.descuento_pct), desde: c.desde_unidades }));

  const lista: ProductoVenta[] = (productos ?? []).map((p) => ({
    id: p.id,
    sku: p.sku,
    nombre: p.nombre,
    tipo: p.tipo,
    precio: Number(p.precio),
    stock: p.stock,
    categoria: (p.categorias as unknown as { nombre: string } | null)?.nombre ?? null,
    campanas: campanasDe(p),
  }));

  return (
    <>
      {volver}
      <Encabezado
        titulo="Nueva orden de venta"
        descripcion={`Cliente: ${cliente.nombre}${cliente.documento ? ` (${cliente.tipo_documento} ${cliente.documento})` : ""}${
          prospecto.data ? " · desde prospecto" : ""
        }`}
      />
      <Tarjeta>
        <EditorOrden
          clienteId={cliente.id}
          prospectoId={prospecto.data?.id ?? null}
          productos={lista}
          tope={Number(tope ?? 0)}
          direccion={cliente.direccion ?? ""}
          ciudad={cliente.ciudad ?? ""}
          productoSugerido={prospecto.data?.producto_interes_id ?? null}
        />
      </Tarjeta>
    </>
  );
}
