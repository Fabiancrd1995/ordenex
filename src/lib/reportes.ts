import "server-only";
import { crearClienteServidor } from "@/lib/supabase/server";
import { tiene, type Sesion } from "@/lib/auth";
import { ORIGENES } from "@/lib/formato";
import { hoyLocal, inicioDia, sumarDias } from "@/lib/periodos";

export const ESTADOS_VENTA = ["confirmada", "en_preparacion", "despachada", "entregada"];

const MAXIMO_ORDENES = 20_000;

export type Filtro = { desde: string; hasta: string; grupo?: string; vendedor?: string };

export type OrdenReporte = {
  id: string;
  numero: number;
  estado: string;
  subtotal: number;
  descuento_total: number;
  total: number;
  creado_en: string;
  confirmada_en: string | null;
  entregada_en: string | null;
  vendedor_id: string | null;
  grupo_id: string | null;
  clientes: { nombre: string; documento: string | null; ciudad: string | null } | null;
  vendedor: { nombre_completo: string } | null;
  grupos: { nombre: string } | null;
  orden_items: { descripcion: string; cantidad: number; total: number; comision_pct: number; productos: { sku: string; categorias: { nombre: string } | null } | null }[];
};

export type Barra = { etiqueta: string; valor: number; detalle?: string };

/** Alcance del usuario en reportes: propio, grupo o global (además lo limita RLS). */
export function alcanceReportes(sesion: Sesion) {
  if (tiene(sesion, "reportes.global")) return "global" as const;
  if (tiene(sesion, "reportes.grupo")) return "grupo" as const;
  return "propio" as const;
}

const local = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(iso));

export async function cargarOrdenes(sesion: Sesion, f: Filtro) {
  const alcance = alcanceReportes(sesion);
  const supabase = await crearClienteServidor();
  const base = () => {
    let q = supabase
      .from("ordenes")
      .select(
        `id, numero, estado, subtotal, descuento_total, total, creado_en, confirmada_en, entregada_en, vendedor_id, grupo_id,
         clientes(nombre, documento, ciudad), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo), grupos(nombre),
         orden_items(descripcion, cantidad, total, comision_pct, productos(sku, categorias(nombre)))`,
      )
      .gte("creado_en", inicioDia(f.desde))
      .lt("creado_en", inicioDia(sumarDias(f.hasta, 1)))
      .order("creado_en", { ascending: true })
      .order("numero");
    if (alcance === "propio") q = q.eq("vendedor_id", sesion.id);
    if (f.grupo && alcance === "global") q = q.eq("grupo_id", f.grupo);
    if (f.vendedor && alcance !== "propio") q = q.eq("vendedor_id", f.vendedor);
    return q;
  };
  // La API entrega máximo 1.000 filas por consulta: se piden por tandas para que los totales estén completos.
  const ordenes: OrdenReporte[] = [];
  while (ordenes.length < MAXIMO_ORDENES) {
    const { data, error } = await base().range(ordenes.length, ordenes.length + 999);
    if (error) throw error;
    ordenes.push(...(data as unknown as OrdenReporte[]));
    if (data.length < 1000) break;
  }
  return ordenes;
}

export type DevolucionReporte = {
  numero: number | null;
  tipo: "rechazo" | "devolucion";
  estado: string;
  regreso: string | null;
  motivo: string;
  valor: number;
  valor_aceptado: number;
  comision_descontada: number;
  cerrada_en: string;
  ordenes: { numero: number; vendedor_id: string | null; grupo_id: string | null; clientes: { nombre: string } | null; vendedor: { nombre_completo: string } | null };
  devolucion_items: { descripcion: string; cantidad: number; buenas: number; ko_fabrica: number; ko_transporte: number; no_aceptadas: number }[];
};

/** Rechazos y devoluciones que logística terminó de revisar en el periodo: cuentan en el mes en que se cierran, no en el de la venta. */
export async function cargarDevoluciones(sesion: Sesion, f: Filtro) {
  const alcance = alcanceReportes(sesion);
  const supabase = await crearClienteServidor();
  const devoluciones: DevolucionReporte[] = [];
  while (devoluciones.length < MAXIMO_ORDENES) {
    let q = supabase
      .from("devoluciones")
      .select(
        `id, numero, tipo, estado, regreso, motivo, valor, valor_aceptado, comision_descontada, cerrada_en,
         ordenes!inner(numero, vendedor_id, grupo_id, clientes(nombre), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo)),
         devolucion_items(descripcion, cantidad, buenas, ko_fabrica, ko_transporte, no_aceptadas)`,
      )
      .in("estado", ["aceptada", "no_aceptada"])
      .gte("cerrada_en", inicioDia(f.desde))
      .lt("cerrada_en", inicioDia(sumarDias(f.hasta, 1)))
      .order("cerrada_en")
      .order("id");
    if (alcance === "propio") q = q.eq("ordenes.vendedor_id", sesion.id);
    if (f.grupo && alcance === "global") q = q.eq("ordenes.grupo_id", f.grupo);
    if (f.vendedor && alcance !== "propio") q = q.eq("ordenes.vendedor_id", f.vendedor);
    const { data, error } = await q.range(devoluciones.length, devoluciones.length + 999);
    if (error) throw error;
    devoluciones.push(...(data as unknown as DevolucionReporte[]));
    if (data.length < 1000) break;
  }
  return devoluciones;
}

