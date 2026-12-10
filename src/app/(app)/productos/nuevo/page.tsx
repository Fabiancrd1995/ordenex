import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioProducto } from "../formularios";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NuevoProducto() {
  const sesion = await exigirPermiso("productos.gestionar");
  const supabase = await crearClienteServidor();
  const { data: categorias } = await supabase.from("categorias").select("id, nombre").eq("activo", true).order("nombre");
  return (
    <>
      <Link href="/productos" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Productos
      </Link>
      <Encabezado titulo="Nuevo producto o servicio" />
      <Tarjeta className="max-w-4xl">
        <FormularioProducto categorias={categorias ?? []} puedeComision={tiene(sesion, "comisiones.configurar")} />
      </Tarjeta>
    </>
  );
}
