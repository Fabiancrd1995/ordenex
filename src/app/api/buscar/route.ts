import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion, tiene } from "@/lib/auth";
import { buscarEn, type Modo } from "@/lib/busqueda";
import type { GrupoBusqueda } from "@/lib/buscador";
import { ESTADOS_ORDEN, ESTADOS_PROSPECTO, codigoOrden, fecha, pesos, terminoBusqueda } from "@/lib/formato";
import { crearClienteServidor } from "@/lib/supabase/server";

const POR_GRUPO = 5;
const unir = (...partes: (string | null | undefined)[]) => partes.filter(Boolean).join(" · ");

/**
 * Buscador general. Usa la sesión de quien busca: los permisos deciden qué grupos se consultan
 * y las políticas RLS qué registros aparecen. Es POST para que lo escrito no quede en la URL.
 */
export async function POST(peticion: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.debeCambiarClave) return NextResponse.json({ error: "sesion" }, { status: 401 });
  const cuerpo = (await peticion.json().catch(() => null)) as { q?: unknown } | null;
  const q = terminoBusqueda(typeof cuerpo?.q === "string" ? cuerpo.q : "");
  if (!q || (q.length < 2 && !/\d/.test(q))) return NextResponse.json({ grupos: [] });

  const supabase = await crearClienteServidor();
  const limite = POR_GRUPO - 1;
  const lista = (ruta: string, extra: Record<string, string> = {}) => `${ruta}?${new URLSearchParams({ ...extra, q })}`;
  // Primero las coincidencias exactas y después las parecidas (con errores de escritura).
  const revisar = async <T,>(consulta: (modo: Modo) => PromiseLike<{ data: unknown; count: number | null; error: unknown }>) => {
    const partes = await Promise.all([consulta("exactas"), consulta("parecidas")]);
    for (const r of partes) if (r.error) throw r.error;
    return {
      filas: partes.flatMap((r) => (r.data ?? []) as T[]).slice(0, POR_GRUPO),
      total: partes.reduce((s, r) => s + (r.count ?? 0), 0),
    };
  };

  async function ordenes(): Promise<GrupoBusqueda | null> {
    const verLista = tiene(sesion!, "ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas");
    if (!verLista && !tiene(sesion!, "logistica.ver")) return null;
    const { filas, total } = await revisar<{ id: string; numero: number; estado: string; total: number; guia: string | null; creado_en: string; clientes: { nombre: string } | null }>(
      (modo) =>
        buscarEn(supabase, "ordenes", q, "id, numero, estado, total, guia, creado_en, clientes(nombre)", { modo })
          .order("creado_en", { ascending: false })
          .order("numero", { ascending: false })
          .range(0, limite),
    );
    return {
      tipo: "ordenes",
      titulo: "Órdenes",
      total,
      verTodos: verLista ? lista("/ordenes") : null,
      filas: filas.map((x) => ({
        href: `/ordenes/${x.id}`,
        titulo: codigoOrden(x.numero),
        detalle: unir(x.clientes?.nombre, fecha(x.creado_en, false), x.guia && `Guía ${x.guia}`),
        valor: pesos(x.total),
        estado: ESTADOS_ORDEN[x.estado],
      })),
    };
  }

  async function clientes(): Promise<GrupoBusqueda | null> {
    if (!tiene(sesion!, "clientes.ver")) return null;
    const { filas, total } = await revisar<{ id: string; nombre: string; tipo_documento: string; documento: string | null; telefono: string | null; ciudad: string | null }>(
      (modo) =>
        buscarEn(supabase, "clientes", q, "id, nombre, tipo_documento, documento, telefono, ciudad", { modo })
          .order("nombre")
          .order("id")
          .range(0, limite),
    );
    return {
      tipo: "clientes",
      titulo: "Clientes",
      total,
      verTodos: lista("/clientes"),
      filas: filas.map((x) => ({
        href: `/clientes/${x.id}`,
        titulo: x.nombre,
        detalle: unir(x.documento && `${x.tipo_documento} ${x.documento}`, x.telefono, x.ciudad),
      })),
    };
  }

  async function prospectos(): Promise<GrupoBusqueda | null> {
    if (!tiene(sesion!, "prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos")) return null;
    const { filas, total } = await revisar<{ id: string; nombre: string; telefono: string | null; correo: string | null; ciudad: string | null; estado: string }>(
      (modo) =>
        buscarEn(supabase, "prospectos", q, "id, nombre, telefono, correo, ciudad, estado, creado_en", { modo })
          .order("creado_en", { ascending: false })
          .order("id")
          .range(0, limite),
    );
    return {
      tipo: "prospectos",
      titulo: "Prospectos",
      total,
      verTodos: lista("/prospectos", { estado: "todos" }),
      filas: filas.map((x) => ({
        href: `/prospectos/${x.id}`,
        titulo: x.nombre,
        detalle: unir(x.telefono, x.correo, x.ciudad),
        estado: ESTADOS_PROSPECTO[x.estado],
      })),
    };
  }

  async function productos(): Promise<GrupoBusqueda | null> {
    if (!tiene(sesion!, "productos.ver")) return null;
    const { filas, total } = await revisar<{ id: string; sku: string; nombre: string; tipo: string; precio: number; stock: number; categorias: { nombre: string } | null }>(
      (modo) =>
        buscarEn(supabase, "productos", q, "id, sku, nombre, tipo, precio, stock, categorias(nombre)", { modo })
          .eq("activo", true)
          .order("nombre")
          .order("id")
          .range(0, limite),
    );
    return {
      tipo: "productos",
      titulo: "Productos",
      total,
      verTodos: lista("/productos"),
      filas: filas.map((x) => ({
        href: `/productos/${x.id}`,
        titulo: x.nombre,
        detalle: unir(x.sku, x.categorias?.nombre),
        valor: pesos(x.precio),
        nota: x.tipo === "servicio" ? "Servicio" : `Stock ${x.stock}`,
      })),
    };
  }

  try {
    const grupos = (await Promise.all([ordenes(), clientes(), prospectos(), productos()])).filter((g) => g?.filas.length);
    return NextResponse.json({ grupos }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Buscador:", (e as { message?: string })?.message);
    return NextResponse.json({ error: "busqueda" }, { status: 500 });
  }
}
