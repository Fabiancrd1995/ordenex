import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import type { Calculo } from "@/lib/calculo";
import { codigoCambio, conReserva, estadoCambio, reservaVencida } from "@/lib/cambios";
import { LO_VEN, codigoDevolucion } from "@/lib/devoluciones";
import { codigoOrden, fecha, pesos } from "@/lib/formato";
import { crearClienteServidor } from "@/lib/supabase/server";
import { DetalleCalculo } from "@/components/calculo";
import { LineaTiempo, type Evento } from "@/components/linea-tiempo";
import { Encabezado, Etiqueta, Tarjeta } from "@/components/ui";
import { PanelAnular, PanelConfirmarPago, PanelDecision, PanelMedio, PanelResolver } from "./paneles";

export const metadata: Metadata = { title: "Cambio" };

type Persona = { nombre_completo: string } | null;
type Detalle = {
  id: string;
  numero: number;
  estado: string;
  motivo_estado: string | null;
  valor_nuevo: number;
  reconocido: number;
  saldo: number;
  saldo_inicial: number;
  si_devolucion: number | null;
  si_cancela: number | null;
  por_devolver: number;
  reserva_hasta: string;
  pago_metodo: string | null;
  pago_referencia: string | null;
  pago_registrado_por: string | null;
  pago_registrado_en: string | null;
  pago_confirmado_en: string | null;
  envio_metodo: string | null;
  envio_referencia: string | null;
  envio_en: string | null;
  solicitado_por: string | null;
  creado_en: string;
  resuelto_en: string | null;
  decidido_en: string | null;
  cerrado_en: string | null;
  original: { id: string; numero: number; clientes: { nombre: string; telefono: string | null } | null; vendedor: Persona };
  nueva: {
    id: string;
    numero: number;
    despachada_en: string | null;
    entregada_en: string | null;
    transportadora: string | null;
    guia: string | null;
    orden_items: { id: number; descripcion: string; cantidad: number; precio_unitario: number; total: number; repone: number | null }[];
  } | null; // logística la ve solo cuando el cambio sigue
  devoluciones: {
    id: string;
    numero: number;
    estado: string;
    regreso: string | null;
    motivo: string;
    detalle: string | null;
    nota_revision: string | null;
    recibida_en: string | null;
    devolucion_items: { id: number; descripcion: string; cantidad: number; buenas: number; ko_fabrica: number; ko_transporte: number; no_aceptadas: number; retiradas: number; calculo: Calculo | null }[];
  };
  solicitante: Persona;
  aprobador: Persona;
  confirmo: Persona;
  envio: Persona;
};

