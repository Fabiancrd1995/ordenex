"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { textoError } from "@/lib/formato";

export type EstadoLogistica = { error?: string; ok?: string } | undefined;

const esquema = z.object({
  id: z.string().uuid(),
  estado: z.enum(["en_preparacion", "despachada", "entregada"]),
  transportadora: z.string().trim().max(60).optional(),
  guia: z.string().trim().max(60).optional(),
  recibido_por: z.string().trim().max(80).optional(),
  nota: z.string().trim().max(300).optional(),
});

const MENSAJES = {
  en_preparacion: "La orden pasó a alistamiento.",
  despachada: "La orden quedó despachada.",
  entregada: "Entrega registrada. Se causó la comisión del vendedor.",
};

export async function avanzarOrden(_: EstadoLogistica, f: FormData): Promise<EstadoLogistica> {
  try {
    await autorizarAccion();
    const r = esquema.safeParse({
      id: f.get("id"),
      estado: f.get("estado"),
      transportadora: f.get("transportadora") ?? "",
      guia: f.get("guia") ?? "",
      recibido_por: f.get("recibido_por") ?? "",
      nota: f.get("nota") ?? "",
    });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    // La base de datos valida el permiso, la transición de estado y causa la comisión.
    const { error } = await supabase.rpc("avanzar_orden", {
      p_orden: r.data.id,
      p_estado: r.data.estado,
      p_transportadora: r.data.transportadora || null,
      p_guia: r.data.guia || null,
      p_recibido_por: r.data.recibido_por || null,
      p_nota: r.data.nota || null,
    });
    if (error) return { error: textoError(error) };
    revalidatePath("/logistica");
    revalidatePath(`/ordenes/${r.data.id}`);
    revalidatePath("/ordenes");
    return { ok: MENSAJES[r.data.estado] };
  } catch (e) {
    return { error: textoError(e) };
  }
}
