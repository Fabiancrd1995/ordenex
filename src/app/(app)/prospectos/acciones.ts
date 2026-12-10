"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { autorizarAccion, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { primerError } from "@/lib/validaciones";
import { ESTADOS_PROSPECTO, ORIGENES, TIPOS_DOCUMENTO, textoError } from "@/lib/formato";

export type Estado = { error?: string; ok?: string } | undefined;

const opc = (max = 200) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.string().trim().max(max).nullable());
const uuidOpc = z.preprocess((v) => (v === "" || v === null ? null : v), z.string().uuid().nullable());

const esquemaDatos = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del prospecto").max(120),
  telefono: opc(30),
  correo: z.preprocess((v) => (v === "" || v === null ? null : v), z.string().trim().email("El correo no es válido").nullable()),
  ciudad: opc(60),
  origen: z.enum(Object.keys(ORIGENES) as [string, ...string[]]),
  producto_interes_id: uuidOpc,
  interes: opc(500),
});

function leer(f: FormData) {
  return esquemaDatos.safeParse({
    nombre: f.get("nombre"),
    telefono: f.get("telefono"),
    correo: f.get("correo"),
    ciudad: f.get("ciudad"),
    origen: f.get("origen"),
    producto_interes_id: f.get("producto_interes_id"),
    interes: f.get("interes"),
  });
}

export async function crearProspecto(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    const sesion = await autorizarAccion("prospectos.crear");
    const r = leer(f);
    if (!r.success) return { error: primerError(r.error) };
    if (!r.data.telefono && !r.data.correo) return { error: "Registra al menos un teléfono o un correo de contacto." };
    const vendedor = tiene(sesion, "prospectos.asignar") ? (f.get("vendedor_id") as string) || null : sesion.id;

    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("prospectos")
      .insert({ ...r.data, vendedor_id: vendedor })
      .select("id")
      .single();
    if (error) return { error: textoError(error) };
    id = data.id;

    const nota = String(f.get("nota") ?? "").trim();
    const actividades = [{ prospecto_id: id, tipo: "nota", descripcion: `Prospecto registrado (origen: ${ORIGENES[r.data.origen]}).`, usuario_id: sesion.id }];
    if (nota) actividades.push({ prospecto_id: id, tipo: "nota", descripcion: nota.slice(0, 1000), usuario_id: sesion.id });
    await supabase.from("prospecto_actividades").insert(actividades);
    revalidatePath("/prospectos");
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(`/prospectos/${id}`);
}

