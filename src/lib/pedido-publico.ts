import "server-only";
import { headers } from "next/headers";
import type { CSSProperties } from "react";
import { z } from "zod";
import type { Empresa } from "@/lib/empresa";
import { crearClienteAdmin } from "@/lib/supabase/server";
import { TEMAS, variablesTema } from "@/lib/tema";

/** Dirección pública del pedido: es lo que lleva el código QR del comprobante. */
export async function enlacePedido(id: string) {
  const produccion = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (produccion) return `https://${produccion}/pedido/${id}`;
  return `http://${(await headers()).get("host") ?? "localhost:3000"}/pedido/${id}`;
}

export type PedidoPublico = {
  numero: number;
  estado: string;
  total: number;
  creado_en: string;
  confirmada_en: string | null;
  preparacion_en: string | null;
  despachada_en: string | null;
  entregada_en: string | null;
  requiere_envio: boolean;
  transportadora: string | null;
  guia: string | null;
  unidades: number;
};

/**
 * Lo único que ve quien escanea el QR sin iniciar sesión.
 * Usa la clave secreta porque no hay usuario: por eso la lista de columnas es fija y NO incluye
 * datos del cliente, dirección, notas, vendedor, motivos ni productos. No agregar columnas a la ligera.
 */
export async function consultarPedido(id: string): Promise<PedidoPublico | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { data, error } = await crearClienteAdmin()
    .from("ordenes")
    .select("numero, estado, total, creado_en, confirmada_en, preparacion_en, despachada_en, entregada_en, requiere_envio, transportadora, guia, orden_items(cantidad)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("No se pudo consultar el pedido");
  if (!data) return null;
  const { orden_items, ...pedido } = data;
  return { ...pedido, unidades: orden_items.reduce((s, i) => s + i.cantidad, 0) };
}

/** Documentos y páginas para clientes: siempre en claro, con el color de marca de la empresa. */
export function estiloDocumento(empresa: Empresa): CSSProperties {
  const propio = variablesTema(empresa.tema, empresa.color_marca);
  return {
    ...variablesTema("claro", empresa.color_marca ?? TEMAS[empresa.tema].marca),
    "--marca-1": propio["--marca-1"],
    "--marca-2": propio["--marca-2"],
    "--marca-3": propio["--marca-3"],
  } as CSSProperties;
}
