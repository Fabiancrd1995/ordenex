import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { codigoOrden, fecha, pesos } from "@/lib/formato";
import { Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { FormularioInventario, FormularioProducto } from "../formularios";

export const metadata: Metadata = { title: "Producto" };

const TIPOS_MOV: Record<string, string> = {
  entrada: "Entrada",
  salida: "Salida",
  ajuste: "Ajuste",
  venta: "Venta",
  devolucion: "Devolución",
};

export default async function DetalleProducto({ params }: PageProps<"/productos/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso("productos.ver");
  const supabase = await crearClienteServidor();
  const { data: producto } = await supabase
    .from("productos")
    .select("id, sku, nombre, descripcion, categoria_id, tipo, precio, costo, stock, stock_minimo, comision_pct, activo, categorias(nombre)")
    .eq("id", id)
    .maybeSingle();
  if (!producto) notFound();

  const puedeGestionar = tiene(sesion, "productos.gestionar");
  const verInventario = tiene(sesion, "inventario.ver");
  const [{ data: categorias }, { data: movimientos }] = await Promise.all([
    supabase.from("categorias").select("id, nombre").order("nombre"),
    verInventario
      ? supabase
          .from("movimientos_inventario")
          .select("id, tipo, cantidad, stock_final, motivo, creado_en, perfiles(nombre_completo), ordenes(id, numero)")
          .eq("producto_id", id)
          .order("creado_en", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [] }),
  ]);
  const esBien = producto.tipo === "bien";
  const bajo = esBien && producto.stock <= producto.stock_minimo;
  const categoria = (producto.categorias as unknown as { nombre: string } | null)?.nombre;

  return (
    <>
      <Link href="/productos" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Productos
      </Link>
      <Encabezado
        titulo={producto.nombre}
        descripcion={`${producto.sku}${categoria ? " · " + categoria : ""}`}
        acciones={
          <div className="flex items-center gap-2">
            {!esBien && <Etiqueta tono="violeta">Servicio</Etiqueta>}
            {!producto.activo && <Etiqueta tono="peligro">Inactivo</Etiqueta>}
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-borde bg-superficie p-5">
          <p className="text-sm text-texto-suave">Precio de venta</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{pesos(producto.precio)}</p>
        </div>
        <div className="rounded-xl border border-borde bg-superficie p-5">
          <p className="text-sm text-texto-suave">Stock disponible</p>
          <p className={`mt-2 text-2xl font-semibold tabular-nums ${bajo ? "text-alerta" : ""}`}>
            {esBien ? producto.stock : "N/A"}
          </p>
          {esBien && <p className="text-xs text-texto-tenue">Mínimo: {producto.stock_minimo}</p>}
        </div>
        <div className="rounded-xl border border-borde bg-superficie p-5">
          <p className="text-sm text-texto-suave">Comisión del vendedor</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{Number(producto.comision_pct)}%</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {puedeGestionar ? (
            <Tarjeta titulo="Datos del producto">
              <FormularioProducto
                producto={{ ...producto, precio: Number(producto.precio), costo: Number(producto.costo), comision_pct: Number(producto.comision_pct) }}
                categorias={categorias ?? []}
                puedeComision={tiene(sesion, "comisiones.configurar")}
              />
            </Tarjeta>
          ) : (
            producto.descripcion && (
              <Tarjeta titulo="Descripción">
                <p className="whitespace-pre-line text-sm text-texto-suave">{producto.descripcion}</p>
              </Tarjeta>
            )
          )}

          {verInventario && esBien && (
            <Tarjeta titulo="Movimientos de inventario" descripcion="Últimos 50 movimientos">
              {(movimientos ?? []).length === 0 ? (
                <Vacio>Sin movimientos todavía.</Vacio>
              ) : (
                <Tabla>
                  <thead>
                    <tr>
                      <Th>Fecha</Th>
                      <Th>Tipo</Th>
                      <Th className="text-right">Cantidad</Th>
                      <Th className="text-right">Stock final</Th>
                      <Th>Motivo</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {(movimientos ?? []).map((m) => {
                      const orden = m.ordenes as unknown as { id: string; numero: number } | null;
                      const quien = (m.perfiles as unknown as { nombre_completo: string } | null)?.nombre_completo;
                      return (
                        <tr key={m.id}>
                          <Td className="whitespace-nowrap text-texto-suave">{fecha(m.creado_en)}</Td>
                          <Td>{TIPOS_MOV[m.tipo] ?? m.tipo}</Td>
                          <Td className={`text-right tabular-nums ${m.cantidad < 0 ? "text-peligro" : "text-exito"}`}>
                            {m.cantidad > 0 ? "+" : ""}
                            {m.cantidad}
                          </Td>
                          <Td className="text-right tabular-nums">{m.stock_final}</Td>
                          <Td className="text-texto-suave">
                            {orden ? (
                              <Link href={`/ordenes/${orden.id}`} className="text-primario-claro hover:underline">
                                {codigoOrden(orden.numero)}
                              </Link>
                            ) : (
                              m.motivo
                            )}
                            {quien && <span className="block text-xs text-texto-tenue">{quien}</span>}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Tabla>
              )}
            </Tarjeta>
          )}
        </div>

        {esBien && tiene(sesion, "inventario.ajustar") && (
          <Tarjeta titulo="Registrar movimiento" className="h-fit">
            <FormularioInventario productoId={producto.id} stock={producto.stock} />
          </Tarjeta>
        )}
      </div>
    </>
  );
}
