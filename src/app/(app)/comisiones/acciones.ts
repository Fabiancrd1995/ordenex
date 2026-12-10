"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { textoError } from "@/lib/formato";

export type EstadoComision = { error?: string; ok?: string } | undefined;

export async function liquidarComisiones(_: EstadoComision, f: FormData): Promise<EstadoComision> {
  try {
    await autorizarAccion("comisiones.liquidar");
    const ids = z
      .array(z.coerce.number().int().positive())
      .min(1, "No hay comisiones por liquidar.")
      .max(1000)
      .safeParse(String(f.get("ids") ?? "").split(",").filter(Boolean));
    if (!ids.success) return { error: "No hay comisiones por liquidar." };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.rpc("liquidar_comisiones", { p_ids: ids.data });
    if (error) return { error: textoError(error) };
    revalidatePath("/comisiones");
    return { ok: `${data} comisión(es) marcadas como pagadas.` };
  } catch (e) {
    return { error: textoError(e) };
  }
}
