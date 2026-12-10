import "server-only";
import { crearClienteServidor } from "@/lib/supabase/server";
import { tiene, type Sesion } from "@/lib/auth";

/** Vendedores que el usuario puede ver/asignar (RLS limita al grupo del coordinador). */
export async function vendedoresAsignables(sesion: Sesion) {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("perfiles")
    .select("id, nombre_completo, activo, roles!inner(codigo)")
    .eq("activo", true)
    .in("roles.codigo", ["vendedor", "coordinador"])
    .order("nombre_completo");
  const lista = (data ?? []).map((p) => ({ id: p.id, nombre: p.nombre_completo }));
  if (!lista.some((v) => v.id === sesion.id)) lista.unshift({ id: sesion.id, nombre: sesion.nombre });
  return lista;
}

export function puedeVerEquipo(sesion: Sesion, modulo: "prospectos" | "ordenes") {
  return modulo === "prospectos"
    ? tiene(sesion, "prospectos.ver_grupo", "prospectos.ver_todos")
    : tiene(sesion, "ordenes.ver_grupo", "ordenes.ver_todas");
}
