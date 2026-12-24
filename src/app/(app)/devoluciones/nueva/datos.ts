import "server-only";
import { notFound } from "next/navigation";
import { COLUMNAS_LINEA, COLUMNAS_PREVIA, diasParaDevolver, porDevolver } from "@/lib/devolucion-orden";
import { obtenerEmpresa } from "@/lib/empresa";
import { codigoOrden } from "@/lib/formato";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Orden, líneas por devolver y, si no se puede, por qué. Lo usan la devolución y el cambio. */
export async function ordenPorDevolver(orden: unknown) {
  if (typeof orden !== "string" || !/^[0-9a-f-]{36}$/i.test(orden)) notFound();
  const supabase = await crearClienteServidor();
  const [empresa, { data: o }, { data: previas }] = await Promise.all([
    obtenerEmpresa(),
    supabase.from("ordenes").select(`id, numero, estado, entregada_en, clientes(nombre), orden_items(${COLUMNAS_LINEA})`).eq("id", orden).maybeSingle(),
    supabase.from("devoluciones").select(`estado, ${COLUMNAS_PREVIA}`).eq("orden_id", orden),
  ]);
  if (!o) notFound();

  const quedan = diasParaDevolver(o.entregada_en, empresa.dias_devolucion);
  const lineas = porDevolver((o.orden_items as unknown as Parameters<typeof porDevolver>[0]).sort((a, b) => a.id - b.id), previas ?? []);
  const impedimento =
    o.estado !== "entregada"
      ? "Solo se puede devolver una orden entregada."
      : quedan < 0
        ? `El plazo para devolver esta orden (${empresa.dias_devolucion} días) ya venció.`
        : lineas.every((l) => l.disponible === 0)
          ? "Esta orden no tiene productos por devolver."
          : null;
  const cliente = (o.clientes as unknown as { nombre: string } | null)?.nombre;
  const descripcion = [codigoOrden(o.numero), cliente, !impedimento && (quedan === 0 ? "hoy vence el plazo" : `quedan ${quedan} de ${empresa.dias_devolucion} días`)]
    .filter(Boolean)
    .join(" · ");
  return { id: o.id as string, codigo: codigoOrden(o.numero), lineas, impedimento, descripcion, diasReserva: empresa.dias_reserva };
}
