"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { MOTIVOS_DEVOLUCION, MOTIVOS_RECHAZO } from "@/lib/devoluciones";
import { textoError } from "@/lib/formato";
import { primerError } from "@/lib/validaciones";

export type EstadoDevolucion = { error?: string; ok?: string } | undefined;

const id = z.string().uuid("La devolución no es válida");
const texto = (max: number) => z.string().trim().max(max, `Escribe máximo ${max} caracteres`);
const cantidad = z.coerce.number().int("Las cantidades deben ser enteras").min(0, "Las cantidades no pueden ser negativas").max(10_000);

/** La base de datos valida permisos, etapas, cantidades, inventario y comisión; aquí solo la forma de los datos. */
async function ejecutar(funcion: string, parametros: Record<string, unknown>, ok: string): Promise<EstadoDevolucion> {
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc(funcion, parametros);
  if (error) return { error: textoError(error) };
  revalidatePath("/", "layout"); // cambia la orden, el inventario, las comisiones y los conteos
  return { ok };
}

function leerJson(v: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(v ?? "[]"));
  } catch {
    return null;
  }
}

const esquemaNoRecibida = z.object({ id, motivo: z.enum(MOTIVOS_RECHAZO, "Elige por qué no la recibió"), detalle: texto(300) });

export async function registrarNoRecibida(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("logistica.despachar");
    const r = esquemaNoRecibida.safeParse({ id: f.get("id"), motivo: f.get("motivo"), detalle: f.get("detalle") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar(
      "registrar_no_recibida",
      { p_orden: r.data.id, p_motivo: r.data.motivo, p_detalle: r.data.detalle || null },
      "Orden marcada como no recibida. Queda en Devoluciones hasta que regrese.",
    );
  } catch (e) {
    return { error: textoError(e) };
  }
}

const esquemaSolicitud = z.object({
  id,
  motivo: z.enum(MOTIVOS_DEVOLUCION, "Elige el motivo del cliente"),
  detalle: texto(300),
  items: z.array(z.object({ item: z.number().int(), cantidad: cantidad.min(1) }), "Los productos no son válidos").min(1, "Elige al menos un producto para devolver").max(50),
});

export async function solicitarDevolucion(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  let nueva: string;
  try {
    await autorizarAccion("devoluciones.solicitar");
    const r = esquemaSolicitud.safeParse({ id: f.get("id"), motivo: f.get("motivo"), detalle: f.get("detalle") ?? "", items: leerJson(f.get("items")) });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.rpc("solicitar_devolucion", {
      p_orden: r.data.id,
      p_items: r.data.items,
      p_motivo: r.data.motivo,
      p_detalle: r.data.detalle || null,
    });
    if (error) return { error: textoError(error) };
    nueva = data as string;
    revalidatePath("/", "layout");
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(`/devoluciones/${nueva}`);
}

export async function resolverDevolucion(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("devoluciones.aprobar");
    const r = z.object({ id, motivo: texto(300) }).safeParse({ id: f.get("id"), motivo: f.get("motivo") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    const aprobar = f.get("decision") === "aprobar";
    return await ejecutar(
      "resolver_devolucion",
      { p_devolucion: r.data.id, p_aprobar: aprobar, p_motivo: r.data.motivo || null },
      aprobar ? "Devolución aprobada. Logística espera los productos." : "Devolución negada.",
    );
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function anularDevolucion(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion();
    const r = z.object({ id, motivo: texto(300).min(3, "Escribe por qué se anula") }).safeParse({ id: f.get("id"), motivo: f.get("motivo") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar("anular_devolucion", { p_devolucion: r.data.id, p_motivo: r.data.motivo }, "Devolución anulada.");
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function recibirDevolucion(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("devoluciones.revisar");
    const r = id.safeParse(f.get("id"));
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar("recibir_devolucion", { p_devolucion: r.data }, "Productos recibidos. Pasan a reacondicionamiento.");
  } catch (e) {
    return { error: textoError(e) };
  }
}

const esquemaRevision = z.object({
  id,
  nota: texto(300).min(3, "Escribe qué encontraste en la revisión"),
  responsable: z.enum(["mensajeria", "empresa"]).nullable(),
  items: z
    .array(z.object({ item: z.number().int(), buenas: cantidad, ko_fabrica: cantidad, ko_transporte: cantidad, no_aceptadas: cantidad }), "El resultado de la revisión no es válido")
    .min(1)
    .max(50),
});

export async function revisarDevolucion(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("devoluciones.revisar");
    const r = esquemaRevision.safeParse({ id: f.get("id"), nota: f.get("nota") ?? "", responsable: f.get("responsable") || null, items: leerJson(f.get("items")) });
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar(
      "revisar_devolucion",
      { p_devolucion: r.data.id, p_items: r.data.items, p_nota: r.data.nota, p_responsable: r.data.responsable },
      "Revisión terminada.",
    );
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function registrarRegreso(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("devoluciones.revisar");
    const r = z
      .object({ id, transportadora: texto(60).min(2, "Indica cómo se le regresa al cliente"), guia: texto(60) })
      .safeParse({ id: f.get("id"), transportadora: f.get("transportadora") ?? "", guia: f.get("guia") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar(
      "registrar_regreso",
      { p_devolucion: r.data.id, p_transportadora: r.data.transportadora, p_guia: r.data.guia || null },
      "Regreso al cliente registrado.",
    );
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function cerrarKo(_: EstadoDevolucion, f: FormData): Promise<EstadoDevolucion> {
  try {
    await autorizarAccion("devoluciones.revisar");
    const r = z
      .object({ ko: z.coerce.number().int().positive(), cantidad: cantidad.min(1, "La cantidad mínima es 1"), resultado: z.enum(["repuesto", "perdida"], "Elige el resultado"), nota: texto(300) })
      .safeParse({ ko: f.get("ko"), cantidad: f.get("cantidad"), resultado: f.get("resultado"), nota: f.get("nota") ?? "" });
    if (!r.success) return { error: primerError(r.error) };
    return await ejecutar(
      "cerrar_ko",
      { p_ko: r.data.ko, p_cantidad: r.data.cantidad, p_resultado: r.data.resultado, p_nota: r.data.nota || null },
      r.data.resultado === "repuesto" ? "Repuesto: las unidades ya están en el inventario." : "Registrado como pérdida.",
    );
  } catch (e) {
    return { error: textoError(e) };
  }
}
