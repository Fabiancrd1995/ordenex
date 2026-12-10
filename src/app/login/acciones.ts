"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { correoDesdeUsuario } from "@/lib/auth";
import { crearClienteAdmin, crearClienteServidor } from "@/lib/supabase/server";

export type EstadoFormulario = { error?: string; ok?: string } | undefined;

const esquema = z.object({
  usuario: z.string().trim().min(3, "Escribe tu usuario").max(30),
  clave: z.string().min(1, "Escribe tu contraseña"),
});

export async function iniciarSesion(_: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const r = esquema.safeParse({ usuario: datos.get("usuario"), clave: datos.get("clave") });
  if (!r.success) return { error: r.error.issues[0].message };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: correoDesdeUsuario(r.data.usuario),
    password: r.data.clave,
  });
  if (error || !data.user) {
    // Mensaje genérico: no revela si el usuario existe.
    return { error: "Usuario o contraseña incorrectos, o la cuenta está desactivada." };
  }

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("activo, debe_cambiar_clave")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!perfil || !perfil.activo) {
    await supabase.auth.signOut();
    return { error: "Usuario o contraseña incorrectos, o la cuenta está desactivada." };
  }

  await crearClienteAdmin().from("perfiles").update({ ultimo_ingreso: new Date().toISOString() }).eq("id", data.user.id);
  await supabase.from("auditoria").insert({ actor_id: data.user.id, accion: "ingreso", entidad: "sesion" });

  redirect(perfil.debe_cambiar_clave ? "/cambiar-clave" : "/inicio");
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}
