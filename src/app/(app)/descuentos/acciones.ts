"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion, registrarAuditoria } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { textoError } from "@/lib/formato";

export type EstadoDescuento = { error?: string; ok?: string } | undefined;

export async function guardarTopes(_: EstadoDescuento, f: FormData): Promise<EstadoDescuento> {
  try {
    const sesion = await autorizarAccion("descuentos.configurar_topes");
    const filas: { rol_id: string; tope_pct: number }[] = [];
    for (const [k, v] of f.entries()) {
      if (!k.startsWith("tope_")) continue;
      const rol = z.string().uuid().safeParse(k.slice(5));
      const tope = z.coerce.number().min(0, "El tope mínimo es 0%").max(100, "El tope máximo es 100%").safeParse(v);
      if (!rol.success) return { error: "Rol no válido." };
      if (!tope.success) return { error: primerError(tope.error) };
      filas.push({ rol_id: rol.data, tope_pct: tope.data });
    }
    const supabase = await crearClienteServidor();
    const { error } = await supabase.from("topes_descuento").upsert(filas, { onConflict: "rol_id" });
    if (error) return { error: textoError(error) };
    await registrarAuditoria(sesion.id, "configurar_topes", "topes_descuento", null, { topes: filas });
    revalidatePath("/descuentos");
    return { ok: "Topes guardados." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

const esquemaCampana = z
  .object({
    nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres").max(80),
    grupo_id: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
    alcance: z.enum(["todo", "categoria", "producto"]),
    categoria_id: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
    producto_id: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
    desde_unidades: z.coerce.number("Escribe desde cuántas unidades").int("Las unidades deben ser enteras").min(1, "El mínimo es 1 unidad").max(10_000),
    descuento_pct: z.coerce.number().gt(0, "El descuento debe ser mayor que 0").max(100),
    inicia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio no válida"),
    termina: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de fin no válida"),
  })
  .refine((d) => d.termina >= d.inicia, "La fecha de fin debe ser igual o posterior al inicio")
  .refine((d) => d.alcance !== "categoria" || d.categoria_id, "Selecciona la categoría")
  .refine((d) => d.alcance !== "producto" || d.producto_id, "Selecciona el producto");

export async function crearCampana(_: EstadoDescuento, f: FormData): Promise<EstadoDescuento> {
  try {
    const sesion = await autorizarAccion("descuentos.gestionar_campanas");
    const r = esquemaCampana.safeParse(Object.fromEntries(f));
    if (!r.success) return { error: primerError(r.error) };
    const d = r.data;
    const supabase = await crearClienteServidor();
    const { data: tope } = await supabase.rpc("mi_tope_descuento");
    if (d.descuento_pct > Number(tope ?? 0)) return { error: `Tu tope de descuento es ${tope}%: la campaña no puede superarlo.` };
    // Las políticas de la base de datos verifican que el grupo sea tuyo y que no superes tu tope.
    const { data, error } = await supabase
      .from("campanas")
      .insert({
        nombre: d.nombre,
        grupo_id: d.grupo_id,
        categoria_id: d.alcance === "categoria" ? d.categoria_id : null,
        producto_id: d.alcance === "producto" ? d.producto_id : null,
        descuento_pct: d.descuento_pct,
        desde_unidades: d.desde_unidades,
        inicia: d.inicia,
        termina: d.termina,
      })
      .select("id")
      .single();
    if (error) return { error: error.code === "42501" ? "No puedes crear campañas para ese grupo." : textoError(error) };
    await registrarAuditoria(sesion.id, "crear_campana", "campana", data.id, { nombre: d.nombre, descuento_pct: d.descuento_pct, desde_unidades: d.desde_unidades });
    revalidatePath("/descuentos");
    return { ok: "Campaña creada." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function cambiarCampana(_: EstadoDescuento, f: FormData): Promise<EstadoDescuento> {
  try {
    const sesion = await autorizarAccion("descuentos.gestionar_campanas");
    const id = z.string().uuid().parse(f.get("id"));
    const activa = f.get("activa") === "true";
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.from("campanas").update({ activa }).eq("id", id).select("id");
    if (error) return { error: textoError(error) };
    if (!data?.length) return { error: "No puedes modificar esta campaña." };
    await registrarAuditoria(sesion.id, activa ? "activar_campana" : "pausar_campana", "campana", id, {});
    revalidatePath("/descuentos");
    return { ok: activa ? "Campaña activada." : "Campaña pausada." };
  } catch (e) {
    return { error: textoError(e) };
  }
}
