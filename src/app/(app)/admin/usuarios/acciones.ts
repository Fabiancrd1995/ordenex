"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion, correoDesdeUsuario, registrarAuditoria, type Sesion } from "@/lib/auth";
import { crearClienteAdmin, crearClienteServidor } from "@/lib/supabase/server";
import { esquemaUsuario, generarClaveTemporal, primerError, textoOpcional } from "@/lib/validaciones";

export type EstadoUsuario = { error?: string; ok?: string; clave?: string; usuario?: string } | undefined;

const BAN_INDEFINIDO = "876000h"; // ~100 años

const esquemaDatos = z.object({
  nombre_completo: z.string().trim().min(3, "Escribe el nombre completo").max(120),
  documento: textoOpcional,
  telefono: textoOpcional,
  rol_id: z.string().uuid("Selecciona un rol"),
  grupo_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().uuid().nullable()),
});

async function esRolAdmin(rolId: string) {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("roles").select("codigo").eq("id", rolId).maybeSingle();
  return data?.codigo === "admin";
}

async function perfilObjetivo(id: string) {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("perfiles").select("id, usuario, activo, roles(codigo)").eq("id", id).maybeSingle();
  if (!data) throw new Error("El usuario no existe.");
  return { ...data, esAdmin: (data.roles as unknown as { codigo: string })?.codigo === "admin" };
}

/** Solo un administrador puede crear, editar o tocar cuentas de administrador. */
function exigirAdminSi(condicion: boolean, sesion: Sesion) {
  if (condicion && sesion.rol.codigo !== "admin") {
    throw new Error("Solo un administrador puede gestionar cuentas de administrador.");
  }
}

function leerDatos(f: FormData) {
  return esquemaDatos.safeParse({
    nombre_completo: f.get("nombre_completo"),
    documento: f.get("documento") ?? "",
    telefono: f.get("telefono") ?? "",
    rol_id: f.get("rol_id"),
    grupo_id: f.get("grupo_id") ?? "",
  });
}

