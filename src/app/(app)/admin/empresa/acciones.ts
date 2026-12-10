"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion, registrarAuditoria } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError, textoOpcional } from "@/lib/validaciones";

export type EstadoEmpresa = { error?: string; ok?: string } | undefined;

const TIPOS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

const esquema = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre de la empresa").max(80),
  eslogan: textoOpcional,
  nit: textoOpcional,
  telefono: textoOpcional,
  direccion: textoOpcional,
});

export async function guardarEmpresa(_: EstadoEmpresa, f: FormData): Promise<EstadoEmpresa> {
  try {
    const sesion = await autorizarAccion("empresa.configurar");
    const r = esquema.safeParse({
      nombre: f.get("nombre"),
      eslogan: f.get("eslogan") ?? "",
      nit: f.get("nit") ?? "",
      telefono: f.get("telefono") ?? "",
      direccion: f.get("direccion") ?? "",
    });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const cambios: Record<string, unknown> = { ...r.data };

    const logo = f.get("logo");
    if (logo instanceof File && logo.size > 0) {
      const ext = TIPOS[logo.type];
      if (!ext) return { error: "El logo debe ser PNG, JPG, WEBP o SVG." };
      if (logo.size > 2 * 1024 * 1024) return { error: "El logo no puede pesar más de 2 MB." };
      const ruta = `logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("marca").upload(ruta, logo, { contentType: logo.type, upsert: true });
      if (error) return { error: "No se pudo subir el logo: " + error.message };
      cambios.logo_url = supabase.storage.from("marca").getPublicUrl(ruta).data.publicUrl;
    }
    if (f.get("quitar_logo") === "on") cambios.logo_url = null;

    const { error } = await supabase.from("empresa").update(cambios).eq("id", 1);
    if (error) return { error: "No se pudo guardar: " + error.message };

    await registrarAuditoria(sesion.id, "configurar_empresa", "empresa", "1", { ...r.data, logo: "logo_url" in cambios });
    revalidatePath("/", "layout");
    return { ok: "Datos de la empresa actualizados." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
