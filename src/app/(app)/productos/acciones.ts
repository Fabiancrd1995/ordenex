"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion, registrarAuditoria, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { textoError } from "@/lib/formato";

export type Estado = { error?: string; ok?: string } | undefined;

const vacioANull = (v: unknown) => (v === "" || v === undefined ? null : v);

const esquemaProducto = z.object({
  id: z.preprocess(vacioANull, z.string().uuid().nullable()),
  sku: z.string().trim().toUpperCase().min(2, "Escribe el código (SKU)").max(30).regex(/^[A-Z0-9._-]+$/, "El SKU solo admite letras, números, punto y guion"),
  nombre: z.string().trim().min(2, "Escribe el nombre").max(120),
  descripcion: z.preprocess(vacioANull, z.string().trim().max(500).nullable()),
  categoria_id: z.preprocess(vacioANull, z.string().uuid().nullable()),
  tipo: z.enum(["bien", "servicio"]),
  precio: z.coerce.number().min(0, "El precio no puede ser negativo").max(1e11),
  costo: z.coerce.number().min(0, "El costo no puede ser negativo").max(1e11),
  stock_minimo: z.coerce.number().int().min(0).max(1e6),
  comision_pct: z.coerce.number().min(0).max(100, "La comisión no puede superar 100%"),
  activo: z.boolean(),
});

export async function guardarProducto(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    const sesion = await autorizarAccion("productos.gestionar");
    const r = esquemaProducto.safeParse({
      id: f.get("id"),
      sku: f.get("sku"),
      nombre: f.get("nombre"),
      descripcion: f.get("descripcion"),
      categoria_id: f.get("categoria_id"),
      tipo: f.get("tipo"),
      precio: f.get("precio") || 0,
      costo: f.get("costo") || 0,
      stock_minimo: f.get("stock_minimo") || 0,
      comision_pct: f.get("comision_pct") || 0,
      activo: f.get("activo") === "on",
    });
    if (!r.success) return { error: primerError(r.error) };
    const { id: existente, ...datos } = r.data;
    const supabase = await crearClienteServidor();

    // La comisión solo la define quien tiene comisiones.configurar
    const puedeComision = tiene(sesion, "comisiones.configurar");
    const cambios: Record<string, unknown> = { ...datos };
    if (!puedeComision) delete cambios.comision_pct;
    if (datos.tipo === "servicio") cambios.stock_minimo = 0;

    if (existente) {
      const { data: actual } = await supabase.from("productos").select("tipo, stock").eq("id", existente).single();
      if (actual && actual.tipo !== datos.tipo && actual.stock !== 0) {
        return { error: "Para convertir un bien en servicio, primero deja su stock en 0." };
      }
      const { error } = await supabase.from("productos").update(cambios).eq("id", existente);
      if (error) return { error: error.code === "23505" ? "Ya existe un producto con ese SKU." : error.message };
      id = existente;
    } else {
      const { data, error } = await supabase.from("productos").insert(cambios).select("id").single();
      if (error) return { error: error.code === "23505" ? "Ya existe un producto con ese SKU." : error.message };
      id = data.id;
    }
    await registrarAuditoria(sesion.id, existente ? "editar_producto" : "crear_producto", "producto", id, {
      sku: datos.sku,
      precio: datos.precio,
      ...(puedeComision ? { comision_pct: datos.comision_pct } : {}),
    });
    revalidatePath("/productos");
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(`/productos/${id}`);
}

export async function crearCategoria(_: Estado, f: FormData): Promise<Estado> {
  try {
    await autorizarAccion("productos.gestionar");
    const nombre = z.string().trim().min(2, "Escribe el nombre de la categoría").max(60).safeParse(f.get("nombre"));
    if (!nombre.success) return { error: primerError(nombre.error) };
    const supabase = await crearClienteServidor();
    const { error } = await supabase.from("categorias").insert({ nombre: nombre.data });
    if (error) return { error: error.code === "23505" ? "Esa categoría ya existe." : error.message };
    revalidatePath("/productos");
    return { ok: `Categoría «${nombre.data}» creada.` };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function ajustarInventario(_: Estado, f: FormData): Promise<Estado> {
  try {
    await autorizarAccion("inventario.ajustar");
    const r = z
      .object({
        producto_id: z.string().uuid(),
        tipo: z.enum(["entrada", "salida", "ajuste"]),
        cantidad: z.coerce.number().int("La cantidad debe ser un número entero").min(0).max(1e6),
        motivo: z.string().trim().min(3, "Escribe el motivo (ej. compra a proveedor, conteo físico)").max(200),
      })
      .safeParse({
        producto_id: f.get("producto_id"),
        tipo: f.get("tipo"),
        cantidad: f.get("cantidad"),
        motivo: f.get("motivo"),
      });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.rpc("ajustar_inventario", {
      p_producto: r.data.producto_id,
      p_tipo: r.data.tipo,
      p_cantidad: r.data.cantidad,
      p_motivo: r.data.motivo,
    });
    if (error) return { error: textoError(error) };
    revalidatePath(`/productos/${r.data.producto_id}`);
    revalidatePath("/productos");
    return { ok: `Movimiento registrado. Stock actual: ${data}.` };
  } catch (e) {
    return { error: textoError(e) };
  }
}
