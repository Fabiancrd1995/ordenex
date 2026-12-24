import "server-only";
import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/server";
import { TEMA_INICIAL, esColor, esTema, type CodigoTema } from "@/lib/tema";

export type Empresa = {
  nombre: string;
  eslogan: string | null;
  logo_url: string | null;
  nit: string | null;
  telefono: string | null;
  direccion: string | null;
  tema: CodigoTema;
  color_marca: string | null;
  dias_devolucion: number;
  dias_reserva: number;
};

const PREDETERMINADA: Empresa = {
  nombre: "Mi Empresa",
  eslogan: null,
  logo_url: null,
  nit: null,
  telefono: null,
  direccion: null,
  tema: TEMA_INICIAL,
  color_marca: null,
  dias_devolucion: 30,
  dias_reserva: 8,
};

export const obtenerEmpresa = cache(async (): Promise<Empresa> => {
  try {
    const supabase = await crearClienteServidor();
    // Se leen todas las columnas: si la migración 005 aún no se aplicó, la app sigue funcionando con el tema original.
    const { data } = await supabase.from("empresa").select("*").eq("id", 1).maybeSingle();
    if (!data) return PREDETERMINADA;
    return {
      ...data,
      tema: esTema(data.tema) ? data.tema : TEMA_INICIAL,
      color_marca: esColor(data.color_marca) ? data.color_marca : null,
      dias_devolucion: data.dias_devolucion ?? PREDETERMINADA.dias_devolucion,
      dias_reserva: data.dias_reserva ?? PREDETERMINADA.dias_reserva,
    };
  } catch {
    return PREDETERMINADA;
  }
});
