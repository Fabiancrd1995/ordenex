"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion, registrarAuditoria } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";

export type EstadoGrupo = { error?: string; ok?: string } | undefined;

const esquema = z.object({
  id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().uuid().nullable()),
  nombre: z.string().trim().min(2, "Escribe el nombre del grupo").max(60),
  descripcion: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v)),
  coordinador_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().uuid().nullable()),
  meta_mensual: z.coerce.number().min(0, "La meta no puede ser negativa").max(1e12),
  activo: z.boolean(),
});

export async function guardarGrupo(_: EstadoGrupo, f: FormData): Promise<EstadoGrupo> {
  try {
    const sesion = await autorizarAccion("grupos.gestionar");
    const r = esquema.safeParse({
      id: f.get("id") ?? "",
      nombre: f.get("nombre"),
      descripcion: f.get("descripcion") ?? "",
      coordinador_id: f.get("coordinador_id") ?? "",
      meta_mensual: f.get("meta_mensual") || 0,
      activo: f.get("activo") === "on",
    });
    if (!r.success) return { error: primerError(r.error) };
    const { id, ...datos } = r.data;
    const supabase = await crearClienteServidor();

    if (datos.coordinador_id) {
      const { data: c } = await supabase.from("perfiles").select("activo, roles(codigo)").eq("id", datos.coordinador_id).maybeSingle();
      if ((c?.roles as unknown as { codigo: string })?.codigo !== "coordinador" || !c?.activo) {
        return { error: "El coordinador debe ser un usuario activo con rol Coordinador." };
      }
    }

    const { data, error } = id
      ? await supabase.from("grupos").update(datos).eq("id", id).select("id").single()
      : await supabase.from("grupos").insert(datos).select("id").single();
    if (error) return { error: error.code === "23505" ? "Ya existe un grupo con ese nombre." : error.message };

    await registrarAuditoria(sesion.id, id ? "editar_grupo" : "crear_grupo", "grupo", data.id, datos);
    revalidatePath("/admin/grupos");
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect("/admin/grupos");
}
