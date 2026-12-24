import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { codigoDevolucion } from "@/lib/devoluciones";
import { ESTADOS_ORDEN, codigoOrden, fecha, pesos } from "@/lib/formato";
import { finDeMes, inicioDia, nombreMes, sumarDias, ultimosMeses } from "@/lib/periodos";
import { POR_PAGINA, leerPagina } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Boton, Encabezado, Etiqueta, Selector, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { BotonLiquidar } from "./boton-liquidar";

export const metadata: Metadata = { title: "Comisiones" };

type Comision = {
  id: number;
  base: number;
  valor: number;
  estado: "causada" | "pagada";
  causada_en: string;
  pagada_en: string | null;
  vendedor_id: string | null;
  devolucion_id: string | null;
  vendedor: { nombre_completo: string } | null;
  devoluciones: { numero: number } | null;
  ordenes: { id: string; numero: number; clientes: { nombre: string } | null } | null;
};

type Proyectada = {
  id: string;
  numero: number;
  estado: string;
  vendedor_id: string | null;
  vendedor: { nombre_completo: string } | null;
  orden_items: { total: number; comision_pct: number }[];
};

export default async function Comisiones({ searchParams }: PageProps<"/comisiones">) {
  const sesion = await exigirPermiso("comisiones.ver_propias", "comisiones.ver_grupo", "comisiones.ver_todas");
  const equipo = tiene(sesion, "comisiones.ver_grupo", "comisiones.ver_todas");
  const liquida = tiene(sesion, "comisiones.liquidar");
  const sp = await searchParams;
  const meses = ultimosMeses(12);
  const mes = typeof sp.mes === "string" && meses.includes(sp.mes) ? sp.mes : meses[0];

  const supabase = await crearClienteServidor();
  const columnas =
    "id, base, valor, estado, causada_en, pagada_en, vendedor_id, devolucion_id, vendedor:perfiles!comisiones_vendedor_id_fkey(nombre_completo), devoluciones(numero), ordenes(id, numero, clientes(nombre))";
  const [desde, hasta] = [inicioDia(`${mes}-01`), inicioDia(sumarDias(finDeMes(mes), 1))];
  const [{ data: com, error }, { data: descuentos }, { data: abiertas }] = await Promise.all([
    supabase.from("comisiones").select(columnas).gte("causada_en", desde).lt("causada_en", hasta).order("causada_en", { ascending: false }),
    // Descuentos por devoluciones de otros meses que todavía no se han restado: entran en la siguiente liquidación
    supabase.from("comisiones").select(columnas).eq("estado", "causada").lt("valor", 0).or(`causada_en.lt.${desde},causada_en.gte.${hasta}`),
    // Proyección: órdenes confirmadas que aún no se entregan (la comisión se causa al entregar)
    supabase
      .from("ordenes")
      .select("id, numero, estado, vendedor_id, vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo), orden_items(total, comision_pct)")
      .in("estado", ["confirmada", "en_preparacion", "despachada"])
      .limit(500),
  ]);
  if (error) throw error;
  const lista = (com ?? []) as unknown as Comision[];
  const deOtrosMeses = (descuentos ?? []) as unknown as Comision[];
  // Logística puede ver órdenes abiertas, pero no comisiones: la proyección se limita al alcance de comisiones
  const visibles = (abiertas ?? []) as unknown as Proyectada[];
  const proyectadas = visibles.filter((o) => equipo || o.vendedor_id === sesion.id);
  const valorProyectado = (o: Proyectada) => o.orden_items.reduce((s, i) => s + (Number(i.total) * Number(i.comision_pct)) / 100, 0);

  // Los totales usan todo el mes; solo se divide en páginas la tabla de detalle.
  const pagina = Math.min(leerPagina(sp.pagina), Math.max(1, Math.ceil(lista.length / POR_PAGINA)));
  const detalle = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const suma = (xs: Comision[]) => xs.reduce((s, c) => s + Number(c.valor), 0);
  const pendientes = lista.filter((c) => c.estado === "causada");
  const pagadas = lista.filter((c) => c.estado === "pagada");
  const totalProyectado = proyectadas.reduce((s, o) => s + valorProyectado(o), 0);

  // Resumen por vendedor
  const porVendedor = new Map<string, { nombre: string; ordenes: number; base: number; valor: number; pendientes: number[]; pendiente: number; arrastre: number }>();
  for (const c of lista) {
    const k = c.vendedor_id ?? "—";
    const r = porVendedor.get(k) ?? { nombre: c.vendedor?.nombre_completo ?? "—", ordenes: 0, base: 0, valor: 0, pendientes: [], pendiente: 0, arrastre: 0 };
    if (!c.devolucion_id) r.ordenes += 1;
    r.base += Number(c.base);
    r.valor += Number(c.valor);
    if (c.estado === "causada") {
      r.pendientes.push(c.id);
      r.pendiente += Number(c.valor);
    }
    porVendedor.set(k, r);
  }
  for (const c of deOtrosMeses) {
    const r = porVendedor.get(c.vendedor_id ?? "—");
    if (!r?.pendientes.length) continue; // sin nada por pagar este mes, el descuento sigue esperando
    r.pendientes.push(c.id);
    r.pendiente += Number(c.valor);
    r.arrastre += Number(c.valor);
  }
  const resumen = [...porVendedor.values()].sort((a, b) => b.valor - a.valor);

  const tarjetas = [
    { t: "Causadas en el mes", v: pesos(suma(lista)), d: `${lista.filter((c) => !c.devolucion_id).length} orden(es) entregadas, menos devoluciones` },
    { t: "Pendientes de pago", v: pesos(suma(pendientes)), d: `${pendientes.length} comisión(es)` },
    { t: "Pagadas", v: pesos(suma(pagadas)), d: `${pagadas.length} comisión(es)` },
    { t: "Proyectadas", v: pesos(totalProyectado), d: `${proyectadas.length} orden(es) por entregar` },
  ];

  return (
    <>
      <Encabezado
        titulo="Comisiones"
        descripcion="Se causan cuando la orden se entrega, con el porcentaje de cada producto al momento de la venta. Si el cliente devuelve, se descuenta lo devuelto."
        acciones={
          <form className="flex gap-2">
            <Selector name="mes" defaultValue={mes}>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {nombreMes(m)}
                </option>
              ))}
            </Selector>
            <Boton type="submit" variante="secundario">
              Ver
            </Boton>
          </form>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map((t) => (
          <div key={t.t} className="rounded-xl border border-borde bg-superficie px-4 py-3">
            <div className="text-xs uppercase tracking-wide text-texto-suave">{t.t}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-texto">{t.v}</div>
            <div className="text-xs text-texto-tenue">{t.d}</div>
          </div>
        ))}
      </div>

      <div className="min-w-0 space-y-6">
        {equipo && (
          <Tarjeta titulo={`Por vendedor · ${nombreMes(mes)}`}>
            {resumen.length === 0 ? (
              <Vacio>No hay comisiones causadas en este mes.</Vacio>
            ) : (
              <Tabla>
                <thead>
                  <tr>
                    <Th>Vendedor</Th>
                    <Th className="text-right">Órdenes</Th>
                    <Th className="text-right">Ventas base</Th>
                    <Th className="text-right">Comisión</Th>
                    <Th className="text-right">Pendiente</Th>
                    {liquida && <Th />}
                  </tr>
                </thead>
                <tbody>
                  {resumen.map((r) => (
                    <tr key={r.nombre}>
                      <Td className="font-medium text-texto">{r.nombre}</Td>
                      <Td className="text-right tabular-nums">{r.ordenes}</Td>
                      <Td className="text-right tabular-nums">{pesos(r.base)}</Td>
                      <Td className="text-right font-semibold tabular-nums">{pesos(r.valor)}</Td>
                      <Td className="text-right tabular-nums">
                        {r.pendiente ? pesos(r.pendiente) : "—"}
                        {r.arrastre < 0 && <span className="block text-xs text-texto-tenue">incluye {pesos(r.arrastre)} de otros meses</span>}
                      </Td>
                      {liquida && (
                        <Td className="text-right">
                          {r.pendientes.length > 0 && r.pendiente < 0 && <span className="text-xs text-texto-tenue">Se resta en la siguiente liquidación</span>}
                          {r.pendientes.length > 0 && r.pendiente >= 0 && <BotonLiquidar ids={r.pendientes} texto={`${r.nombre}, ${pesos(r.pendiente)}`} />}
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            )}
          </Tarjeta>
        )}

        <Tarjeta titulo={`Detalle · ${nombreMes(mes)}`}>
          {lista.length === 0 ? (
            <Vacio>No hay comisiones causadas en este mes. Se generan cuando logística marca la orden como entregada.</Vacio>
          ) : (
            <Tabla>
              <thead>
                <tr>
                  <Th>Orden</Th>
                  <Th>Cliente</Th>
                  {equipo && <Th>Vendedor</Th>}
                  <Th>Causada</Th>
                  <Th className="text-right">Base</Th>
                  <Th className="text-right">Comisión</Th>
                  <Th>Estado</Th>
                </tr>
              </thead>
              <tbody>
                {detalle.map((c) => (
                  <tr key={c.id}>
                    <Td>
                      {c.ordenes && (
                        <Link href={`/ordenes/${c.ordenes.id}`} className="whitespace-nowrap font-mono text-primario-claro hover:underline">
                          {codigoOrden(c.ordenes.numero)}
                        </Link>
                      )}
                      {c.devolucion_id && (
                        <Link href={`/devoluciones/${c.devolucion_id}`} className="block whitespace-nowrap text-xs text-texto-tenue hover:underline">
                          Descuento por {c.devoluciones ? codigoDevolucion(c.devoluciones.numero) : "devolución"}
                        </Link>
                      )}
                    </Td>
                    <Td>{c.ordenes?.clientes?.nombre ?? "—"}</Td>
                    {equipo && <Td>{c.vendedor?.nombre_completo ?? "—"}</Td>}
                    <Td className="whitespace-nowrap text-texto-suave">{fecha(c.causada_en, false)}</Td>
                    <Td className="text-right tabular-nums">{pesos(c.base)}</Td>
                    <Td className="text-right font-semibold tabular-nums">{pesos(c.valor)}</Td>
                    <Td>
                      {c.estado === "pagada" ? (
                        <Etiqueta tono="exito">
                          {c.devolucion_id ? "Descontada" : "Pagada"} {fecha(c.pagada_en, false)}
                        </Etiqueta>
                      ) : (
                        <Etiqueta tono="alerta">{c.devolucion_id ? "Por descontar" : "Por pagar"}</Etiqueta>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          )}
          <Paginacion pagina={pagina} total={lista.length} enlace={(n) => `/comisiones?mes=${mes}&pagina=${n}`} />
        </Tarjeta>

        {proyectadas.length > 0 && (
          <Tarjeta titulo="Proyectadas" descripcion="Órdenes confirmadas que aún no se entregan.">
            <Tabla>
              <thead>
                <tr>
                  <Th>Orden</Th>
                  {equipo && <Th>Vendedor</Th>}
                  <Th>Estado</Th>
                  <Th className="text-right">Comisión estimada</Th>
                </tr>
              </thead>
              <tbody>
                {proyectadas.map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <Link href={`/ordenes/${o.id}`} className="whitespace-nowrap font-mono text-primario-claro hover:underline">
                        {codigoOrden(o.numero)}
                      </Link>
                    </Td>
                    {equipo && <Td>{o.vendedor?.nombre_completo ?? "—"}</Td>}
                    <Td className="text-texto-suave">{ESTADOS_ORDEN[o.estado]?.texto ?? o.estado}</Td>
                    <Td className="text-right tabular-nums">{pesos(valorProyectado(o))}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
