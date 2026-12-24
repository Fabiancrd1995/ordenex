import type { BaseCalculo } from "@/lib/calculo";
import { hoyLocal } from "@/lib/periodos";
import { ZONA } from "@/lib/formato";

type Linea = {
  id: number;
  producto_id: string;
  descripcion: string;
  tipo: string;
  cantidad: number;
  precio_unitario: number;
  descuento_pct: number;
  descuento_desde: number;
  total: number;
  productos: { sku: string } | null;
};
type Previa = {
  estado: string;
  devolucion_items: {
    orden_item_id: number;
    cantidad: number;
    valor: number;
    buenas: number;
    ko_fabrica: number;
    ko_transporte: number;
    retiradas: number;
    protegidas: number | null;
    valor_aceptado: number | null;
  }[];
};

export const COLUMNAS_LINEA = "id, producto_id, descripcion, tipo, cantidad, precio_unitario, descuento_pct, descuento_desde, total, productos(sku)";
export const COLUMNAS_PREVIA = "devolucion_items(orden_item_id, cantidad, valor, buenas, ko_fabrica, ko_transporte, retiradas, protegidas, valor_aceptado)";
const ABIERTAS = ["solicitada", "aprobada", "en_revision", "en_decision"];

/** Días que quedan para devolver (0 = hoy es el último; negativo = vencido). La base de datos aplica la misma regla. */
export function diasParaDevolver(entregadaEn: string | null, plazo: number) {
  if (!entregadaEn) return -1;
  const entrega = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(entregadaEn));
  return plazo - Math.round((Date.parse(hoyLocal()) - Date.parse(entrega)) / 864e5);
}

/** Lo que pagó por una línea y lo que ya se le reconoció, para calcular cuánto vale devolver más. */
export function baseCalculo(l: Omit<Linea, "producto_id" | "tipo" | "descripcion" | "productos">, previas: Previa[]): BaseCalculo {
  const cerradas = previas.filter((d) => d.estado === "aceptada").flatMap((d) => d.devolucion_items.filter((v) => v.orden_item_id === l.id));
  const base = { vendidas: l.cantidad, precio: Number(l.precio_unitario), descuento: Number(l.descuento_pct), desde: l.descuento_desde, pagado: Number(l.total) };
  return cerradas.reduce(
    (b, v) => {
      const aceptadas = v.buenas + v.ko_fabrica + v.ko_transporte;
      return {
        ...b,
        antes_unidades: b.antes_unidades + aceptadas,
        antes_valor: b.antes_valor + Number(v.valor_aceptado ?? (Number(v.valor) * aceptadas) / v.cantidad),
        antes_protegidas: b.antes_protegidas + (v.protegidas ?? v.ko_fabrica + v.ko_transporte),
      };
    },
    { ...base, antes_unidades: 0, antes_valor: 0, antes_protegidas: 0 },
  );
}

/** Productos (no servicios) de una orden con lo que todavía se puede devolver de cada uno. */
export function porDevolver(lineas: Linea[], previas: Previa[]) {
  return lineas
    .filter((l) => l.tipo === "bien")
    .map((l) => {
      const suyas = (estados: (e: string) => boolean) => previas.filter((d) => estados(d.estado)).flatMap((d) => d.devolucion_items.filter((v) => v.orden_item_id === l.id));
      const usadas = suyas((e) => e !== "negada" && e !== "anulada").reduce((s, v) => s + v.cantidad - v.retiradas, 0);
      // Con descuento por cantidad el valor depende de lo que ya se devolvió: una devolución a la vez.
      const espera = l.descuento_desde > 1 && suyas((e) => ABIERTAS.includes(e)).length > 0;
      return {
        id: l.id,
        producto_id: l.producto_id,
        descripcion: l.descripcion,
        sku: l.productos?.sku ?? null,
        disponible: espera ? 0 : l.cantidad - usadas,
        espera,
        base: baseCalculo(l, previas),
      };
    });
}
export type LineaPorDevolver = ReturnType<typeof porDevolver>[number];
