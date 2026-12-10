"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { TIPOS_DOCUMENTO, textoError } from "@/lib/formato";

export type Estado = { error?: string; ok?: string } | undefined;

const opc = (max = 200) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.string().trim().max(max).nullable());

const esquema = z.object({
  tipo_documento: z.enum(TIPOS_DOCUMENTO),
  documento: z.string().trim().min(4, "Escribe el número de documento").max(20).regex(/^[0-9A-Za-z.-]+$/, "Documento no válido"),
  nombre: z.string().trim().min(2, "Escribe el nombre del cliente").max(120),
  telefono: opc(30),
  correo: z.preprocess((v) => (v === "" || v === null ? null : v), z.string().trim().email("El correo no es válido").nullable()),
  ciudad: opc(60),
  direccion: opc(200),
  notas: opc(1000),
});

function leer(f: FormData) {
  return esquema.safeParse(Object.fromEntries(["tipo_documento", "documento", "nombre", "telefono", "correo", "ciudad", "direccion", "notas"].map((k) => [k, f.get(k)])));
}

export async function crearCliente(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    const sesion = await autorizarAccion("clientes.gestionar");
    const r = leer(f);
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.from("clientes").insert({ ...r.data, vendedor_id: sesion.id }).select("id").single();
    if (error) {
      return { error: error.code === "23505" ? "Ya existe un cliente con ese documento." : textoError(error) };
    }
    id = data.id;
    revalidatePath("/clientes");
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(f.get("siguiente") === "orden" ? `/ordenes/nueva?cliente=${id}` : `/clientes/${id}`);
}

export async function actualizarCliente(_: Estado, f: FormData): Promise<Estado> {
  try {
    await autorizarAccion("clientes.gestionar");
    const id = z.string().uuid().parse(f.get("id"));
    const r = leer(f);
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.from("clientes").update(r.data).eq("id", id).select("id");
    if (error) return { error: error.code === "23505" ? "Ya existe otro cliente con ese documento." : textoError(error) };
    if (!data?.length) return { error: "No puedes editar este cliente." };
    revalidatePath(`/clientes/${id}`);
    return { ok: "Datos del cliente actualizados." };
  } catch (e) {
    return { error: textoError(e) };
  }
}
