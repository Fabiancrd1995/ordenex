"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { textoError } from "@/lib/formato";

export type EstadoOrden = { error?: string; ok?: string; id?: string } | undefined;

const esquemaOrden = z.object({
  cliente_id: z.string().uuid("Selecciona el cliente"),
  prospecto_id: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
  notas: z.string().trim().max(1000).optional(),
  direccion: z.string().trim().max(200).optional(),
  ciudad: z.string().trim().max(60).optional(),
  items: z
    .array(
      z.object({
        producto_id: z.string().uuid("Selecciona el producto en cada línea"),
        cantidad: z.coerce.number().int("La cantidad debe ser entera").min(1, "La cantidad mínima es 1").max(10000),
        descuento_pct: z.coerce.number().min(0, "El descuento no puede ser negativo").max(100, "El descuento máximo es 100%"),
      }),
    )
    .min(1, "Agrega al menos un producto")
    .max(50),
});

export async function crearOrden(_: EstadoOrden, f: FormData): Promise<EstadoOrden> {
  try {
    await autorizarAccion("ordenes.crear");
    let items: unknown;
    try {
      items = JSON.parse(String(f.get("items") ?? "[]"));
    } catch {
      return { error: "Las líneas de la orden no son válidas." };
    }
    const r = esquemaOrden.safeParse({
      cliente_id: f.get("cliente_id"),
      prospecto_id: f.get("prospecto_id"),
      notas: f.get("notas") ?? "",
      direccion: f.get("direccion") ?? "",
      ciudad: f.get("ciudad") ?? "",
      items,
    });
    if (!r.success) return { error: primerError(r.error) };

    const supabase = await crearClienteServidor();
    // Precios, topes, stock y totales se calculan en la base de datos (no se confía en el navegador).
    const { data, error } = await supabase.rpc("crear_orden", {
      p_cliente: r.data.cliente_id,
      p_items: r.data.items,
      p_prospecto: r.data.prospecto_id,
      p_notas: r.data.notas || null,
      p_direccion: r.data.direccion || null,
      p_ciudad: r.data.ciudad || null,
    });
    if (error) return { error: textoError(error) };
    revalidatePath("/ordenes");
    revalidatePath("/productos");
    return { ok: "Orden creada.", id: data as string };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function resolverAprobacion(_: EstadoOrden, f: FormData): Promise<EstadoOrden> {
  try {
    await autorizarAccion("ordenes.aprobar_descuento");
    const id = z.string().uuid().parse(f.get("id"));
    const aprobar = f.get("decision") === "aprobar";
    const motivo = String(f.get("motivo") ?? "").trim();
    const supabase = await crearClienteServidor();
    const { error } = await supabase.rpc("resolver_aprobacion", { p_orden: id, p_aprobar: aprobar, p_motivo: motivo || null });
    if (error) return { error: textoError(error) };
    revalidatePath(`/ordenes/${id}`);
    revalidatePath("/ordenes");
    return { ok: aprobar ? "Descuento aprobado. La orden quedó confirmada." : "Orden rechazada." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function cancelarOrden(_: EstadoOrden, f: FormData): Promise<EstadoOrden> {
  try {
    await autorizarAccion();
    const id = z.string().uuid().parse(f.get("id"));
    const motivo = z.string().trim().min(3, "Escribe el motivo de la cancelación").max(300).safeParse(f.get("motivo"));
    if (!motivo.success) return { error: primerError(motivo.error) };
    const supabase = await crearClienteServidor();
    const { error } = await supabase.rpc("cancelar_orden", { p_orden: id, p_motivo: motivo.data });
    if (error) return { error: textoError(error) };
    revalidatePath(`/ordenes/${id}`);
    revalidatePath("/ordenes");
    return { ok: "Orden cancelada. El inventario fue devuelto." };
  } catch (e) {
    return { error: textoError(e) };
  }
}
