import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion, tiene } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { ESTADOS_ORDEN, codigoOrden } from "@/lib/formato";
import { rangoDesdeParametros } from "@/lib/periodos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { reporteExcel } from "@/lib/reporte-excel";
import { alcanceReportes, cargarDevoluciones, cargarOrdenes, resumirVendedores } from "@/lib/reportes";

// Exporta el libro de Excel (tipo=excel) o CSV (separado por ";" y con BOM para que Excel en español lo abra bien).
function csv(filas: (string | number | null)[][]) {
  const celda = (v: string | number | null) => {
    let s = v === null ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@]/.test(s)) s = "'" + s; // evita inyección de fórmulas en Excel
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + filas.map((f) => f.map(celda).join(";")).join("\r\n");
}

const fechaLocal = (v: string | null) =>
  v ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" }).format(new Date(v)) : null;

export async function GET(req: NextRequest) {
  const sesion = await obtenerSesion();
  if (!sesion) return NextResponse.redirect(new URL("/login", req.url));
  if (!tiene(sesion, "reportes.propios", "reportes.grupo", "reportes.global")) {
    return new NextResponse("No tienes permiso.", { status: 403 });
  }
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const rango = rangoDesdeParametros(sp);
  const filtro = { desde: rango.desde, hasta: rango.hasta, grupo: sp.grupo, vendedor: sp.vendedor };
  const ordenes = await cargarOrdenes(sesion, filtro);

  if (sp.tipo === "excel") {
    const alcance = alcanceReportes(sesion);
    const supabase = await crearClienteServidor();
    const [devoluciones, empresa, { data: grupo }, { data: vendedor }] = await Promise.all([
      cargarDevoluciones(sesion, filtro),
      obtenerEmpresa(),
      sp.grupo && alcance === "global" ? supabase.from("grupos").select("nombre").eq("id", sp.grupo).maybeSingle() : { data: null },
      sp.vendedor && alcance !== "propio" ? supabase.from("perfiles").select("nombre_completo").eq("id", sp.vendedor).maybeSingle() : { data: null },
    ]);
    const filtros = [grupo && `Grupo: ${grupo.nombre}`, vendedor && `Vendedor: ${vendedor.nombre_completo}`].filter((x) => typeof x === "string");
    const libro = reporteExcel({ empresa, rango, ordenes, devoluciones, alcance, filtros, autor: sesion.nombre });
    return new NextResponse(new Uint8Array(libro), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="ordenex-reporte-${rango.desde}_${rango.hasta}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const tipo = sp.tipo === "vendedores" && alcanceReportes(sesion) !== "propio" ? "vendedores" : "ordenes";

  let filas: (string | number | null)[][];
  if (tipo === "ordenes") {
    filas = [
      ["Orden", "Fecha", "Estado", "Cliente", "Documento", "Ciudad", "Vendedor", "Grupo", "Productos", "Subtotal", "Descuento", "Total", "Comisión estimada", "Entregada"],
      ...ordenes.map((o) => [
        codigoOrden(o.numero),
        fechaLocal(o.creado_en),
        ESTADOS_ORDEN[o.estado]?.texto ?? o.estado,
        o.clientes?.nombre ?? null,
        o.clientes?.documento ?? null,
        o.clientes?.ciudad ?? null,
        o.vendedor?.nombre_completo ?? null,
        o.grupos?.nombre ?? null,
        o.orden_items.map((i) => `${i.cantidad} x ${i.descripcion}`).join(" | "),
        Number(o.subtotal),
        Number(o.descuento_total),
        Number(o.total),
        Math.round(o.orden_items.reduce((s, i) => s + (Number(i.total) * Number(i.comision_pct)) / 100, 0)),
        fechaLocal(o.entregada_en),
      ]),
    ];
  } else {
    filas = [
      ["Vendedor", "Órdenes válidas", "Ventas", "Ticket promedio", "Descuentos", "Entregadas", "Canceladas o rechazadas"],
      ...resumirVendedores(ordenes).map((r) => [r.nombre, r.ordenes, r.ventas, r.ordenes ? Math.round(r.ventas / r.ordenes) : 0, r.descuentos, r.entregadas, r.canceladas]),
    ];
  }

  return new NextResponse(csv(filas), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ordenex-${tipo}-${rango.desde}_${rango.hasta}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