export async function crearUsuario(_: EstadoUsuario, f: FormData): Promise<EstadoUsuario> {
  try {
    const sesion = await autorizarAccion("usuarios.gestionar");
    const usuario = esquemaUsuario.safeParse(f.get("usuario"));
    if (!usuario.success) return { error: primerError(usuario.error) };
    const datos = leerDatos(f);
    if (!datos.success) return { error: primerError(datos.error) };
    exigirAdminSi(await esRolAdmin(datos.data.rol_id), sesion);

    const admin = crearClienteAdmin();
    const { data: existente } = await admin.from("perfiles").select("id").eq("usuario", usuario.data).maybeSingle();
    if (existente) return { error: `El usuario «${usuario.data}» ya existe.` };

    const clave = generarClaveTemporal();
    const { data: creado, error } = await admin.auth.admin.createUser({
      email: correoDesdeUsuario(usuario.data),
      password: clave,
      email_confirm: true,
      user_metadata: { usuario: usuario.data, nombre: datos.data.nombre_completo },
    });
    if (error || !creado.user) return { error: "No se pudo crear la cuenta: " + (error?.message ?? "error desconocido") };

    const { error: errPerfil } = await admin.from("perfiles").insert({
      id: creado.user.id,
      usuario: usuario.data,
      ...datos.data,
      debe_cambiar_clave: true,
    });
    if (errPerfil) {
      await admin.auth.admin.deleteUser(creado.user.id); // deshacer para no dejar cuentas huérfanas
      return { error: "No se pudo crear el perfil: " + errPerfil.message };
    }

    await registrarAuditoria(sesion.id, "crear_usuario", "perfil", creado.user.id, {
      usuario: usuario.data,
      rol_id: datos.data.rol_id,
    });
    revalidatePath("/admin/usuarios");
    return { ok: "Usuario creado.", clave, usuario: usuario.data };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function actualizarUsuario(_: EstadoUsuario, f: FormData): Promise<EstadoUsuario> {
  try {
    const sesion = await autorizarAccion("usuarios.gestionar");
    const id = z.string().uuid().parse(f.get("id"));
    const datos = leerDatos(f);
    if (!datos.success) return { error: primerError(datos.error) };

    const objetivo = await perfilObjetivo(id);
    const nuevoEsAdmin = await esRolAdmin(datos.data.rol_id);
    exigirAdminSi(objetivo.esAdmin || nuevoEsAdmin, sesion);
    if (id === sesion.id && objetivo.esAdmin && !nuevoEsAdmin) {
      return { error: "No puedes quitarte a ti mismo el rol de administrador." };
    }

    const supabase = await crearClienteServidor();
    const { error } = await supabase.from("perfiles").update(datos.data).eq("id", id);
    if (error) return { error: "No se pudo guardar: " + error.message };

    await registrarAuditoria(sesion.id, "editar_usuario", "perfil", id, datos.data);
    revalidatePath("/admin/usuarios");
    revalidatePath(`/admin/usuarios/${id}`);
    return { ok: "Cambios guardados." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function cambiarEstadoUsuario(_: EstadoUsuario, f: FormData): Promise<EstadoUsuario> {
  try {
    const sesion = await autorizarAccion("usuarios.gestionar");
    const id = z.string().uuid().parse(f.get("id"));
    const activar = f.get("activar") === "1";
    if (id === sesion.id) return { error: "No puedes desactivar tu propia cuenta." };
    const objetivo = await perfilObjetivo(id);
    exigirAdminSi(objetivo.esAdmin, sesion);

    const admin = crearClienteAdmin();
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: activar ? "none" : BAN_INDEFINIDO });
    if (error) return { error: "No se pudo cambiar el estado: " + error.message };
    await admin.from("perfiles").update({ activo: activar }).eq("id", id);

    await registrarAuditoria(sesion.id, activar ? "activar_usuario" : "desactivar_usuario", "perfil", id, {
      usuario: objetivo.usuario,
    });
    revalidatePath("/admin/usuarios");
    revalidatePath(`/admin/usuarios/${id}`);
    return { ok: activar ? "Usuario activado." : "Usuario desactivado. Ya no podrá ingresar." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function restablecerClave(_: EstadoUsuario, f: FormData): Promise<EstadoUsuario> {
  try {
    const sesion = await autorizarAccion("usuarios.gestionar");
    const id = z.string().uuid().parse(f.get("id"));
    const objetivo = await perfilObjetivo(id);
    exigirAdminSi(objetivo.esAdmin, sesion);

    const clave = generarClaveTemporal();
    const admin = crearClienteAdmin();
    const { error } = await admin.auth.admin.updateUserById(id, { password: clave });
    if (error) return { error: "No se pudo restablecer: " + error.message };
    await admin.from("perfiles").update({ debe_cambiar_clave: true }).eq("id", id);

    await registrarAuditoria(sesion.id, "restablecer_clave", "perfil", id, { usuario: objetivo.usuario });
    return { ok: "Contraseña restablecida.", clave, usuario: objetivo.usuario };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function guardarPermisosExtra(_: EstadoUsuario, f: FormData): Promise<EstadoUsuario> {
  try {
    const sesion = await autorizarAccion("usuarios.gestionar");
    const id = z.string().uuid().parse(f.get("id"));
    const permisos = f.getAll("permiso").map(String);
    const objetivo = await perfilObjetivo(id);
    exigirAdminSi(objetivo.esAdmin, sesion);

    const supabase = await crearClienteServidor();
    const { error: e1 } = await supabase.from("usuario_permisos").delete().eq("perfil_id", id);
    if (e1) return { error: e1.message };
    if (permisos.length) {
      const { error: e2 } = await supabase
        .from("usuario_permisos")
        .insert(permisos.map((permiso) => ({ perfil_id: id, permiso })));
      if (e2) return { error: e2.message };
    }
    await registrarAuditoria(sesion.id, "permisos_individuales", "perfil", id, { permisos });
    revalidatePath(`/admin/usuarios/${id}`);
    return { ok: "Permisos adicionales guardados." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
