"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { MEDIOS_PAGO } from "@/lib/cambios";
import { MOTIVOS_DEVOLUCION } from "@/lib/devoluciones";
import { textoError } from "@/lib/formato";
import { primerError } from "@/lib/validaciones";

export type EstadoCambio = { error?: string; ok?: string } | undefined;

const id = z.string().uuid("El cambio no es válido");
const texto = (max: number) => z.string().trim().max(max, `Escribe máximo ${max} caracteres`);
const cantidad = z.number().int("Las cantidades deben ser enteras").min(1, "La cantidad mínima es 1").max(10_000);

function leerJson(v: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(v ?? "[]"));
  } catch {
    return null;
  }
}

/** La base de datos valida permisos, etapas, valores e inventario; aquí solo la forma de los datos. */
async function ejecutar<T>(permisos: string[], esquema: z.ZodType<T>, datos: unknown, funcion: string, parametros: (d: T) => Record<string, unknown>, ok: (d: T) => string): Promise<EstadoCambio> {
  try {
    await autorizarAccion(...permisos);
    const r = esquema.safeParse(datos);
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { error } = await supabase.rpc(funcion, parametros(r.data));
    if (error) return { error: textoError(error) };
    revalidatePath("/", "layout"); // cambia las órdenes, el inventario, las comisiones y los conteos
    return { ok: ok(r.data) };
  } catch (e) {
    return { error: textoError(e) };
  }
}

const esquemaCambio = z.object({
  id,
  motivo: z.enum(MOTIVOS_DEVOLUCION, "Elige el motivo del cliente"),
  detalle: texto(300),
  items: z.array(z.object({ item: z.number().int(), cantidad }), "Los productos no son válidos").min(1, "Elige al menos un producto para devolver").max(50),
  nuevos: z
    .array(z.object({ producto_id: z.string().uuid("Elige el producto nuevo en cada línea"), cantidad }), "Los productos nuevos no son válidos")
    .min(1, "Elige al menos un producto nuevo")
    .max(50),
});

export async function solicitarCambio(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  let nuevo: string;
  try {
    await autorizarAccion("devoluciones.solicitar");
    const r = esquemaCambio.safeParse({
      id: f.get("id"),
      motivo: f.get("motivo"),
      detalle: f.get("detalle") ?? "",
      items: leerJson(f.get("items")),
      nuevos: leerJson(f.get("nuevos")),
    });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.rpc("solicitar_cambio", {
      p_orden: r.data.id,
      p_items: r.data.items,
      p_nuevos: r.data.nuevos,
      p_motivo: r.data.motivo,
      p_detalle: r.data.detalle || null,
    });
    if (error) return { error: textoError(error) };
    nuevo = data as string;
    revalidatePath("/", "layout");
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(`/devoluciones/cambios/${nuevo}`);
}

export async function resolverCambio(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(
    ["devoluciones.aprobar"],
    z.object({ id, motivo: texto(300), aprobar: z.boolean() }),
    { id: f.get("id"), motivo: f.get("motivo") ?? "", aprobar: f.get("decision") === "aprobar" },
    "resolver_cambio",
    (d) => ({ p_cambio: d.id, p_aprobar: d.aprobar, p_motivo: d.motivo || null }),
    (d) => (d.aprobar ? "Cambio aprobado. Logística espera los productos." : "Cambio negado. El producto nuevo volvió al inventario."),
  );
}

export async function anularCambio(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(
    ["devoluciones.solicitar", "devoluciones.aprobar"],
    z.object({ id, motivo: texto(300).min(3, "Escribe por qué se anula") }),
    { id: f.get("id"), motivo: f.get("motivo") ?? "" },
    "anular_cambio",
    (d) => ({ p_cambio: d.id, p_motivo: d.motivo }),
    () => "Cambio anulado. El producto nuevo volvió al inventario.",
  );
}

const DECISIONES = {
  seguir: "El cliente sigue con el cambio.",
  devolucion: "Quedó como devolución. La orden nueva se canceló.",
  cancelar: "Cambio cancelado. Todo queda como estaba y logística le regresa los productos.",
};
export async function decidirCambio(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(
    ["devoluciones.solicitar", "devoluciones.aprobar"],
    z.object({ id, decision: z.enum(["seguir", "devolucion", "cancelar"], "Elige qué decidió el cliente") }),
    { id: f.get("id"), decision: f.get("decision") },
    "decidir_cambio",
    (d) => ({ p_cambio: d.id, p_decision: d.decision }),
    (d) => DECISIONES[d.decision],
  );
}

const medio = z
  .object({ id, metodo: z.enum(MEDIOS_PAGO, "Elige el medio de pago"), referencia: texto(60) })
  .refine((d) => d.metodo === "Efectivo" || d.referencia !== "", "Escribe la referencia del pago");
const datosMedio = (f: FormData) => ({ id: f.get("id"), metodo: f.get("metodo"), referencia: f.get("referencia") ?? "" });
const parametrosMedio = (d: z.infer<typeof medio>) => ({ p_cambio: d.id, p_metodo: d.metodo, p_referencia: d.referencia || null });

export async function registrarPago(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(["devoluciones.solicitar", "devoluciones.aprobar"], medio, datosMedio(f), "registrar_pago_cambio", parametrosMedio, () => "Pago registrado. Falta que lo confirmen.");
}

export async function enviarSaldo(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(["devoluciones.aprobar"], medio, datosMedio(f), "enviar_saldo_cambio", parametrosMedio, () => "Dinero enviado al cliente. El cambio quedó terminado.");
}

export async function confirmarPago(_: EstadoCambio, f: FormData): Promise<EstadoCambio> {
  return ejecutar(
    ["devoluciones.aprobar"],
    z.object({ id, llego: z.enum(["si", "no"]) }),
    { id: f.get("id"), llego: f.get("llego") },
    "confirmar_pago_cambio",
    (d) => ({ p_cambio: d.id, p_llego: d.llego === "si" }),
    (d) => (d.llego === "si" ? "Pago confirmado. La orden nueva pasó a logística." : "Pago rechazado. El vendedor puede registrarlo de nuevo."),
  );
}
