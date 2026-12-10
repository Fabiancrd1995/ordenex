import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Dominio interno: los usuarios ingresan con nombre de usuario, no con correo. */
export const DOMINIO_INTERNO = "usuarios.ordenex.app";

export function correoDesdeUsuario(usuario: string) {
  return `${usuario.trim().toLowerCase()}@${DOMINIO_INTERNO}`;
}

export type Sesion = {
  id: string;
  usuario: string;
  nombre: string;
  rol: { codigo: string; nombre: string };
  grupoId: string | null;
  debeCambiarClave: boolean;
  permisos: Set<string>;
};

/** Lee la sesión una sola vez por petición (Data Access Layer). */
export const obtenerSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await crearClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;

  const [{ data: perfil }, { data: permisos }] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, usuario, nombre_completo, grupo_id, activo, debe_cambiar_clave, roles(codigo, nombre)")
      .eq("id", uid)
      .maybeSingle(),
    supabase.rpc("mis_permisos"),
  ]);

  if (!perfil || !perfil.activo) return null;
  const rol = perfil.roles as unknown as { codigo: string; nombre: string };

  return {
    id: perfil.id,
    usuario: perfil.usuario,
    nombre: perfil.nombre_completo,
    rol,
    grupoId: perfil.grupo_id,
    debeCambiarClave: perfil.debe_cambiar_clave,
    permisos: new Set((permisos as string[] | null) ?? []),
  };
});

/** Exige sesión válida; si debe cambiar la clave, lo envía a hacerlo. */
export async function exigirSesion(): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/salir");
  if (sesion.debeCambiarClave) redirect("/cambiar-clave");
  return sesion;
}

export function tiene(sesion: Sesion, ...permisos: string[]) {
  return permisos.some((p) => sesion.permisos.has(p));
}

/** Exige al menos uno de los permisos indicados; si no, muestra "sin acceso". */
export async function exigirPermiso(...permisos: string[]): Promise<Sesion> {
  const sesion = await exigirSesion();
  if (!tiene(sesion, ...permisos)) redirect("/sin-acceso");
  return sesion;
}

/** Para Server Actions: devuelve la sesión o lanza error si no tiene permiso. */
export async function autorizarAccion(...permisos: string[]): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) throw new Error("Sesión no válida. Ingresa de nuevo.");
  if (permisos.length && !tiene(sesion, ...permisos)) {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
  return sesion;
}

export async function registrarAuditoria(
  actorId: string,
  accion: string,
  entidad: string,
  entidadId?: string | null,
  detalle?: Record<string, unknown>,
) {
  const supabase = await crearClienteServidor();
  await supabase.from("auditoria").insert({
    actor_id: actorId,
    accion,
    entidad,
    entidad_id: entidadId ?? null,
    detalle: detalle ?? null,
  });
}
