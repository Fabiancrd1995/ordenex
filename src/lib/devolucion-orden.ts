import { hoyLocal } from "@/lib/periodos";
import { ZONA } from "@/lib/formato";

type Linea = { id: number; descripcion: string; tipo: string; cantidad: number; total: number; productos: { sku: string } | null };
type Previa = { estado: string; devolucion_items: { orden_item_id: number; cantidad: number }[] };

/** Días que quedan para devolver (0 = hoy es el último; negativo = vencido). La base de datos aplica la misma regla. */
export function diasParaDevolver(entregadaEn: string | null, plazo: number) {
  if (!entregadaEn) return -1;
  const entrega = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(entregadaEn));
  return plazo - Math.round((Date.parse(hoyLocal()) - Date.parse(entrega)) / 864e5);
}

/** Productos (no servicios) de una orden con lo que todavía se puede devolver de cada uno. */
export function porDevolver(lineas: Linea[], previas: Previa[]) {
  const vigentes = previas.filter((d) => d.estado !== "negada" && d.estado !== "anulada").flatMap((d) => d.devolucion_items);
  return lineas
    .filter((l) => l.tipo === "bien")
    .map((l) => ({
      id: l.id,
      descripcion: l.descripcion,
      sku: l.productos?.sku ?? null,
      vendidas: l.cantidad,
      disponible: l.cantidad - vigentes.filter((v) => v.orden_item_id === l.id).reduce((s, v) => s + v.cantidad, 0),
      total: Number(l.total),
    }));
}
export type LineaPorDevolver = ReturnType<typeof porDevolver>[number];
