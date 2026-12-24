import "server-only";
import type { Empresa } from "@/lib/empresa";
import { ESTADOS_ORDEN, ZONA, codigoOrden } from "@/lib/formato";
import { estadoDevolucion, referencia } from "@/lib/devoluciones";
import type { Rango } from "@/lib/periodos";
import { ESTADOS_VENTA, resumirVendedores, valorDevuelto, type DevolucionReporte, type OrdenReporte } from "@/lib/reportes";
import { TEMAS, mezclar, variablesTema } from "@/lib/tema";
import { columna, crearXlsx, fechaExcel, type Celda, type Estilo, type Hoja } from "@/lib/xlsx";

type Columna = { t: string; ancho: number; e?: Estilo };

/** Tabla con encabezado, filtros y fila de totales. `totales` indica qué columnas se suman. */
function hojaTabla(nombre: string, columnas: Columna[], datos: (string | number | null)[][], total: { texto: string; columnas: number[]; si?: { columna: number; valor: string } }): Hoja {
  const ultima = datos.length + 1;
  const totalDe = (j: number): Celda => {
    const e = columnas[j].e === "moneda" ? "totalMoneda" : "totalEntero";
    if (!total.columnas.includes(j)) return { v: null, e: "total" };
    const { si } = total;
    const c = columna(j + 1);
    const suma = datos.reduce((s, f) => s + (!si || f[si.columna] === si.valor ? Number(f[j] ?? 0) : 0), 0);
    if (!datos.length) return { v: 0, e };
    const s = si && columna(si.columna + 1);
    return { v: suma, e, formula: si ? `SUMIFS(${c}2:${c}${ultima},${s}2:${s}${ultima},"${si.valor}")` : `SUM(${c}2:${c}${ultima})` };
  };
  return {
    nombre,
    anchos: columnas.map((c) => c.ancho),
    tabla: { fila: 1, ultima },
    filas: [
      columnas.map((c) => ({ v: c.t, e: c.e === "moneda" || c.e === "entero" ? ("encabezadoNumero" as const) : ("encabezado" as const) })),
      ...datos.map((f) => f.map((v, j): Celda => (v === null ? null : { v, e: columnas[j].e }))),
      columnas.map((_, j) => (j === 0 ? { v: total.texto, e: "total" as const } : totalDe(j))),
    ],
  };
}

