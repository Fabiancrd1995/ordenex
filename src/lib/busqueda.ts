import type { crearClienteServidor } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

export type TablaBuscable = "ordenes" | "clientes" | "prospectos" | "productos";
/** `exactas`: contienen todo lo escrito. `parecidas`: solo coinciden perdonando errores de escritura. */
export type Modo = "todas" | "exactas" | "parecidas";

/**
 * Consulta una tabla con la búsqueda de la base (supabase/006): sin tildes, palabras en cualquier
 * orden y tolerante a errores pequeños. La comparten el buscador general y las listas, así
 * "Ver todos" muestra lo mismo que encontró el buscador. Las políticas RLS se aplican igual.
 * Con búsqueda, las columnas usadas en .order() deben estar incluidas en `columnas`.
 */
export function buscarEn(supabase: Cliente, tabla: TablaBuscable, q: string, columnas: string, opciones: { modo?: Modo; soloContar?: boolean } = {}) {
  const conteo = { count: "exact" as const, head: opciones.soloContar ?? false };
  return q
    ? supabase.rpc(`buscar_${tabla}`, { p_q: q, p_modo: opciones.modo ?? "todas" }, conteo).select(columnas)
    : supabase.from(tabla).select(columnas, conteo);
}
