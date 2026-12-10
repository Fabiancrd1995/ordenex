import "server-only";
import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/server";

export type Empresa = {
  nombre: string;
  eslogan: string | null;
  logo_url: string | null;
  nit: string | null;
  telefono: string | null;
  direccion: string | null;
};

const PREDETERMINADA: Empresa = {
  nombre: "Mi Empresa",
  eslogan: null,
  logo_url: null,
  nit: null,
  telefono: null,
  direccion: null,
};

export const obtenerEmpresa = cache(async (): Promise<Empresa> => {
  try {
    const supabase = await crearClienteServidor();
    const { data } = await supabase
      .from("empresa")
      .select("nombre, eslogan, logo_url, nit, telefono, direccion")
      .eq("id", 1)
      .maybeSingle();
    return data ?? PREDETERMINADA;
  } catch {
    return PREDETERMINADA;
  }
});