export function reporteExcel(p: { empresa: Empresa; rango: Rango; ordenes: OrdenReporte[]; devoluciones: DevolucionReporte[]; alcance: "global" | "grupo" | "propio"; filtros: string[]; autor: string }) {
  const ventas = p.ordenes.filter((o) => ESTADOS_VENTA.includes(o.estado));
  const suma = (f: (o: OrdenReporte) => number) => ventas.reduce((s, o) => s + f(o), 0);
  const total = suma((o) => Number(o.total));
  const devuelto = valorDevuelto(p.devoluciones);
  const comision = (o: OrdenReporte) => Math.round(o.orden_items.reduce((s, i) => s + (Number(i.total) * Number(i.comision_pct)) / 100, 0));
  const dia = (d: string) => new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const ahora = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: ZONA }).format(new Date());

  const indicador = (t: string, v: number, e: Estilo): Celda[] => [t, { v, e }];
  const resumen: Hoja = {
    nombre: "Resumen",
    anchos: [38, 22],
    filas: [
      [{ v: p.empresa.nombre, e: "titulo" }],
      [{ v: `Reporte de ventas · ${dia(p.rango.desde)} a ${dia(p.rango.hasta)}`, e: "tenue" }],
      [{ v: [{ global: "Toda la empresa", grupo: "Grupo a cargo", propio: "Gestión propia" }[p.alcance], ...p.filtros].join(" · "), e: "tenue" }],
      [],
      [{ v: "Indicador", e: "encabezado" }, { v: "Valor", e: "encabezadoNumero" }],
      indicador("Ventas", total, "moneda"),
      indicador("Devoluciones aceptadas en el periodo", devuelto, "moneda"),
      indicador("Ventas netas", total - devuelto, "moneda"),
      indicador("Órdenes vendidas", ventas.length, "entero"),
      indicador("Ticket promedio", ventas.length ? Math.round(total / ventas.length) : 0, "moneda"),
      indicador("Descuentos otorgados", suma((o) => Number(o.descuento_total)), "moneda"),
      indicador("Unidades vendidas", suma((o) => o.orden_items.reduce((s, i) => s + i.cantidad, 0)), "entero"),
      indicador("Órdenes pendientes de aprobación", p.ordenes.filter((o) => o.estado === "pendiente_aprobacion").length, "entero"),
      indicador("Órdenes canceladas o rechazadas", p.ordenes.filter((o) => o.estado === "cancelada" || o.estado === "rechazada").length, "entero"),
      indicador("Pedidos no recibidos por el cliente", p.devoluciones.filter((d) => d.tipo === "rechazo").length, "entero"),
      [],
      [{ v: "Cuentan como venta las órdenes confirmadas, en preparación, despachadas y entregadas.", e: "tenue" }],
      [{ v: "Las devoluciones se restan en el periodo en que se cierran, aunque la venta sea anterior.", e: "tenue" }],
      [{ v: `Generado el ${ahora} por ${p.autor}`, e: "tenue" }],
    ],
  };

  const ordenes = hojaTabla(
    "Órdenes",
    [
      { t: "Orden", ancho: 17 },
      { t: "Fecha", ancho: 18, e: "fecha" },
      { t: "Estado", ancho: 24 },
      { t: "Es venta", ancho: 12 },
      { t: "Cliente", ancho: 32 },
      { t: "Documento", ancho: 16 },
      { t: "Ciudad", ancho: 16 },
      { t: "Vendedor", ancho: 26 },
      { t: "Grupo", ancho: 18 },
      { t: "Productos", ancho: 48 },
      { t: "Subtotal", ancho: 15, e: "moneda" },
      { t: "Descuento", ancho: 15, e: "moneda" },
      { t: "Total", ancho: 15, e: "moneda" },
      { t: "Comisión estimada", ancho: 20, e: "moneda" },
      { t: "Entregada", ancho: 18, e: "fecha" },
    ],
    p.ordenes.map((o) => [
      codigoOrden(o.numero),
      fechaExcel(o.creado_en),
      ESTADOS_ORDEN[o.estado]?.texto ?? o.estado,
      ESTADOS_VENTA.includes(o.estado) ? "Sí" : "No",
      o.clientes?.nombre ?? null,
      o.clientes?.documento ?? null,
      o.clientes?.ciudad ?? null,
      o.vendedor?.nombre_completo ?? null,
      o.grupos?.nombre ?? null,
      o.orden_items.map((i) => `${i.cantidad} x ${i.descripcion}`).join(", "),
      Number(o.subtotal),
      Number(o.descuento_total),
      Number(o.total),
      comision(o),
      fechaExcel(o.entregada_en),
    ]),
    { texto: "Total de ventas", columnas: [10, 11, 12, 13], si: { columna: 3, valor: "Sí" } },
  );

  const vendedores = hojaTabla(
    "Vendedores",
    [
      { t: "Vendedor", ancho: 30 },
      { t: "Órdenes vendidas", ancho: 20, e: "entero" },
      { t: "Ventas", ancho: 17, e: "moneda" },
      { t: "Ticket promedio", ancho: 19, e: "moneda" },
      { t: "Descuentos", ancho: 16, e: "moneda" },
      { t: "Entregadas", ancho: 15, e: "entero" },
      { t: "Canceladas o rechazadas", ancho: 27, e: "entero" },
    ],
    resumirVendedores(p.ordenes).map((r) => [r.nombre, r.ordenes, r.ventas, r.ordenes ? Math.round(r.ventas / r.ordenes) : 0, r.descuentos, r.entregadas, r.canceladas]),
    { texto: "Total", columnas: [1, 2, 4, 5, 6] },
  );

  const porProducto = new Map<string, { sku: string | null; nombre: string; categoria: string; unidades: number; ordenes: Set<string>; ventas: number }>();
  for (const o of ventas) {
    for (const i of o.orden_items) {
      const clave = i.productos?.sku ?? i.descripcion;
      const r = porProducto.get(clave) ?? { sku: i.productos?.sku ?? null, nombre: i.descripcion, categoria: i.productos?.categorias?.nombre ?? "Sin categoría", unidades: 0, ordenes: new Set<string>(), ventas: 0 };
      r.unidades += i.cantidad;
      r.ventas += Number(i.total);
      r.ordenes.add(o.id);
      porProducto.set(clave, r);
    }
  }
  const productos = hojaTabla(
    "Productos",
    [
      { t: "SKU", ancho: 17 },
      { t: "Producto", ancho: 42 },
      { t: "Categoría", ancho: 20 },
      { t: "Unidades", ancho: 14, e: "entero" },
      { t: "Órdenes", ancho: 13, e: "entero" },
      { t: "Ventas", ancho: 17, e: "moneda" },
    ],
    [...porProducto.values()].sort((a, b) => b.ventas - a.ventas).map((r) => [r.sku, r.nombre, r.categoria, r.unidades, r.ordenes.size, r.ventas]),
    { texto: "Total", columnas: [3, 5] },
  );

  const devoluciones = hojaTabla(
    "Devoluciones",
    [
      { t: "Referencia", ancho: 17 },
      { t: "Orden", ancho: 17 },
      { t: "Cerrada", ancho: 18, e: "fecha" },
      { t: "Tipo", ancho: 16 },
      { t: "Resultado", ancho: 20 },
      { t: "Cliente", ancho: 32 },
      { t: "Vendedor", ancho: 26 },
      { t: "Motivo", ancho: 28 },
      { t: "Productos", ancho: 48 },
      { t: "Al inventario", ancho: 17, e: "entero" },
      { t: "KO", ancho: 9, e: "entero" },
      { t: "No aceptadas", ancho: 17, e: "entero" },
      { t: "Por devolver", ancho: 17, e: "moneda" },
      { t: "Comisión descontada", ancho: 23, e: "moneda" },
    ],
    p.devoluciones.map((d) => {
      const unidades = (f: (i: DevolucionReporte["devolucion_items"][number]) => number) => d.devolucion_items.reduce((s, i) => s + f(i), 0);
      return [
        referencia(d, d.ordenes.numero),
        codigoOrden(d.ordenes.numero),
        fechaExcel(d.cerrada_en),
        d.tipo === "rechazo" ? "No recibida" : "Devolución",
        estadoDevolucion(d).texto,
        d.ordenes.clientes?.nombre ?? null,
        d.ordenes.vendedor?.nombre_completo ?? null,
        d.motivo,
        d.devolucion_items.map((i) => `${i.cantidad} x ${i.descripcion}`).join(", "),
        unidades((i) => i.buenas),
        unidades((i) => i.ko_fabrica + i.ko_transporte),
        unidades((i) => i.no_aceptadas),
        Number(d.valor_aceptado),
        Number(d.comision_descontada),
      ];
    }),
    { texto: "Total", columnas: [9, 10, 11, 12, 13] },
  );

  const marca = p.empresa.color_marca ?? TEMAS[p.empresa.tema].marca;
  const sobreMarca = variablesTema("claro", marca)["--color-sobre-marca"];
  return crearXlsx([resumen, ordenes, ...(p.alcance === "propio" ? [] : [vendedores]), productos, devoluciones], { marca, sobreMarca, suave: mezclar("#ffffff", marca, 0.14) });
}
