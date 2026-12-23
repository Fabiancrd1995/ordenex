import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { obtenerSesion } from "@/lib/auth";
import { COLUMNAS_NOTIFICACION, aNotificacion } from "@/lib/notificaciones";
import { crearClienteServidor } from "@/lib/supabase/server";

const EN_LA_CAMPANA = 8;
const SIN_GUARDAR = { "Cache-Control": "no-store" };

/** Últimos avisos y cuántos faltan por leer. RLS entrega solo los de quien consulta. */
export async function GET() {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.debeCambiarClave) return NextResponse.json({ error: "sesion" }, { status: 401 });
  const supabase = await crearClienteServidor();
  const [ultimas, pendientes] = await Promise.all([
    supabase.from("notificaciones").select(COLUMNAS_NOTIFICACION).order("creado_en", { ascending: false }).order("id", { ascending: false }).limit(EN_LA_CAMPANA),
    supabase.from("notificaciones").select("id", { count: "exact", head: true }).is("leida_en", null),
  ]);
  const error = ultimas.error ?? pendientes.error;
  if (error || !ultimas.data) {
    console.error("Notificaciones:", error?.message);
    return NextResponse.json({ error: "consulta" }, { status: 500 });
  }
  return NextResponse.json({ filas: ultimas.data.map(aNotificacion), sinLeer: pendientes.count ?? 0 }, { headers: SIN_GUARDAR });
}

const cambio = z.object({ id: z.number().int().positive(), leida: z.boolean() });

/** Marca un aviso propio como leído o como no leído. */
export async function PATCH(peticion: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.debeCambiarClave) return NextResponse.json({ error: "sesion" }, { status: 401 });
  const datos = cambio.safeParse(await peticion.json().catch(() => null));
  if (!datos.success) return NextResponse.json({ error: "datos" }, { status: 400 });
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("notificaciones")
    .update({ leida_en: datos.data.leida ? new Date().toISOString() : null })
    .eq("id", datos.data.id)
    .select("id");
  if (error) {
    console.error("Notificaciones:", error.message);
    return NextResponse.json({ error: "consulta" }, { status: 500 });
  }
  if (!data.length) return NextResponse.json({ error: "no-existe" }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: SIN_GUARDAR });
}
