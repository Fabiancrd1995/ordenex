import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { crearClienteServidor } from "@/lib/supabase/server";
import { diasParaDevolver, porDevolver } from "@/lib/devolucion-orden";
import { codigoOrden } from "@/lib/formato";
import { Aviso, Encabezado, Tarjeta } from "@/components/ui";
import { FormularioDevolucion } from "./formulario";

export const metadata: Metadata = { title: "Nueva devolución" };

export default async function NuevaDevolucion({ searchParams }: PageProps<"/devoluciones/nueva">) {
  await exigirPermiso("devoluciones.solicitar");
  const { orden } = await searchParams;
  if (typeof orden !== "string" || !/^[0-9a-f-]{36}$/i.test(orden)) notFound();

  const supabase = await crearClienteServidor();
  const [empresa, { data: o }, { data: previas }] = await Promise.all([
    obtenerEmpresa(),
    supabase
      .from("ordenes")
      .select("id, numero, estado, entregada_en, clientes(nombre), orden_items(id, descripcion, tipo, cantidad, total, productos(sku))")
      .eq("id", orden)
      .maybeSingle(),
    supabase.from("devoluciones").select("estado, devolucion_items(orden_item_id, cantidad)").eq("orden_id", orden),
  ]);
  if (!o) notFound();

  const quedan = diasParaDevolver(o.entregada_en, empresa.dias_devolucion);
  const lineas = porDevolver(
    (o.orden_items as unknown as { id: number; descripcion: string; tipo: string; cantidad: number; total: number; productos: { sku: string } | null }[]).sort((a, b) => a.id - b.id),
    previas ?? [],
  );
  const cliente = (o.clientes as unknown as { nombre: string } | null)?.nombre;
  const impedimento =
    o.estado !== "entregada"
      ? "Solo se puede devolver una orden entregada."
      : quedan < 0
        ? `El plazo para devolver esta orden (${empresa.dias_devolucion} días) ya venció.`
        : lineas.every((l) => l.disponible === 0)
          ? "Esta orden no tiene productos por devolver."
          : null;

  return (
    <>
      <Link href={`/ordenes/${o.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Orden {codigoOrden(o.numero)}
      </Link>
      <Encabezado
        titulo="Nueva orden de devolución"
        descripcion={[codigoOrden(o.numero), cliente, !impedimento && (quedan === 0 ? "hoy vence el plazo" : `quedan ${quedan} de ${empresa.dias_devolucion} días`)].filter(Boolean).join(" · ")}
      />
      {impedimento ? (
        <Aviso>{impedimento}</Aviso>
      ) : (
        <Tarjeta titulo="¿Qué devuelve el cliente?" descripcion="Elige solo lo que devuelve; el resto de la venta sigue igual." className="max-w-3xl">
          <FormularioDevolucion orden={o.id} lineas={lineas} />
        </Tarjeta>
      )}
    </>
  );
}