export default async function DetalleCambio({ params }: PageProps<"/devoluciones/cambios/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso(...LO_VEN);
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("cambios")
    .select(
      `id, numero, estado, motivo_estado, valor_nuevo, reconocido, saldo, saldo_inicial, si_devolucion, si_cancela, por_devolver, reserva_hasta,
       pago_metodo, pago_referencia, pago_registrado_por, pago_registrado_en, pago_confirmado_en, envio_metodo, envio_referencia, envio_en,
       solicitado_por, creado_en, resuelto_en, decidido_en, cerrado_en,
       original:ordenes!cambios_orden_id_fkey(id, numero, clientes(nombre, telefono), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo)),
       nueva:ordenes!cambios_orden_nueva_id_fkey(id, numero, despachada_en, entregada_en, transportadora, guia, orden_items(id, descripcion, cantidad, precio_unitario, total, repone)),
       devoluciones!devoluciones_cambio_fk(id, numero, estado, regreso, motivo, detalle, nota_revision, recibida_en,
         devolucion_items(id, descripcion, cantidad, buenas, ko_fabrica, ko_transporte, no_aceptadas, retiradas, calculo)),
       solicitante:perfiles!cambios_solicitado_por_fkey(nombre_completo), aprobador:perfiles!cambios_resuelto_por_fkey(nombre_completo),
       confirmo:perfiles!cambios_pago_confirmado_por_fkey(nombre_completo), envio:perfiles!cambios_envio_por_fkey(nombre_completo)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const c = data as unknown as Detalle;
  const d = c.devoluciones;
  const cliente = c.original.clientes?.nombre;
  const items = [...d.devolucion_items].sort((a, b) => a.id - b.id);
  const nuevos = [...(c.nueva?.orden_items ?? [])].sort((a, b) => a.id - b.id);
  const estado = estadoCambio(c, d.estado);
  const saldo = Number(c.saldo);
  const suma = (k: "buenas" | "ko_fabrica" | "ko_transporte" | "no_aceptadas" | "retiradas") => items.reduce((s, i) => s + i[k], 0);
  const pedidas = items.reduce((s, i) => s + i.cantidad, 0);
  const aceptadas = suma("buenas") + suma("ko_fabrica") + suma("ko_transporte");
  // Si no siguió, lo que vale es la devolución: ya no hay saldo contra una orden nueva.
  const sinCambio = ["devolucion", "cancelado", "no_aceptado"].includes(c.estado);

  const aprueba = tiene(sesion, "devoluciones.aprobar");
  const solicita = tiene(sesion, "devoluciones.solicitar");
  const admin = sesion.rol.codigo === "admin";
  const puedeResolver = c.estado === "solicitado" && aprueba && (c.solicitado_por !== sesion.id || admin);
  const puedeAnular = ["solicitado", "aprobado"].includes(c.estado) && ["solicitada", "aprobada"].includes(d.estado) && (aprueba || (solicita && c.solicitado_por === sesion.id));
  const atiende = solicita || aprueba;
  const pagoRegistrado = c.estado === "por_pagar" && !!c.pago_registrado_en;

  const juntar = (...xs: (string | null | undefined | false)[]) => xs.filter(Boolean).join(" · ") || null;
  const por = (p: Persona) => (p ? `Por ${p.nombre_completo}` : null);
  const eventos = (
    [
      { id: "s", titulo: "Cambio solicitado", texto: juntar(d.motivo, por(c.solicitante)), fecha: c.creado_en, tono: "alerta" },
      c.resuelto_en && {
        id: "a",
        titulo: c.estado === "negado" ? "Cambio negado" : "Cambio aprobado",
        texto: juntar(!["anulado", "por_devolver", "cerrado"].includes(c.estado) && c.motivo_estado, por(c.aprobador)),
        fecha: c.resuelto_en,
        tono: c.estado === "negado" ? "peligro" : "primario",
      },
      d.recibida_en && { id: "r", titulo: "En reacondicionamiento", texto: juntar("Logística recibió los productos", d.nota_revision && `Revisión: ${d.nota_revision}`), fecha: d.recibida_en, tono: "violeta" },
      c.decidido_en && !sinCambio && { id: "d", titulo: "El cliente aceptó seguir", texto: null, fecha: c.decidido_en, tono: "primario" },
      c.pago_registrado_en && { id: "p", titulo: "Pago registrado", texto: juntar(c.pago_metodo, c.pago_referencia), fecha: c.pago_registrado_en, tono: "info" },
      c.pago_confirmado_en && { id: "k", titulo: "Pago confirmado", texto: por(c.confirmo), fecha: c.pago_confirmado_en, tono: "exito" },
      c.nueva?.despachada_en && { id: "e", titulo: "Producto nuevo despachado", texto: juntar(c.nueva.transportadora, c.nueva.guia), fecha: c.nueva.despachada_en, tono: "info" },
      c.nueva?.entregada_en && { id: "n", titulo: "Producto nuevo entregado", texto: null, fecha: c.nueva.entregada_en, tono: "exito" },
      c.envio_en && { id: "v", titulo: "Dinero enviado al cliente", texto: juntar(pesos(c.por_devolver), c.envio_metodo, c.envio_referencia, por(c.envio)), fecha: c.envio_en, tono: "exito" },
      c.cerrado_en && !["cerrado", "negado"].includes(c.estado) && { id: "c", titulo: estado.texto, texto: c.estado === "anulado" ? c.motivo_estado : null, fecha: c.cerrado_en, tono: estado.tono },
    ] as (Evento | null | "" | false)[]
  )
    .filter((e): e is Evento => Boolean(e))
    .reverse();

  return (
    <>
      <Link href="/devoluciones/cambios" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Cambios
      </Link>
      <Encabezado
        titulo={`Cambio ${codigoCambio(c.numero)}`}
        descripcion={juntar(cliente, c.original.vendedor && `Vendedor: ${c.original.vendedor.nombre_completo}`) ?? undefined}
        acciones={
          <div className="flex flex-wrap gap-2">
            {reservaVencida(c) && <Etiqueta tono="peligro">Reserva vencida</Etiqueta>}
            <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tarjeta titulo={sinCambio ? "Resultado" : saldo > 0 ? "Saldo a favor de la empresa" : saldo < 0 ? "Saldo a favor del cliente" : "Sin saldo por pagar"}>
            <p className="text-3xl font-semibold tabular-nums">{pesos(sinCambio ? c.reconocido : Math.abs(saldo))}</p>
            <p className="mt-1 text-sm text-texto-suave">
              {sinCambio
                ? c.estado === "cancelado"
                  ? Number(c.reconocido) > 0
                    ? "Se le devuelven por lo que llegó mal de fábrica o del transporte. Lo demás quedó como estaba."
                    : "Todo quedó como estaba: la entrega, el pago y el descuento originales siguen iguales."
                  : c.estado === "devolucion"
                    ? "Por devolver al cliente. La orden nueva se canceló."
                    : "No se aceptó ningún producto: la orden nueva se canceló y el cobro original sigue."
                : saldo > 0
                  ? c.pago_confirmado_en
                    ? "Pagado por el cliente."
                    : "Lo paga el cliente antes del envío."
                  : saldo < 0
                    ? c.envio_en
                      ? "Ya se le envió al cliente."
                      : "Se le envía cuando reciba el producto nuevo."
                    : "Lo que se lleva vale lo mismo que se le reconoce."}
              {!sinCambio && Math.round(saldo - Number(c.saldo_inicial)) !== 0 && ` Antes de la revisión eran ${pesos(Math.abs(c.saldo_inicial))}${saldo * c.saldo_inicial < 0 ? (c.saldo_inicial < 0 ? " a favor del cliente" : " a favor de la empresa") : ""}.`}
            </p>
            {aceptadas > 0 && aceptadas < pedidas && (
              <p className="mt-3 rounded-lg bg-superficie-2 px-3 py-2 text-sm text-texto-suave">
                Logística aceptó {aceptadas} de {pedidas} unidades. {d.nota_revision}
              </p>
            )}
            <DetalleCalculo
              className="mt-4"
              productos={c.estado === "no_aceptado" ? [] : items.filter((i) => i.calculo && (c.estado !== "cancelado" || i.calculo.devuelve > 0)).map((i) => ({ nombre: i.descripcion, calculo: i.calculo! }))}
              cambio={
                sinCambio
                  ? undefined
                  : {
                      nuevos: nuevos.map((n) => ({ descripcion: n.descripcion, cantidad: n.cantidad, precio: Number(n.precio_unitario), total: Number(n.total), repone: n.repone !== null })),
                      valorNuevo: Number(c.valor_nuevo),
                      reconocido: Number(c.reconocido),
                    }
              }
            />
          </Tarjeta>

          <div className="grid items-start gap-6 md:grid-cols-2">
            <Tarjeta
              titulo="Devuelve"
              acciones={
                <Link href={`/devoluciones/${d.id}`} className="font-mono text-sm text-primario-claro hover:underline">
                  {codigoDevolucion(d.numero)}
                </Link>
              }
            >
              <ul className="-my-2 divide-y divide-borde text-sm">
                {items.map((i) => (
                  <li key={i.id} className="py-2.5">
                    <div className="flex justify-between gap-3">
                      <span>{i.descripcion}</span>
                      <span className="font-medium tabular-nums">× {i.cantidad}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {i.buenas > 0 && <Etiqueta tono="exito">{i.buenas} en buen estado</Etiqueta>}
                      {i.ko_fabrica > 0 && <Etiqueta tono="peligro">{i.ko_fabrica} KO fábrica</Etiqueta>}
                      {i.ko_transporte > 0 && <Etiqueta tono="alerta">{i.ko_transporte} KO transporte</Etiqueta>}
                      {i.no_aceptadas > 0 && <Etiqueta>{i.no_aceptadas} {i.no_aceptadas === 1 ? "no aceptada" : "no aceptadas"}</Etiqueta>}
                      {i.retiradas > 0 && <Etiqueta>{i.retiradas} {i.retiradas === 1 ? "se le regresa" : "se le regresan"}</Etiqueta>}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-texto-tenue">
                De la orden{" "}
                <Link href={`/ordenes/${c.original.id}`} className="font-mono text-primario-claro hover:underline">
                  {codigoOrden(c.original.numero)}
                </Link>
                {d.detalle && ` · ${d.detalle}`}
              </p>
            </Tarjeta>
            <Tarjeta
              titulo={sinCambio || ["negado", "anulado"].includes(c.estado) ? "Se iba a llevar" : "Se lleva"}
              acciones={
                c.nueva && (
                  <Link href={`/ordenes/${c.nueva.id}`} className="font-mono text-sm text-primario-claro hover:underline">
                    {codigoOrden(c.nueva.numero)}
                  </Link>
                )
              }
            >
              {c.nueva ? (
                <ul className="-my-2 divide-y divide-borde text-sm">
                  {nuevos.map((n) => (
                    <li key={n.id} className="flex justify-between gap-3 py-2.5">
                      <span>
                        {n.descripcion}
                        <span className="block text-xs text-texto-tenue">
                          {n.cantidad} × {pesos(n.precio_unitario)}
                          {n.repone !== null && " · repuesto al precio que pagó"}
                        </span>
                      </span>
                      <span className="font-medium tabular-nums">{pesos(n.total)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-texto-suave">El producto nuevo está reservado. Llega a logística cuando el cambio pueda seguir.</p>
              )}
              {conReserva(c.estado) && (
                <p className={reservaVencida(c) ? "mt-4 text-xs text-peligro" : "mt-4 text-xs text-texto-tenue"}>
                  {reservaVencida(c) ? "La reserva venció el" : "Reservado hasta el"} {fecha(c.reserva_hasta, false)}
                </p>
              )}
            </Tarjeta>
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          {puedeResolver && (
            <Tarjeta titulo="Aprobar el cambio" descripcion="Se aprueban juntas la devolución y la orden nueva.">
              <PanelResolver id={c.id} />
            </Tarjeta>
          )}
          {c.estado === "por_confirmar" && (
            <Tarjeta titulo="¿Qué decidió el cliente?" descripcion="El saldo cambió después de la revisión. Lo aceptado queda apartado mientras decide.">
              {atiende ? (
                <PanelDecision id={c.id} saldo={saldo} siDevolucion={Number(c.si_devolucion)} siCancela={Number(c.si_cancela)} seguir />
              ) : (
                <p className="text-sm text-texto-suave">El vendedor está pendiente de hablar con el cliente.</p>
              )}
            </Tarjeta>
          )}
          {c.estado === "por_pagar" && !pagoRegistrado && atiende && (
            <>
              <Tarjeta titulo="Registrar el pago" descripcion={`El cliente paga ${pesos(saldo)} antes del envío.`}>
                <PanelMedio id={c.id} tipo="pago" />
              </Tarjeta>
              <Tarjeta titulo="¿El cliente ya no sigue?">
                <PanelDecision id={c.id} saldo={saldo} siDevolucion={Number(c.si_devolucion)} siCancela={Number(c.si_cancela)} seguir={false} />
              </Tarjeta>
            </>
          )}
          {pagoRegistrado && (
            <Tarjeta titulo="Confirmar el pago" descripcion={juntar(pesos(saldo), c.pago_metodo, c.pago_referencia)}>
              {aprueba && (c.pago_registrado_por !== sesion.id || admin) ? (
                <PanelConfirmarPago id={c.id} />
              ) : (
                <p className="text-sm text-texto-suave">El coordinador o el administrador debe confirmar que el dinero llegó.</p>
              )}
            </Tarjeta>
          )}
          {c.estado === "por_devolver" && (
            <Tarjeta titulo={`Enviar ${pesos(c.por_devolver)} al cliente`} descripcion={c.nueva?.entregada_en ? "Ya recibió el producto nuevo." : "El producto nuevo no se entregó: se le devuelve lo que pagó y lo que devolvió."}>
              {aprueba ? <PanelMedio id={c.id} tipo="envio" /> : <p className="text-sm text-texto-suave">El coordinador o el administrador registra el envío del dinero.</p>}
            </Tarjeta>
          )}
          <Tarjeta titulo="Seguimiento">
            <LineaTiempo eventos={eventos} />
          </Tarjeta>
          {puedeAnular && <PanelAnular id={c.id} />}
        </div>
      </div>
    </>
  );
}
