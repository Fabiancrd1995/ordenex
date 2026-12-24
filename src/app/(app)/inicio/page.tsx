import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, CheckCircle2, ChevronRight, ClipboardCheck, HandCoins, PackageSearch, Plus, Truck, Undo2, UserPlus, Users } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ESTADOS_ORDEN, ZONA, codigoOrden, fecha, pesos } from "@/lib/formato";
import { finDeMes, nombreMes, rangos } from "@/lib/periodos";
import { cargarReporte, ventasPorDia } from "@/lib/reportes";
import { AcumuladoMes } from "@/components/graficas";
import { Boton, Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";

export const metadata: Metadata = { title: "Inicio" };

type Orden = {
  id: string;
  numero: number;
  estado: string;
  total: number;
  creado_en: string;
  clientes: { nombre: string } | null;
};

const compacto = (v: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", notation: "compact", maximumFractionDigits: 1 }).format(v);

function saludo() {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: ZONA }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function fechaLarga() {
  const t = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA }).format(new Date());
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const acumular = (valores: number[]) => {
  let suma = 0;
  return valores.map((v) => (suma += v));
};

/** Cambio frente al mismo tramo del mes anterior. La flecha y el signo lo dicen sin depender del color. */
function Variacion({ actual, anterior, tramo, sinComparar }: { actual: number; anterior: number; tramo: string; sinComparar: string }) {
  if (anterior === 0) return <>{sinComparar}</>;
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  const tono = pct > 0 ? "text-exito" : pct < 0 ? "text-peligro" : "text-texto-suave";
  return (
    <>
      <span className={`font-medium ${tono}`}>
        {pct > 0 ? "▲" : pct < 0 ? "▼" : "="} {Math.abs(pct)}%
      </span>{" "}
      frente al {tramo}
    </>
  );
}

function Indicador({ titulo, valor, children }: { titulo: string; valor: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-borde bg-superficie p-5">
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{valor}</p>
      <div className="mt-1 text-xs text-texto-tenue">{children}</div>
    </div>
  );
}

function VerTodo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm text-primario-claro hover:underline">
      {children} <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export default async function Inicio() {
  const sesion = await exigirPermiso("dashboard.ver");
  const supabase = await crearClienteServidor();

  const veReportes = tiene(sesion, "reportes.propios", "reportes.grupo", "reportes.global");
  const veOrdenes = tiene(sesion, "ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas");
  const veProspectos = tiene(sesion, "prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos");
  const veLogistica = tiene(sesion, "logistica.ver");
  const veInventario = tiene(sesion, "productos.ver") && tiene(sesion, "inventario.ver");
  const veUsuarios = tiene(sesion, "usuarios.ver");
  const aprueba = tiene(sesion, "ordenes.aprobar_descuento");
  const asigna = tiene(sesion, "prospectos.asignar");

  const [mes, mesAnterior] = rangos();
  const nada = Promise.resolve({ data: null, count: null });
  const contar = (tabla: "ordenes" | "prospectos") => supabase.from(tabla).select("id", { count: "exact", head: true });

  const columnas = "id, numero, estado, total, creado_en, clientes(nombre)";
  const consultaOrdenes = veOrdenes
    ? supabase.from("ordenes").select(columnas).order("creado_en", { ascending: false }).limit(6)
    : veLogistica
      ? supabase.from("ordenes").select(columnas).in("estado", ["confirmada", "en_preparacion"]).order("confirmada_en", { ascending: true }).limit(6)
      : nada;

  const [reporte, diasAnterior, resOrdenes, porAprobar, nuevos, sinAsignar, cola, productos, usuarios, grupo, devPorAprobar, devLogistica, koFabrica, resCambios] = await Promise.all([
    veReportes ? cargarReporte(sesion, { desde: mes.desde, hasta: mes.hasta }) : null,
    veReportes ? ventasPorDia(sesion, mesAnterior) : [],
    consultaOrdenes,
    veOrdenes ? contar("ordenes").eq("estado", "pendiente_aprobacion") : nada,
    veProspectos ? contar("prospectos").eq("estado", "nuevo") : nada,
    veProspectos && asigna ? contar("prospectos").is("vendedor_id", null).in("estado", ["nuevo", "contactado", "en_negociacion"]) : nada,
    veLogistica ? supabase.from("ordenes").select("estado").in("estado", ["confirmada", "en_preparacion", "despachada"]) : nada,
    veInventario ? supabase.from("productos").select("id, sku, nombre, stock, stock_minimo").eq("activo", true).eq("tipo", "bien").order("stock").order("nombre") : nada,
    veUsuarios ? supabase.from("perfiles").select("roles(codigo)").eq("activo", true) : nada,
    sesion.grupoId ? supabase.from("grupos").select("nombre").eq("id", sesion.grupoId).maybeSingle() : nada,
    tiene(sesion, "devoluciones.aprobar") ? supabase.from("devoluciones").select("id", { count: "exact", head: true }).eq("estado", "solicitada").is("cambio_id", null) : nada,
    tiene(sesion, "devoluciones.revisar")
      ? supabase.from("devoluciones").select("id", { count: "exact", head: true }).or("estado.in.(aprobada,en_revision),regreso.eq.pendiente")
      : nada,
    tiene(sesion, "devoluciones.revisar")
      ? supabase.from("productos_ko").select("id", { count: "exact", head: true }).eq("tipo", "fabrica").eq("estado", "pendiente")
      : nada,
    tiene(sesion, "devoluciones.aprobar", "devoluciones.solicitar")
      ? supabase.from("cambios").select("estado, pago_registrado_en").in("estado", ["solicitado", "por_confirmar", "por_pagar", "por_devolver"]).limit(1000)
      : nada,
  ]);

  const ordenes = (resOrdenes.data ?? []) as unknown as Orden[];
  const enCola = (estado: string) => (cola.data ?? []).filter((o) => o.estado === estado).length;
  const cambios = resCambios.data ?? [];
  const apruebaCambios = tiene(sesion, "devoluciones.aprobar");
  const bajos = (productos.data ?? []).filter((p) => p.stock <= p.stock_minimo);
  const equipo = ((usuarios.data ?? []) as unknown as { roles: { codigo: string } | null }[]).map((u) => u.roles?.codigo);

  // Comparación justa: los mismos días del mes anterior (del 1 a hoy), no el mes completo.
  const diaHoy = Number(mes.hasta.slice(8));
  const tramoAnterior = diasAnterior.slice(0, diaHoy);
  const ventasAntes = tramoAnterior.reduce((s, d) => s + d.valor, 0);
  const ordenesAntes = tramoAnterior.reduce((s, d) => s + d.ordenes, 0);
  const mesCorto = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" }).format(new Date(`${mesAnterior.desde}T12:00:00Z`));
  const tramo = tramoAnterior.length > 1 ? `1 al ${tramoAnterior.length} de ${mesCorto}` : `1 de ${mesCorto}`;
  const metaTotal = reporte?.metas.reduce((s, m) => s + m.meta, 0) ?? 0;
  const metaPct = metaTotal > 0 ? ((reporte?.metas.reduce((s, m) => s + m.vendido, 0) ?? 0) / metaTotal) * 100 : null;

  const pendientes = [
    {
      n: porAprobar.count ?? 0,
      texto: aprueba ? "Órdenes por aprobar" : "Órdenes esperando aprobación",
      href: "/ordenes?estado=pendiente_aprobacion",
      icono: ClipboardCheck,
    },
    { n: devPorAprobar.count ?? 0, texto: "Devoluciones por aprobar", href: "/devoluciones?ver=solicitada", icono: Undo2 },
    { n: apruebaCambios ? cambios.filter((c) => c.estado === "solicitado").length : 0, texto: "Cambios por aprobar", href: "/devoluciones/cambios", icono: ArrowLeftRight },
    {
      n: cambios.filter((c) => c.estado === "por_confirmar" || (c.estado === "por_pagar" && !c.pago_registrado_en)).length,
      texto: "Cambios esperando al cliente",
      href: "/devoluciones/cambios",
      icono: ArrowLeftRight,
    },
    {
      n: apruebaCambios ? cambios.filter((c) => c.estado === "por_devolver" || (c.estado === "por_pagar" && c.pago_registrado_en)).length : 0,
      texto: "Dinero de cambios por confirmar o enviar",
      href: "/devoluciones/cambios",
      icono: HandCoins,
    },
    { n: devLogistica.count ?? 0, texto: "Devoluciones por recibir o revisar", href: "/devoluciones", icono: Undo2 },
    { n: sinAsignar.count ?? 0, texto: "Prospectos sin vendedor", href: "/prospectos?vendedor=sin", icono: Users },
    { n: nuevos.count ?? 0, texto: "Prospectos nuevos por contactar", href: "/prospectos?estado=nuevo", icono: UserPlus },
    { n: enCola("confirmada"), texto: "Órdenes por alistar", href: "/logistica?cola=confirmada", icono: Truck },
  ].filter((p) => p.n > 0);

  return (
    <>
      <Encabezado
        titulo={`${saludo()}, ${sesion.nombre.split(" ")[0]}`}
        descripcion={[fechaLarga(), sesion.rol.nombre, grupo.data?.nombre].filter(Boolean).join(" · ")}
        acciones={
          <div className="flex flex-wrap gap-2">
            {tiene(sesion, "prospectos.crear") && (
              <Link href="/prospectos/nuevo">
                <Boton variante="secundario">
                  <UserPlus className="h-4 w-4" /> Nuevo prospecto
                </Boton>
              </Link>
            )}
            {tiene(sesion, "ordenes.crear") && (
              <Link href="/ordenes/nueva">
                <Boton>
                  <Plus className="h-4 w-4" /> Nueva orden
                </Boton>
              </Link>
            )}
            {!veReportes && veLogistica && (
              <Link href="/logistica">
                <Boton>
                  <Truck className="h-4 w-4" /> Ir a logística
                </Boton>
              </Link>
            )}
          </div>
        }
      />

      {reporte && (
        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores del mes">
          <Indicador titulo="Ventas del mes" valor={pesos(reporte.kpis.ventas)}>
            <Variacion actual={reporte.kpis.ventas} anterior={ventasAntes} tramo={tramo} sinComparar={`Sin ventas del ${tramo}`} />
          </Indicador>
          <Indicador titulo="Órdenes vendidas" valor={String(reporte.kpis.ordenes)}>
            <Variacion actual={reporte.kpis.ordenes} anterior={ordenesAntes} tramo={tramo} sinComparar="en lo que va del mes" />
          </Indicador>
          <Indicador titulo="Ticket promedio" valor={pesos(reporte.kpis.ticket)}>
            <Variacion actual={reporte.kpis.ticket} anterior={ordenesAntes ? ventasAntes / ordenesAntes : 0} tramo={tramo} sinComparar="por orden" />
          </Indicador>
          <Indicador titulo="Meta del mes" valor={metaPct === null ? "—" : `${metaPct.toFixed(0)}%`}>
            {metaPct === null ? (
              "Sin meta definida"
            ) : (
              <>
                <div className="mb-1.5 h-1.5 rounded-full bg-superficie-3">
                  <div className="h-1.5 rounded-full bg-primario-claro" style={{ width: `${Math.min(metaPct, 100)}%` }} />
                </div>
                de {compacto(metaTotal)}
                {reporte.metas.length === 1 && ` · ${reporte.metas[0].nombre}`}
              </>
            )}
          </Indicador>
        </section>
      )}

      {!veReportes && veLogistica && (
        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Cola de logística">
          {[
            { t: "Por alistar", k: "confirmada" },
            { t: "En alistamiento", k: "en_preparacion" },
            { t: "En camino", k: "despachada" },
          ].map((x) => (
            <Link key={x.k} href={`/logistica?cola=${x.k}`} className="rounded-xl border border-borde bg-superficie p-5 hover:border-borde-fuerte">
              <p className="text-sm text-texto-suave">{x.t}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{enCola(x.k)}</p>
            </Link>
          ))}
          <div className="relative rounded-xl border border-borde bg-superficie p-5 hover:border-borde-fuerte">
            {/* El enlace cubre toda la tarjeta; la etiqueta KO queda encima con su propio destino. */}
            <Link href="/devoluciones" className="block text-sm text-texto-suave after:absolute after:inset-0 after:rounded-xl">
              Devoluciones
            </Link>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{devLogistica.count ?? 0}</p>
            {!!koFabrica.count && (
              <Link
                href="/devoluciones/ko"
                title="KO de fábrica por validar con el fabricante"
                aria-label={`KO de fábrica por validar con el fabricante: ${koFabrica.count}`}
                className="absolute bottom-4 right-4 z-10 rounded-md hover:opacity-80"
              >
                <Etiqueta tono="peligro">
                  KO F <span className="ml-1.5 font-semibold tabular-nums">{koFabrica.count}</span>
                </Etiqueta>
              </Link>
            )}
          </div>
        </section>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        {reporte && (
          <Tarjeta
            titulo="Ventas acumuladas"
            descripcion="Este mes frente al anterior, día a día"
            acciones={<VerTodo href="/reportes">Ver reportes</VerTodo>}
            className="min-w-0 xl:col-span-2"
          >
            <AcumuladoMes
              actual={acumular(reporte.serie.map((d) => d.valor))}
              anterior={acumular(diasAnterior.map((d) => d.valor))}
              dias={Number(finDeMes(mes.desde.slice(0, 7)).slice(8))}
              nombres={{ actual: nombreMes(mes.desde.slice(0, 7)), anterior: nombreMes(mesAnterior.desde.slice(0, 7)) }}
              formato={compacto}
            />
          </Tarjeta>
        )}

        <div className="min-w-0 space-y-6 xl:col-start-3 xl:row-span-2 xl:row-start-1">
          {/* Quien no ve reportes (logística) ya tiene su cola en grande arriba. */}
          {(veReportes || !veLogistica) && (
            <Tarjeta titulo="Por atender">
              {pendientes.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-texto-suave">
                  <CheckCircle2 className="h-4 w-4 text-exito" /> Todo al día, no tienes pendientes.
                </p>
              ) : (
                <ul className="-mx-2 -my-1">
                  {pendientes.map(({ n, texto, href, icono: Icono }) => (
                    <li key={texto}>
                      <Link href={href} className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-superficie-2">
                        <span className="rounded-lg bg-superficie-3 p-2 text-texto-suave">
                          <Icono className="h-4 w-4" />
                        </span>
                        <span className="flex-1">{texto}</span>
                        <span className="font-semibold tabular-nums">{n}</span>
                        <ChevronRight className="h-4 w-4 text-texto-tenue" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          )}

          {bajos.length > 0 && (
            <Tarjeta titulo="Poco stock" acciones={<VerTodo href="/productos?filtro=bajo">Ver todos</VerTodo>}>
              <ul className="space-y-3 text-sm">
                {bajos.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <PackageSearch className="h-4 w-4 shrink-0 text-texto-tenue" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/productos/${p.id}`} className="block truncate hover:text-primario-claro" title={p.nombre}>
                        {p.nombre}
                      </Link>
                      <span className="text-xs text-texto-tenue">
                        <span className="font-mono">{p.sku}</span> · mínimo {p.stock_minimo}
                      </span>
                    </div>
                    <Etiqueta tono={p.stock === 0 ? "peligro" : "alerta"}>{p.stock === 0 ? "Agotado" : `Quedan ${p.stock}`}</Etiqueta>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </div>

        {(veOrdenes || veLogistica) && (
          <section className="min-w-0 xl:col-span-2">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{veOrdenes ? "Últimas órdenes" : "Órdenes por despachar"}</h2>
              <VerTodo href={veOrdenes ? "/ordenes" : "/logistica"}>Ver todas</VerTodo>
            </div>
            {ordenes.length === 0 ? (
              <div className="rounded-xl border border-borde bg-superficie">
                <Vacio>{veOrdenes ? "Todavía no hay órdenes." : "No hay órdenes por despachar."}</Vacio>
              </div>
            ) : (
              <Tabla>
                <thead>
                  <tr>
                    <Th>Orden</Th>
                    <Th>Cliente</Th>
                    <Th className="hidden md:table-cell">Fecha</Th>
                    {veOrdenes && <Th className="text-right">Total</Th>}
                    <Th>Estado</Th>
                  </tr>
                </thead>
                <tbody>
                  {ordenes.map((o) => (
                    <tr key={o.id} className="hover:bg-superficie-2/60">
                      <Td>
                        <Link href={`/ordenes/${o.id}`} className="whitespace-nowrap font-mono text-primario-claro hover:underline">
                          {codigoOrden(o.numero)}
                        </Link>
                      </Td>
                      <Td>{o.clientes?.nombre ?? "—"}</Td>
                      <Td className="hidden whitespace-nowrap text-texto-suave md:table-cell">{fecha(o.creado_en, false)}</Td>
                      {veOrdenes && <Td className="text-right font-medium tabular-nums">{pesos(o.total)}</Td>}
                      <Td>
                        <Etiqueta tono={ESTADOS_ORDEN[o.estado]?.tono}>{ESTADOS_ORDEN[o.estado]?.texto ?? o.estado}</Etiqueta>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            )}
          </section>
        )}

        {veUsuarios && (
          <Tarjeta titulo="Equipo activo" acciones={<VerTodo href="/admin/usuarios">Ver usuarios</VerTodo>} className="xl:col-span-3">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ["Usuarios", equipo.length],
                ["Vendedores", equipo.filter((r) => r === "vendedor").length],
                ["Coordinadores", equipo.filter((r) => r === "coordinador").length],
                ["Logística", equipo.filter((r) => r === "logistica").length],
              ].map(([etiqueta, valor]) => (
                <div key={etiqueta}>
                  <dt className="text-sm text-texto-suave">{etiqueta}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">{valor}</dd>
                </div>
              ))}
            </dl>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
