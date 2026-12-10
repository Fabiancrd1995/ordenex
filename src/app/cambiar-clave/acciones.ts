"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { correoDesdeUsuario, obtenerSesion } from "@/lib/auth";
import { crearClienteAdmin, crearClienteServidor } from "@/lib/supabase/server";
import { esquemaClave, primerError } from "@/lib/validaciones";
import type { EstadoFormulario } from "@/app/login/acciones";

const esquema = z
  .object({
    actual: z.string().min(1, "Escribe tu contraseña actual"),
    nueva: esquemaClave,
    confirmacion: z.string(),
  })
  .refine((d) => d.nueva === d.confirmacion, { message: "Las contraseñas nuevas no coinciden" })
  .refine((d) => d.nueva !== d.actual, { message: "La nueva contraseña debe ser distinta a la actual" });

export async function cambiarClave(_: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/salir");

  const r = esquema.safeParse({
    actual: datos.get("actual"),
    nueva: datos.get("nueva"),
    confirmacion: datos.get("confirmacion"),
  });
  if (!r.success) return { error: primerError(r.error) };

  const supabase = await crearClienteServidor();
  const verificacion = await supabase.auth.signInWithPassword({
    email: correoDesdeUsuario(sesion.usuario),
    password: r.data.actual,
  });
  if (verificacion.error) return { error: "La contraseña actual no es correcta." };

  const { error } = await supabase.auth.updateUser({ password: r.data.nueva });
  if (error) return { error: "No se pudo cambiar la contraseña: " + error.message };

  await crearClienteAdmin().from("perfiles").update({ debe_cambiar_clave: false }).eq("id", sesion.id);
  await supabase.from("auditoria").insert({ actor_id: sesion.id, accion: "cambio_clave", entidad: "perfil", entidad_id: sesion.id });

  if (datos.get("origen") === "perfil") return { ok: "Contraseña actualizada correctamente." };
  redirect("/inicio");
}