export const valorDevuelto = (xs: DevolucionReporte[]) => xs.reduce((s, d) => s + Number(d.valor_aceptado), 0);

/** Totales por vendedor, de mayor a menor venta. */
export function resumirVendedores(ordenes: OrdenReporte[]) {
  const m = new Map<string, { nombre: string; ordenes: number; ventas: number; descuentos: number; entregadas: number; canceladas: number }>();
  for (const o of ordenes) {
    const k = o.vendedor_id ?? "—";
    const r = m.get(k) ?? { nombre: o.vendedor?.nombre_completo ?? "Sin vendedor", ordenes: 0, ventas: 0, descuentos: 0, entregadas: 0, canceladas: 0 };
    if (ESTADOS_VENTA.includes(o.estado)) {
      r.ordenes += 1;
      r.ventas += Number(o.total);
      r.descuentos += Number(o.descuento_total);
    }
    if (o.estado === "entregada") r.entregadas += 1;
    if (o.estado === "cancelada" || o.estado === "rechazada") r.canceladas += 1;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.ventas - a.ventas);
}

export async function cargarReporte(sesion: Sesion, f: Filtro) {
  const supabase = await crearClienteServidor();
  const alcance = alcanceReportes(sesion);
  let qp = supabase
    .from("prospectos")
    .select("estado, origen, vendedor_id")
    .gte("creado_en", inicioDia(f.desde))
    .lt("creado_en", inicioDia(sumarDias(f.hasta, 1)))
    .limit(5000);
  if (alcance === "propio") qp = qp.eq("vendedor_id", sesion.id);
  if (f.vendedor && alcance !== "propio") qp = qp.eq("vendedor_id", f.vendedor);

  let qc = supabase
    .from("comisiones")
    .select("valor, vendedor_id, grupo_id")
    .gte("causada_en", inicioDia(f.desde))
    .lt("causada_en", inicioDia(sumarDias(f.hasta, 1)));
  if (alcance === "propio") qc = qc.eq("vendedor_id", sesion.id);
  if (f.grupo && alcance === "global") qc = qc.eq("grupo_id", f.grupo);
  if (f.vendedor && alcance !== "propio") qc = qc.eq("vendedor_id", f.vendedor);

  const mes = hoyLocal().slice(0, 7);
  const [ordenes, devoluciones, devueltasMes, { data: prospectos }, { data: comisiones }, { data: grupos }, { data: delMes }] = await Promise.all([
    cargarOrdenes(sesion, f),
    cargarDevoluciones(sesion, f),
    cargarDevoluciones(sesion, { desde: `${mes}-01`, hasta: hoyLocal() }),
    qp,
    qc,
    supabase.from("grupos").select("id, nombre, meta_mensual, coordinador_id").eq("activo", true).order("nombre"),
    // Ventas del mes en curso para el cumplimiento de metas
    (() => {
      let q = supabase.from("ordenes").select("total, grupo_id, vendedor_id").in("estado", ESTADOS_VENTA).gte("creado_en", inicioDia(`${mes}-01`));
      if (alcance === "propio") q = q.eq("vendedor_id", sesion.id);
      return q.limit(5000);
    })(),
  ]);

  const ventas = ordenes.filter((o) => ESTADOS_VENTA.includes(o.estado));
  const totalVentas = ventas.reduce((s, o) => s + Number(o.total), 0);
  const subtotal = ventas.reduce((s, o) => s + Number(o.subtotal), 0);
  const descuentos = ventas.reduce((s, o) => s + Number(o.descuento_total), 0);
  const entregadas = ventas.filter((o) => o.estado === "entregada" && o.entregada_en && o.confirmada_en);
  const horasEntrega = entregadas.length
    ? entregadas.reduce((s, o) => s + (Date.parse(o.entregada_en!) - Date.parse(o.confirmada_en!)) / 36e5, 0) / entregadas.length
    : null;

  const pros = prospectos ?? [];
  const ganados = pros.filter((p) => p.estado === "ganado").length;
  const perdidos = pros.filter((p) => p.estado === "perdido").length;

  // Ventas por día (o por mes si el rango es largo)
  const dias = Math.round((Date.parse(f.hasta) - Date.parse(f.desde)) / 864e5) + 1;
  const porMes = dias > 62;
  const serie = new Map<string, number>();
  if (porMes) {
    for (let d = f.desde.slice(0, 7); d <= f.hasta.slice(0, 7); d = sumarDias(`${d}-28`, 7).slice(0, 7)) serie.set(d, 0);
  } else {
    for (let d = f.desde; d <= f.hasta; d = sumarDias(d, 1)) serie.set(d, 0);
  }
  for (const o of ventas) {
    const k = porMes ? local(o.creado_en).slice(0, 7) : local(o.creado_en);
    if (serie.has(k)) serie.set(k, serie.get(k)! + Number(o.total));
  }

  const agrupar = <T,>(xs: T[], clave: (x: T) => string, valor: (x: T) => number) => {
    const m = new Map<string, { valor: number; n: number }>();
    for (const x of xs) {
      const k = clave(x);
      const r = m.get(k) ?? { valor: 0, n: 0 };
      r.valor += valor(x);
      r.n += 1;
      m.set(k, r);
    }
    return [...m.entries()].map(([etiqueta, r]) => ({ etiqueta, ...r })).sort((a, b) => b.valor - a.valor);
  };

  const items = ventas.flatMap((o) => o.orden_items);
  const vendedores = agrupar(ventas, (o) => o.vendedor?.nombre_completo ?? "Sin vendedor", (o) => Number(o.total));
  const productos = agrupar(items, (i) => i.descripcion, (i) => Number(i.total));
  const categorias = agrupar(items, (i) => i.productos?.categorias?.nombre ?? "Sin categoría", (i) => Number(i.total));
  const motivos = agrupar(devoluciones, (d) => d.motivo, () => 1);
  const origenes = agrupar(pros, (p) => ORIGENES[p.origen] ?? p.origen, () => 1);

  // Metas del mes: grupos en el alcance del usuario
  const visibles = (grupos ?? []).filter((g) =>
    alcance === "global" ? !f.grupo || g.id === f.grupo : alcance === "grupo" ? g.coordinador_id === sesion.id : g.id === sesion.grupoId,
  );
  const metas = visibles.map((g) => {
    const vendido = (delMes ?? [])
      .filter((o) => o.grupo_id === g.id && (alcance !== "propio" || o.vendedor_id === sesion.id))
      .reduce((s, o) => s + Number(o.total), 0);
    // La meta se cumple con ventas netas: lo que se devolvió este mes se resta.
    const devuelto = valorDevuelto(devueltasMes.filter((d) => d.ordenes.grupo_id === g.id));
    return { id: g.id, nombre: g.nombre, meta: Number(g.meta_mensual), vendido: Math.max(0, vendido - devuelto) };
  });

  return {
    alcance,
    ordenes,
    kpis: {
      ventas: totalVentas,
      ordenes: ventas.length,
      ticket: ventas.length ? totalVentas / ventas.length : 0,
      descuentoPct: subtotal ? (descuentos / subtotal) * 100 : 0,
      pendientes: ordenes.filter((o) => o.estado === "pendiente_aprobacion").length,
      canceladas: ordenes.filter((o) => o.estado === "cancelada" || o.estado === "rechazada").length,
      porDespachar: ordenes.filter((o) => ["confirmada", "en_preparacion"].includes(o.estado)).length,
      prospectos: pros.length,
      conversion: ganados + perdidos ? (ganados / (ganados + perdidos)) * 100 : null,
      devuelto: valorDevuelto(devoluciones),
      devoluciones: devoluciones.filter((d) => d.tipo === "devolucion" && d.estado === "aceptada").length,
      noRecibidas: devoluciones.filter((d) => d.tipo === "rechazo").length,
      comisiones: (comisiones ?? []).reduce((s, c) => s + Number(c.valor), 0),
      horasEntrega,
    },
    serie: [...serie.entries()].map(([etiqueta, valor]) => ({ etiqueta, valor })),
    porMes,
    vendedores,
    productos: productos.slice(0, 8),
    categorias,
    origenes,
    motivos,
    metas,
  };
}

/** Ventas de un rango, resumidas por día local. Consulta liviana para comparar periodos en el inicio. */
export async function ventasPorDia(sesion: Sesion, f: Pick<Filtro, "desde" | "hasta">) {
  const supabase = await crearClienteServidor();
  let q = supabase
    .from("ordenes")
    .select("total, creado_en")
    .in("estado", ESTADOS_VENTA)
    .gte("creado_en", inicioDia(f.desde))
    .lt("creado_en", inicioDia(sumarDias(f.hasta, 1)))
    .limit(5000);
  if (alcanceReportes(sesion) === "propio") q = q.eq("vendedor_id", sesion.id);
  const { data } = await q;

  const dias = new Map<string, { valor: number; ordenes: number }>();
  for (let d = f.desde; d <= f.hasta; d = sumarDias(d, 1)) dias.set(d, { valor: 0, ordenes: 0 });
  for (const o of data ?? []) {
    const dia = dias.get(local(o.creado_en));
    if (!dia) continue;
    dia.valor += Number(o.total);
    dia.ordenes += 1;
  }
  return [...dias.values()];
}
