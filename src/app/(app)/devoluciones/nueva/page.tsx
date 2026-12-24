import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { Aviso, Encabezado, Tarjeta } from "@/components/ui";
import { ordenPorDevolver } from "./datos";
import { FormularioDevolucion } from "./formulario";

export const metadata: Metadata = { title: "Nueva devolución" };

export default async function NuevaDevolucion({ searchParams }: PageProps<"/devoluciones/nueva">) {
  await exigirPermiso("devoluciones.solicitar");
  const o = await ordenPorDevolver((await searchParams).orden);

  return (
    <>
      <Link href={`/ordenes/${o.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Orden {o.codigo}
      </Link>
      <Encabezado titulo="Nueva orden de devolución" descripcion={o.descripcion} />
      {o.impedimento ? (
        <Aviso>{o.impedimento}</Aviso>
      ) : (
        <Tarjeta titulo="¿Qué devuelve el cliente?" descripcion="Elige solo lo que devuelve; el resto de la venta sigue igual." className="max-w-3xl">
          <FormularioDevolucion orden={o.id} lineas={o.lineas} />
        </Tarjeta>
      )}
    </>
  );
}
