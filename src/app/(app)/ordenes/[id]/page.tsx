import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, FileText, Undo2 } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { codigoCambio } from "@/lib/cambios";
import { COLUMNAS_LINEA, COLUMNAS_PREVIA, diasParaDevolver, porDevolver } from "@/lib/devolucion-orden";
import { estadoDevolucion, referencia, type Devolucion } from "@/lib/devoluciones";
import { obtenerEmpresa } from "@/lib/empresa";
import { ESTADOS_ORDEN, codigoOrden, fecha, pesos } from "@/lib/formato";
import { Boton, Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, cx } from "@/components/ui";
import { PanelLogistica } from "../../logistica/panel";
import { LineaTiempo, type Evento } from "@/components/linea-tiempo";
import { PanelAprobacion, PanelCancelar } from "./acciones-orden";

export const metadata: Metadata = { title: "Orden de venta" };

export default async function DetalleOrden({ params }: PageProps<"/ordenes/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso("ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas", "logistica.ver");
  const supabase = await crearClienteServidor();

  const [{ data: o }, { data: dev }, { data: deCambio }, empresa] = await Promise.all([
    supabase
      .from("ordenes")
      .select(
        `id, numero, estado, subtotal, descuento_total, total, notas, direccion_envio, ciudad_envio, transportadora, guia, requiere_envio,
         motivo_estado, creado_en, confirmada_en, preparacion_en, recibido_por, nota_entrega, despachada_en, entregada_en, cancelada_en, vendedor_id, prospecto_id,
         clientes(id, nombre, tipo_documento, documento, telefono, correo),
         vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo),
         aprobador:perfiles!ordenes_aprobada_por_fkey(nombre_completo),
         grupos(nombre),
         orden_items(${COLUMNAS_LINEA})`,
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("devoluciones")
      .select(`id, numero, tipo, estado, regreso, motivo, valor, valor_aceptado, creado_en, cerrada_en, cambios!devoluciones_cambio_fk(id, numero, estado), ${COLUMNAS_PREVIA}`)
      .eq("orden_id", id)
      .order("creado_en", { ascending: false }),
    supabase.from("cambios").select("id, numero").eq("orden_nueva_id", id).maybeSingle(), // si esta orden es lo que se lleva en un cambio
    obtenerEmpresa(),
  ]);
  if (!o) notFound();
  const devoluciones = (dev ?? []) as unknown as (Devolucion & {
    id: string;
    motivo: string;
    valor: number;
    valor_aceptado: number;
    creado_en: string;
    cerrada_en: string | null;
    cambios: { id: string; numero: number; estado: string } | null;
    devolucion_items: Parameters<typeof porDevolver>[1][number]["devolucion_items"];
  })[];

  const cliente = o.clientes as unknown as { id: string; nombre: string; tipo_documento: string; documento: string | null; telefono: string | null; correo: string | null };
  const vendedor = (o.vendedor as unknown as { nombre_completo: string } | null)?.nombre_completo;
  const aprobador = (o.aprobador as unknown as { nombre_completo: string } | null)?.nombre_completo;
  const grupo = (o.grupos as unknown as { nombre: string } | null)?.nombre;
  const items = (o.orden_items as unknown as Parameters<typeof porDevolver>[0]).sort((a, b) => a.id - b.id);

  const puedeAprobar = o.estado === "pendiente_aprobacion" && tiene(sesion, "ordenes.aprobar_descuento") && (o.vendedor_id !== sesion.id || sesion.rol.codigo === "admin");
  const puedeCancelar =
    ["pendiente_aprobacion", "confirmada", "en_preparacion"].includes(o.estado) &&
    (tiene(sesion, "ordenes.cancelar") || (o.vendedor_id === sesion.id && ["pendiente_aprobacion", "confirmada"].includes(o.estado)));

  const panelLogistico = tiene(sesion, "logistica.despachar")
    ? "completo"
    : !o.requiere_envio && o.vendedor_id === sesion.id && o.estado === "confirmada"
      ? "entrega"
      : null;

  const plazo = diasParaDevolver(o.entregada_en, empresa.dias_devolucion);
  const puedeDevolver =
    o.estado === "entregada" && plazo >= 0 && tiene(sesion, "devoluciones.solicitar") && porDevolver(items, devoluciones).some((l) => l.disponible > 0);
  const rechazo = devoluciones.find((d) => d.tipo === "rechazo");

  const eventos: Evento[] = [
    { id: "c", titulo: "Orden creada", texto: vendedor ? `Por ${vendedor}` : null, fecha: o.creado_en, tono: "primario" as const },
    o.confirmada_en && { id: "f", titulo: "Confirmada", texto: aprobador ? `Descuento aprobado por ${aprobador}` : null, fecha: o.confirmada_en, tono: "primario" as const },
    o.preparacion_en && { id: "p", titulo: "En alistamiento", fecha: o.preparacion_en, tono: "violeta" as const },
    o.despachada_en && { id: "d", titulo: "Despachada", texto: [o.transportadora, o.guia].filter(Boolean).join(" · ") || null, fecha: o.despachada_en, tono: "info" as const },
    o.entregada_en && { id: "e", titulo: "Entregada", texto: [o.recibido_por && `Recibió ${o.recibido_por}`, o.nota_entrega].filter(Boolean).join(" · ") || null, fecha: o.entregada_en, tono: "exito" as const },
    rechazo && { id: "n", titulo: "No recibida", texto: rechazo.motivo, fecha: rechazo.creado_en, tono: "alerta" as const },
    ...devoluciones
      .filter((d) => d.cerrada_en && d.estado !== "anulada" && d.estado !== "retirada")
      .reverse()
      .map((d) => ({
        id: d.id,
        titulo: d.tipo === "rechazo" ? "Devuelta" : `Devolución ${estadoDevolucion(d).texto.toLowerCase()}`,
        texto: d.tipo === "rechazo" ? "Logística revisó los productos" : `${referencia(d, o.numero)} · ${pesos(d.valor_aceptado)} ${d.cambios && !["devolucion", "cancelado"].includes(d.cambios.estado) ? `reconocidos en el cambio ${codigoCambio(d.cambios.numero)}` : "por devolver al cliente"}`,
        fecha: d.cerrada_en!,
        tono: estadoDevolucion(d).tono,
      })),
    o.cancelada_en && { id: "x", titulo: "Cancelada", texto: o.motivo_estado, fecha: o.cancelada_en, tono: "neutro" as const },
  ]
    .filter(Boolean)
    .reverse() as Evento[];

  return (
    <>
      <Link href="/ordenes" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Órdenes
      </Link>
      <Encabezado
        titulo={`Orden ${codigoOrden(o.numero)}`}
        descripcion={`${fecha(o.creado_en)} · ${vendedor ?? "—"}${grupo ? ` · ${grupo}` : ""}`}
        acciones={
          <div className="flex items-center gap-2">
            <Etiqueta tono={ESTADOS_ORDEN[o.estado]?.tono}>{ESTADOS_ORDEN[o.estado]?.texto}</Etiqueta>
            <Link href={`/comprobante/${o.id}`} target="_blank">
              <Boton variante="secundario">
                <FileText className="h-4 w-4" /> Comprobante
              </Boton>
            </Link>
          </div>
        }
      />

      {deCambio && (
        <p className="mb-6 rounded-lg border border-info/30 bg-info/10 px-4 py-2.5 text-sm text-info">
          Es el producto nuevo del cambio{" "}
          <Link href={`/devoluciones/cambios/${deCambio.id}`} className="font-mono underline">
            {codigoCambio(deCambio.numero)}
          </Link>
          .{o.estado === "reservada" && " Está reservado: pasa a logística cuando el cambio pueda seguir."}
        </p>
      )}
      {o.estado === "pendiente_aprobacion" && (
        <p className="mb-6 rounded-lg border border-alerta/30 bg-alerta/10 px-4 py-2.5 text-sm text-alerta">
          Esta orden tiene descuentos por encima del tope del vendedor. No descuenta inventario ni pasa a logística hasta ser aprobada.
        </p>
      )}
      {o.estado === "rechazada" && o.motivo_estado && (
        <p className="mb-6 rounded-lg border border-peligro/30 bg-peligro/10 px-4 py-2.5 text-sm text-peligro">
          Rechazada{aprobador ? ` por ${aprobador}` : ""}: {o.motivo_estado}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tarjeta titulo="Productos">
            <Tabla>
              <thead>
                <tr>
                  <Th>Descripción</Th>
                  <Th className="text-right">Cant.</Th>
                  <Th className="text-right">Precio</Th>
                  <Th className="text-right">Desc.</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      {i.descripcion}
                      <span className="block font-mono text-xs text-texto-tenue">
                        {i.productos?.sku}
                        {i.tipo === "servicio" ? " · servicio" : ""}
                      </span>
                    </Td>
                    <Td className="text-right tabular-nums">{i.cantidad}</Td>
                    <Td className="text-right tabular-nums">{pesos(i.precio_unitario)}</Td>
                    <Td className="text-right tabular-nums">{Number(i.descuento_pct) > 0 ? `${Number(i.descuento_pct)}%` : "—"}
                      {i.descuento_desde > 1 && <span className="block whitespace-nowrap text-xs text-texto-tenue">desde {i.descuento_desde} u.</span>}
                    </Td>
                    <Td className="text-right font-medium tabular-nums">{pesos(i.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
            <dl className="ml-auto mt-4 w-full max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-texto-suave">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{pesos(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-texto-suave">
                <dt>Descuentos</dt>
                <dd className="tabular-nums">− {pesos(o.descuento_total)}</dd>
              </div>
              <div className="flex justify-between border-t border-borde pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{pesos(o.total)}</dd>
              </div>
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Cliente y envío">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-texto-tenue">Cliente</dt>
                <dd>
                  {tiene(sesion, "clientes.ver") ? (
                    <Link href={`/clientes/${cliente.id}`} className="text-primario-claro hover:underline">
                      {cliente.nombre}
                    </Link>
                  ) : (
                    cliente.nombre
                  )}
                  {cliente.documento && <span className="block text-texto-suave">{`${cliente.tipo_documento} ${cliente.documento}`}</span>}
                </dd>
              </div>
              <div>
                <dt className="text-texto-tenue">Contacto</dt>
                <dd className="text-texto-suave">{[cliente.telefono, cliente.correo].filter(Boolean).join(" · ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-texto-tenue">Dirección de envío</dt>
                <dd className="text-texto-suave">
                  {o.requiere_envio ? [o.direccion_envio, o.ciudad_envio].filter(Boolean).join(", ") || "Sin dirección" : "No requiere envío (solo servicios)"}
                </dd>
              </div>
              <div>
                <dt className="text-texto-tenue">Transportadora / guía</dt>
                <dd className="text-texto-suave">{[o.transportadora, o.guia].filter(Boolean).join(" · ") || "Pendiente"}</dd>
              </div>
              {o.notas && (
                <div className="sm:col-span-2">
                  <dt className="text-texto-tenue">Notas</dt>
                  <dd className="whitespace-pre-line text-texto-suave">{o.notas}</dd>
                </div>
              )}
              {o.prospecto_id && (
                <div className="sm:col-span-2">
                  <Link href={`/prospectos/${o.prospecto_id}`} className="text-primario-claro hover:underline">
                    Ver el prospecto de origen →
                  </Link>
                </div>
              )}
            </dl>
          </Tarjeta>
        </div>

        <div className="min-w-0 space-y-6">
          {puedeAprobar && (
            <Tarjeta titulo="Aprobación de descuento" descripcion="Revisa los descuentos de cada línea.">
              <PanelAprobacion id={o.id} />
            </Tarjeta>
          )}
          {panelLogistico && ["confirmada", "en_preparacion", "despachada"].includes(o.estado) && (
            <Tarjeta titulo="Logística" descripcion={o.requiere_envio ? "Alistamiento, despacho y entrega." : "Orden de servicios: márcala cuando se preste."}>
              <PanelLogistica key={o.estado} id={o.id} estado={o.estado} requiereEnvio={o.requiere_envio} soloEntrega={panelLogistico === "entrega"} />
            </Tarjeta>
          )}
          {(devoluciones.length > 0 || puedeDevolver) && (
            <Tarjeta titulo="Devoluciones y cambios" descripcion={puedeDevolver ? (plazo === 0 ? "Hoy vence el plazo para devolver." : `Quedan ${plazo} de ${empresa.dias_devolucion} días para devolver.`) : undefined}>
              {devoluciones.length > 0 && (
                <ul className="-my-1 divide-y divide-borde text-sm">
                  {devoluciones.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <Link href={d.cambios ? `/devoluciones/cambios/${d.cambios.id}` : `/devoluciones/${d.id}`} className="font-mono text-primario-claro hover:underline">
                          {d.cambios ? codigoCambio(d.cambios.numero) : d.tipo === "rechazo" ? "Pedido no recibido" : referencia(d, o.numero)}
                        </Link>
                        <span className="block text-xs text-texto-tenue">{d.motivo}</span>
                      </div>
                      <Etiqueta tono={estadoDevolucion(d).tono}>{estadoDevolucion(d).texto}</Etiqueta>
                    </li>
                  ))}
                </ul>
              )}
              {puedeDevolver && (
                <div className={cx("grid gap-2", devoluciones.length > 0 && "mt-4")}>
                  {[
                    { href: `/devoluciones/cambios/nuevo?orden=${o.id}`, texto: "Solicitar cambio", icono: ArrowLeftRight },
                    { href: `/devoluciones/nueva?orden=${o.id}`, texto: "Solicitar devolución", icono: Undo2 },
                  ].map(({ href, texto, icono: Icono }) => (
                    <Link key={href} href={href} className="flex items-center justify-center gap-2 rounded-lg border border-borde-fuerte bg-superficie-3 px-4 py-2 text-sm font-medium hover:bg-borde">
                      <Icono className="h-4 w-4" /> {texto}
                    </Link>
                  ))}
                </div>
              )}
            </Tarjeta>
          )}
          <Tarjeta titulo="Seguimiento">
            <LineaTiempo eventos={eventos} />
          </Tarjeta>
          {puedeCancelar && <PanelCancelar id={o.id} deCambio={!!deCambio} />}
        </div>
      </div>
    </>
  );
}
