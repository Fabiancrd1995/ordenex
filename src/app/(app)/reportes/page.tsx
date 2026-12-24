import type { Metadata } from "next";
import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { vendedoresAsignables } from "@/lib/comercial";
import { pesos } from "@/lib/formato";
import { rangoDesdeParametros, rangos } from "@/lib/periodos";
import { cargarReporte } from "@/lib/reportes";
import { Boton, Encabezado, Entrada, Selector, Tarjeta } from "@/components/ui";
import { Barras, Columnas, Meta } from "@/components/graficas";

export const metadata: Metadata = { title: "Reportes y KPIs" };

const compacto = (v: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", notation: "compact", maximumFractionDigits: 1 }).format(v);

export default async function Reportes({ searchParams }: PageProps<"/reportes">) {
  const sesion = await exigirPermiso("reportes.propios", "reportes.grupo", "reportes.global");
  const sp = await searchParams;
  const rango = rangoDesdeParametros(sp);
  const grupo = typeof sp.grupo === "string" ? sp.grupo : "";
  const vendedor = typeof sp.vendedor === "string" ? sp.vendedor : "";

  const r = await cargarReporte(sesion, { desde: rango.desde, hasta: rango.hasta, grupo, vendedor });
  const supabase = await crearClienteServidor();
  const [grupos, vendedores] = await Promise.all([
    r.alcance === "global" ? supabase.from("grupos").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
    r.alcance !== "propio" ? vendedoresAsignables(sesion) : Promise.resolve([]),
  ]);

  const k = r.kpis;
  const tarjetas = [
    { t: "Ventas", v: pesos(k.ventas), d: `${k.ordenes} orden(es) válidas` },
    { t: "Devoluciones", v: pesos(k.devuelto), d: `${k.devoluciones} aceptada(s) · ${k.noRecibidas} pedido(s) no recibido(s)` },
    { t: "Ventas netas", v: pesos(k.ventas - k.devuelto), d: "ventas menos devoluciones" },
    { t: "Ticket promedio", v: pesos(k.ticket), d: "por orden" },
    { t: "Descuento otorgado", v: `${k.descuentoPct.toFixed(1)}%`, d: "sobre el valor bruto" },
    { t: "Conversión de prospectos", v: k.conversion === null ? "—" : `${k.conversion.toFixed(0)}%`, d: `${k.prospectos} prospecto(s) en el periodo` },
    { t: "Comisiones causadas", v: pesos(k.comisiones), d: "entregas, menos devoluciones" },
    { t: "Por despachar", v: String(k.porDespachar), d: "confirmadas o en alistamiento" },
    { t: "Pendientes de aprobación", v: String(k.pendientes), d: "descuento sobre el tope" },
    {
      t: "Tiempo de entrega",
      v: k.horasEntrega === null ? "—" : k.horasEntrega < 48 ? `${k.horasEntrega.toFixed(0)} h` : `${(k.horasEntrega / 24).toFixed(1)} días`,
      d: "de confirmada a entregada",
    },
  ];

  const qs = new URLSearchParams({
    ...(rango.clave === "personalizado" ? { desde: rango.desde, hasta: rango.hasta } : { rango: rango.clave }),
    ...(grupo ? { grupo } : {}),
    ...(vendedor ? { vendedor } : {}),
  });
  const etiquetaX = (e: string) =>
    r.porMes
      ? new Intl.DateTimeFormat("es-CO", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${e}-15T12:00:00Z`))
      : new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${e}T12:00:00Z`));
  const titulo = { global: "Toda la empresa", grupo: "Tu grupo", propio: "Tu gestión" }[r.alcance];

  return (
    <>
      <Encabezado
        titulo="Reportes y KPIs"
        descripcion={`${titulo} · ${rango.etiqueta} (${rango.desde} a ${rango.hasta})`}
        acciones={
          <div className="flex flex-wrap gap-2">
            <a href={`/reportes/exportar?tipo=excel&${qs}`}>
              <Boton>
                <FileSpreadsheet className="h-4 w-4" /> Excel
              </Boton>
            </a>
            <a href={`/reportes/exportar?tipo=ordenes&${qs}`}>
              <Boton variante="secundario">
                <Download className="h-4 w-4" /> Órdenes (CSV)
              </Boton>
            </a>
            {r.alcance !== "propio" && (
              <a href={`/reportes/exportar?tipo=vendedores&${qs}`}>
                <Boton variante="secundario">
                  <Download className="h-4 w-4" /> Vendedores (CSV)
                </Boton>
              </a>
            )}
          </div>
        }
      />

      <form className="mb-6 flex flex-wrap items-end gap-2">
        <Selector name="rango" defaultValue={rango.clave} className="sm:w-auto">
          {rangos().map((x) => (
            <option key={x.clave} value={x.clave}>
              {x.etiqueta}
            </option>
          ))}
          {rango.clave === "personalizado" && <option value="personalizado">Personalizado</option>}
        </Selector>
        <Entrada type="date" name="desde" defaultValue={rango.clave === "personalizado" ? rango.desde : ""} className="sm:w-auto" aria-label="Desde" />
        <Entrada type="date" name="hasta" defaultValue={rango.clave === "personalizado" ? rango.hasta : ""} className="sm:w-auto" aria-label="Hasta" />
        {r.alcance === "global" && (
          <Selector name="grupo" defaultValue={grupo} className="sm:w-auto">
            <option value="">Todos los grupos</option>
            {(grupos.data ?? []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </Selector>
        )}
        {r.alcance !== "propio" && (
          <Selector name="vendedor" defaultValue={vendedor} className="sm:w-auto">
            <option value="">Todos los vendedores</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Selector>
        )}
        <Boton type="submit" variante="secundario">
          Aplicar
        </Boton>
        {qs.toString() !== "rango=mes" && (
          <Link href="/reportes" className="px-2 py-2 text-sm text-texto-suave hover:text-texto">
            Limpiar
          </Link>
        )}
      </form>
      <p className="-mt-4 mb-6 text-xs text-texto-tenue">Para un rango personalizado, elige las dos fechas (máximo un año).</p>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tarjetas.map((t) => (
          <div key={t.t} className="rounded-xl border border-borde bg-superficie px-4 py-3">
            <div className="text-xs uppercase tracking-wide text-texto-suave">{t.t}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-texto">{t.v}</div>
            <div className="text-xs text-texto-tenue">{t.d}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Tarjeta titulo={r.porMes ? "Ventas por mes" : "Ventas por día"} descripcion="Órdenes confirmadas, en proceso o entregadas" className="xl:col-span-2">
          <Columnas datos={r.serie} formato={compacto} etiquetaX={etiquetaX} resumen={`Ventas ${r.porMes ? "mensuales" : "diarias"}: total ${pesos(k.ventas)}`} />
        </Tarjeta>
        <Tarjeta titulo="Meta del mes en curso" descripcion="Ventas netas del mes frente a la meta del grupo">
          {r.metas.length === 0 ? (
            <p className="text-sm text-texto-tenue">No hay grupos en tu alcance.</p>
          ) : (
            <div className="space-y-5">
              {r.metas.map((m) => (
                <Meta key={m.id} nombre={m.nombre} vendido={m.vendido} meta={m.meta} formato={compacto} />
              ))}
            </div>
          )}
        </Tarjeta>

        {r.alcance !== "propio" && (
          <Tarjeta titulo="Ranking de vendedores" descripcion="Ventas en el periodo">
            <Barras datos={r.vendedores} formato={compacto} detalle={(d) => `${d.n} ord.`} />
          </Tarjeta>
        )}
        <Tarjeta titulo="Productos más vendidos" descripcion="Por valor vendido">
          <Barras datos={r.productos} formato={compacto} detalle={(d) => `${d.n} lín.`} />
        </Tarjeta>
        <Tarjeta titulo="Ventas por categoría">
          <Barras datos={r.categorias} formato={compacto} />
        </Tarjeta>
        <Tarjeta titulo="Prospectos por origen" descripcion="De dónde llegan los interesados">
          <Barras datos={r.origenes} formato={(v) => String(v)} vacio="Sin prospectos en el periodo." />
        </Tarjeta>
        <Tarjeta titulo="Motivos de devolución" descripcion="Productos devueltos y pedidos no recibidos">
          <Barras datos={r.motivos} formato={(v) => String(v)} vacio="Sin devoluciones en el periodo." />
        </Tarjeta>
      </div>
    </>
  );
}
