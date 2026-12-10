import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { pesos, terminoBusqueda } from "@/lib/formato";
import { Boton, Encabezado, Entrada, Etiqueta, Selector, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { FormularioCategoria } from "./formularios";

export const metadata: Metadata = { title: "Productos e inventario" };

type Fila = {
  id: string;
  sku: string;
  nombre: string;
  tipo: string;
  precio: number;
  stock: number;
  stock_minimo: number;
  activo: boolean;
  categorias: { nombre: string } | null;
};

export default async function Productos({ searchParams }: PageProps<"/productos">) {
  const sesion = await exigirPermiso("productos.ver");
  const puedeGestionar = tiene(sesion, "productos.gestionar");
  const sp = await searchParams;
  const q = terminoBusqueda(typeof sp.q === "string" ? sp.q : "");
  const cat = typeof sp.cat === "string" ? sp.cat : "";
  const filtro = typeof sp.filtro === "string" ? sp.filtro : "";

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("productos")
    .select("id, sku, nombre, tipo, precio, stock, stock_minimo, activo, categorias(nombre)")
    .order("nombre");
  if (q) consulta = consulta.or(`nombre.ilike.%${q}%,sku.ilike.%${q}%`);
  if (cat) consulta = consulta.eq("categoria_id", cat);
  if (filtro === "servicios") consulta = consulta.eq("tipo", "servicio");
  if (filtro === "inactivos") consulta = consulta.eq("activo", false);
  else consulta = consulta.eq("activo", true);

  const [{ data }, { data: categorias }] = await Promise.all([
    consulta,
    supabase.from("categorias").select("id, nombre").order("nombre"),
  ]);
  let filas = (data ?? []) as unknown as Fila[];
  if (filtro === "bajo") filas = filas.filter((p) => p.tipo === "bien" && p.stock <= p.stock_minimo);
  const bajos = (data as unknown as Fila[] | null)?.filter((p) => p.tipo === "bien" && p.stock <= p.stock_minimo).length ?? 0;

  return (
    <>
      <Encabezado
        titulo="Productos e inventario"
        descripcion="Catálogo de bienes y servicios, precios y existencias."
        acciones={
          puedeGestionar && (
            <Link href="/productos/nuevo">
              <Boton>
                <Plus className="h-4 w-4" /> Nuevo producto
              </Boton>
            </Link>
          )
        }
      />

      {bajos > 0 && filtro !== "bajo" && (
        <Link
          href="/productos?filtro=bajo"
          className="mb-4 flex items-center gap-2 rounded-lg border border-alerta/30 bg-alerta/10 px-4 py-2.5 text-sm text-alerta hover:bg-alerta/15"
        >
          <AlertTriangle className="h-4 w-4" /> {bajos} producto(s) en o por debajo del stock mínimo. Ver lista →
        </Link>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_260px]">
        <div>
          <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_180px_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-texto-tenue" />
              <Entrada name="q" defaultValue={q} placeholder="Buscar por nombre o SKU" className="pl-9" />
            </div>
            <Selector name="cat" defaultValue={cat}>
              <option value="">Todas las categorías</option>
              {(categorias ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Selector>
            <Selector name="filtro" defaultValue={filtro}>
              <option value="">Activos</option>
              <option value="bajo">Stock bajo</option>
              <option value="servicios">Solo servicios</option>
              <option value="inactivos">Inactivos</option>
            </Selector>
            <Boton variante="secundario" type="submit">
              Filtrar
            </Boton>
          </form>

          <Tabla>
            <thead>
              <tr>
                <Th>SKU</Th>
                <Th>Producto</Th>
                <Th>Categoría</Th>
                <Th className="text-right">Precio</Th>
                <Th className="text-right">Stock</Th>
              </tr>
            </thead>
            <tbody>
              {filas.map((p) => {
                const bajo = p.tipo === "bien" && p.stock <= p.stock_minimo;
                return (
                  <tr key={p.id} className="hover:bg-superficie-2/60">
                    <Td className="font-mono text-xs text-texto-suave">{p.sku}</Td>
                    <Td>
                      <Link href={`/productos/${p.id}`} className="font-medium hover:text-primario-claro">
                        {p.nombre}
                      </Link>
                      {p.tipo === "servicio" && (
                        <span className="ml-2">
                          <Etiqueta tono="violeta">Servicio</Etiqueta>
                        </span>
                      )}
                    </Td>
                    <Td className="text-texto-suave">{p.categorias?.nombre ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{pesos(p.precio)}</Td>
                    <Td className="text-right tabular-nums">
                      {p.tipo === "servicio" ? (
                        <span className="text-texto-tenue">N/A</span>
                      ) : (
                        <Etiqueta tono={p.stock === 0 ? "peligro" : bajo ? "alerta" : "exito"}>{p.stock}</Etiqueta>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Tabla>
          {filas.length === 0 && <Vacio>No hay productos que coincidan.</Vacio>}
        </div>

        <Tarjeta titulo="Categorías">
          <ul className="mb-4 space-y-1 text-sm">
            {(categorias ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/productos?cat=${c.id}`} className="text-texto-suave hover:text-texto">
                  {c.nombre}
                </Link>
              </li>
            ))}
            {(categorias ?? []).length === 0 && <li className="text-texto-tenue">Sin categorías</li>}
          </ul>
          {puedeGestionar && <FormularioCategoria />}
        </Tarjeta>
      </div>
    </>
  );
}
