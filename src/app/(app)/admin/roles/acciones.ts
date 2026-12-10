"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion, registrarAuditoria } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";

export type EstadoRol = { error?: string; ok?: string } | undefined;

const esquemaRol = z.object({
  nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres").max(60),
  descripcion: z.string().trim().max(200).optional(),
});

function codigoDesde(nombre: string) {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
}

export async function crearRol(_: EstadoRol, f: FormData): Promise<EstadoRol> {
  let nuevoId: string;
  try {
    const sesion = await autorizarAccion("roles.gestionar");
    const r = esquemaRol.safeParse({ nombre: f.get("nombre"), descripcion: f.get("descripcion") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("roles")
      .insert({ codigo: codigoDesde(r.data.nombre), nombre: r.data.nombre, descripcion: r.data.descripcion || null })
      .select("id")
      .single();
    if (error) return { error: error.code === "23505" ? "Ya existe un rol con ese nombre." : error.message };
    nuevoId = data.id;
    await registrarAuditoria(sesion.id, "crear_rol", "rol", data.id, { nombre: r.data.nombre });
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/admin/roles");
  redirect(`/admin/roles?rol=${nuevoId}`);
}

export async function guardarPermisosRol(_: EstadoRol, f: FormData): Promise<EstadoRol> {
  try {
    const sesion = await autorizarAccion("roles.gestionar");
    const rolId = z.string().uuid().parse(f.get("rol_id"));
    const permisos = f.getAll("permiso").map(String);
    const supabase = await crearClienteServidor();

    const { data: rol } = await supabase.from("roles").select("codigo, nombre").eq("id", rolId).maybeSingle();
    if (!rol) return { error: "El rol no existe." };
    if (rol.codigo === "admin") return { error: "El administrador siempre tiene todos los permisos." };

    const { data: antes } = await supabase.from("rol_permisos").select("permiso").eq("rol_id", rolId);
    const { error: e1 } = await supabase.from("rol_permisos").delete().eq("rol_id", rolId);
    if (e1) return { error: e1.message };
    if (permisos.length) {
      const { error: e2 } = await supabase.from("rol_permisos").insert(permisos.map((permiso) => ({ rol_id: rolId, permiso })));
      if (e2) return { error: e2.message };
    }

    const previos = new Set((antes ?? []).map((p) => p.permiso));
    const actuales = new Set(permisos);
    await registrarAuditoria(sesion.id, "permisos_rol", "rol", rolId, {
      rol: rol.nombre,
      agregados: permisos.filter((p) => !previos.has(p)),
      quitados: [...previos].filter((p) => !actuales.has(p)),
    });
    revalidatePath("/admin/roles");
    return { ok: `Permisos de «${rol.nombre}» guardados.` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function eliminarRol(_: EstadoRol, f: FormData): Promise<EstadoRol> {
  try {
    const sesion = await autorizarAccion("roles.gestionar");
    const rolId = z.string().uuid().parse(f.get("rol_id"));
    const supabase = await crearClienteServidor();
    const { data: rol } = await supabase.from("roles").select("nombre, es_sistema").eq("id", rolId).maybeSingle();
    if (!rol) return { error: "El rol no existe." };
    if (rol.es_sistema) return { error: "Los roles del sistema no se pueden eliminar." };
    const { count } = await supabase.from("perfiles").select("id", { count: "exact", head: true }).eq("rol_id", rolId);
    if (count) return { error: `No se puede eliminar: ${count} usuario(s) tienen este rol.` };
    const { error } = await supabase.from("roles").delete().eq("id", rolId);
    if (error) return { error: error.message };
    await registrarAuditoria(sesion.id, "eliminar_rol", "rol", rolId, { nombre: rol.nombre });
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/admin/roles");
  redirect("/admin/roles");
}