export async function actualizarProspecto(_: Estado, f: FormData): Promise<Estado> {
  try {
    await autorizarAccion("prospectos.crear", "prospectos.asignar");
    const id = z.string().uuid().parse(f.get("id"));
    const r = leer(f);
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.from("prospectos").update(r.data).eq("id", id).select("id");
    if (error) return { error: textoError(error) };
    if (!data?.length) return { error: "No puedes editar este prospecto." };
    revalidatePath(`/prospectos/${id}`);
    return { ok: "Datos actualizados." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function registrarActividad(_: Estado, f: FormData): Promise<Estado> {
  try {
    const sesion = await autorizarAccion();
    const r = z
      .object({
        prospecto_id: z.string().uuid(),
        tipo: z.enum(["nota", "llamada", "whatsapp", "correo", "visita"]),
        descripcion: z.string().trim().min(2, "Escribe el detalle del seguimiento").max(1000),
      })
      .safeParse({ prospecto_id: f.get("prospecto_id"), tipo: f.get("tipo"), descripcion: f.get("descripcion") });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { error } = await supabase.from("prospecto_actividades").insert({ ...r.data, usuario_id: sesion.id });
    if (error) return { error: textoError(error) };

    // Un seguimiento a un prospecto nuevo lo pasa a «contactado»
    if (r.data.tipo !== "nota") {
      await supabase.from("prospectos").update({ estado: "contactado" }).eq("id", r.data.prospecto_id).eq("estado", "nuevo");
    }
    revalidatePath(`/prospectos/${r.data.prospecto_id}`);
    return { ok: "Seguimiento registrado." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function cambiarEstadoProspecto(_: Estado, f: FormData): Promise<Estado> {
  try {
    const sesion = await autorizarAccion();
    const id = z.string().uuid().parse(f.get("id"));
    const estado = z.enum(["nuevo", "contactado", "en_negociacion", "perdido"]).parse(f.get("estado"));
    const motivo = String(f.get("motivo") ?? "").trim();
    if (estado === "perdido" && motivo.length < 3) return { error: "Indica el motivo por el que se perdió el prospecto." };

    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("prospectos")
      .update({ estado, motivo_perdida: estado === "perdido" ? motivo : null })
      .eq("id", id)
      .select("id");
    if (error) return { error: textoError(error) };
    if (!data?.length) return { error: "No puedes modificar este prospecto." };
    await supabase.from("prospecto_actividades").insert({
      prospecto_id: id,
      tipo: "estado",
      descripcion: `Estado: ${ESTADOS_PROSPECTO[estado].texto}${estado === "perdido" ? ` — ${motivo}` : ""}`,
      usuario_id: sesion.id,
    });
    revalidatePath(`/prospectos/${id}`);
    revalidatePath("/prospectos");
    return { ok: "Estado actualizado." };
  } catch (e) {
    return { error: textoError(e) };
  }
}

export async function asignarProspecto(_: Estado, f: FormData): Promise<Estado> {
  try {
    const sesion = await autorizarAccion("prospectos.asignar");
    const id = z.string().uuid().parse(f.get("id"));
    const vendedor = z.string().uuid("Selecciona un vendedor").parse(f.get("vendedor_id"));
    const supabase = await crearClienteServidor();
    const { data: v } = await supabase.from("perfiles").select("nombre_completo").eq("id", vendedor).maybeSingle();
    if (!v) return { error: "El vendedor no está en tu alcance." };
    const { error } = await supabase.from("prospectos").update({ vendedor_id: vendedor }).eq("id", id);
    if (error) return { error: textoError(error) };
    await supabase
      .from("prospecto_actividades")
      .insert({ prospecto_id: id, tipo: "asignacion", descripcion: `Asignado a ${v.nombre_completo}`, usuario_id: sesion.id });
    revalidatePath(`/prospectos/${id}`);
    return { ok: `Asignado a ${v.nombre_completo}.` };
  } catch (e) {
    return { error: textoError(e) };
  }
}

const esquemaCliente = z.object({
  tipo_documento: z.enum(TIPOS_DOCUMENTO),
  documento: z.string().trim().min(4, "Escribe el número de documento").max(20).regex(/^[0-9A-Za-z.-]+$/, "Documento no válido"),
  nombre: z.string().trim().min(2, "Escribe el nombre del cliente").max(120),
  telefono: opc(30),
  correo: z.preprocess((v) => (v === "" || v === null ? null : v), z.string().trim().email("El correo no es válido").nullable()),
  ciudad: opc(60),
  direccion: opc(200),
});

export async function convertirEnCliente(_: Estado, f: FormData): Promise<Estado> {
  let destino: string;
  try {
    const sesion = await autorizarAccion("clientes.gestionar");
    const prospectoId = z.string().uuid().parse(f.get("prospecto_id"));
    const r = esquemaCliente.safeParse({
      tipo_documento: f.get("tipo_documento"),
      documento: f.get("documento"),
      nombre: f.get("nombre"),
      telefono: f.get("telefono"),
      correo: f.get("correo"),
      ciudad: f.get("ciudad"),
      direccion: f.get("direccion"),
    });
    if (!r.success) return { error: primerError(r.error) };
    const supabase = await crearClienteServidor();
    const { data: prospecto } = await supabase.from("prospectos").select("id, vendedor_id, cliente_id").eq("id", prospectoId).maybeSingle();
    if (!prospecto) return { error: "El prospecto no existe o no está a tu cargo." };

    // ¿Ya existe un cliente con ese documento que yo pueda ver? Se reutiliza.
    const { data: existente } = await supabase
      .from("clientes")
      .select("id")
      .eq("tipo_documento", r.data.tipo_documento)
      .eq("documento", r.data.documento)
      .maybeSingle();

    let clienteId = existente?.id as string | undefined;
    if (!clienteId) {
      const { data, error } = await supabase
        .from("clientes")
        .insert({ ...r.data, vendedor_id: prospecto.vendedor_id ?? sesion.id })
        .select("id")
        .single();
      if (error) {
        return {
          error:
            error.code === "23505"
              ? "Ya existe un cliente con ese documento a cargo de otro vendedor. Pide al coordinador que lo revise."
              : textoError(error),
        };
      }
      clienteId = data.id;
    }
    await supabase.from("prospectos").update({ cliente_id: clienteId, estado: "en_negociacion" }).eq("id", prospectoId).neq("estado", "ganado");
    await supabase.from("prospecto_actividades").insert({
      prospecto_id: prospectoId,
      tipo: "nota",
      descripcion: existente ? "Vinculado a un cliente existente." : "Se registró como cliente con sus datos completos.",
      usuario_id: sesion.id,
    });
    revalidatePath(`/prospectos/${prospectoId}`);
    destino = `/ordenes/nueva?cliente=${clienteId}&prospecto=${prospectoId}`;
  } catch (e) {
    return { error: textoError(e) };
  }
  redirect(destino);
}
