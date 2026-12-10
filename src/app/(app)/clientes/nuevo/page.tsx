import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioCliente } from "../formulario";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NuevoCliente() {
  await exigirPermiso("clientes.gestionar");
  return (
    <>
      <Link href="/clientes" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>
      <Encabezado titulo="Nuevo cliente" descripcion="Para ventas directas sin pasar por prospecto (ej. cliente en punto físico)." />
      <Tarjeta className="max-w-3xl">
        <FormularioCliente />
      </Tarjeta>
    </>
  );
}
