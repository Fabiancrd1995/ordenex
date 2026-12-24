import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Aviso, Encabezado } from "@/components/ui";
import type { ProductoVenta } from "../../../ordenes/nueva/editor";
import { ordenPorDevolver } from "../../nueva/datos";
import { FormularioCambio } from "./formulario";

export const metadata: Metadata = { title: "Nuevo cambio" };

export default async function NuevoCambio({ searchParams }: PageProps<"/devoluciones/cambios/nuevo">) {
  await exigirPermiso("devoluciones.solicitar");
  const supabase = await crearClienteServidor();
  const [o, { data }] = await Promise.all([
    ordenPorDevolver((await searchParams).orden),
    supabase.from("productos").select("id, sku, nombre, tipo, precio, stock, categorias(nombre)").eq("activo", true).eq("tipo", "bien").order("nombre"),
  ]);
  const productos: ProductoVenta[] = (data ?? []).map((p) => ({
    id: p.id,
    sku: p.sku,
    nombre: p.nombre,
    tipo: p.tipo,
    precio: Number(p.precio),
    stock: p.stock,
    categoria: (p.categorias as unknown as { nombre: string } | null)?.nombre ?? null,
    campanas: [], // en un cambio nada lleva descuento
  }));

  return (
    <>
      <Link href={`/ordenes/${o.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Orden {o.codigo}
      </Link>
      <Encabezado titulo="Nuevo cambio" descripcion={o.descripcion} />
      {o.impedimento ? <Aviso>{o.impedimento}</Aviso> : <FormularioCambio orden={o.id} lineas={o.lineas} productos={productos} diasReserva={o.diasReserva} />}
    </>
  );
}
